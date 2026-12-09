const {createHash} = require('node:crypto');

const roles = {site_admin:'사이트 관리자', company_admin:'관리인', sub_admin:'부관리인', owner:'건물주'};
const idPattern = /^[A-Za-z0-9_-]{1,120}$/;
const idIsValid = value => typeof value === 'string' && idPattern.test(value);
const key = (pk, sk) => ({pk, sk});
const profileKey = sub => key('ACCOUNT', sub);
const buildingKey = id => key('BUILDING', id);
const recordKey = (id, kind) => key('BUILDING#' + id, 'RECORD#' + kind);
const reply = (statusCode, body) => ({
  statusCode,
  headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'},
  body:JSON.stringify(body)
});
const error = (status, code) => reply(status, {error:code});

function canAccess(profile, building) {
  if (!building) return false;
  if (profile.role === 'site_admin') return true;
  if (profile.role === 'company_admin') return profile.companyIds?.includes(building.company_id) === true;
  return ['owner','sub_admin'].includes(profile.role) && profile.buildingIds?.includes(building.id) === true;
}

function accountView(profile, claims) {
  return {username:claims.username || claims.sub, role:profile.role, roleLabel:roles[profile.role]};
}

function decodeBody(event) {
  try { return JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body); }
  catch { return null; }
}

function summaryOf(building, record) {
  const p = record?.payload || {};
  const finite = value => Number.isFinite(value) ? value : 0;
  return {
    id:building.id, building_name:building.building_name, source:'aws',
    updated_at:record?.updated_at || building.updated_at,
    units:Array.isArray(p.units) ? p.units.map(u => ({
      number:String(u?.number ?? ''), status:String(u?.status ?? ''),
      rent_unpaid:finite(u?.rent_unpaid), fee_unpaid:finite(u?.fee_unpaid)
    })) : [],
    cleaning:Array.isArray(p.cleaning) ? p.cleaning.map(c => ({
      id:String(c?.id ?? ''), day:String(c?.day ?? ''), category:String(c?.category ?? ''),
      status:String(c?.status ?? ''), room:String(c?.room ?? ''), memo:String(c?.memo ?? ''),
      scheduled_time:c?.scheduled_time ?? null, completed_at:c?.completed_at ?? null
    })) : [],
    rent_received:finite(p.rent_received), fee_received:finite(p.fee_received),
    rent_unpaid:finite(p.rent_unpaid), fee_unpaid:finite(p.fee_unpaid),
    monthly:Array.isArray(p.monthly) ? p.monthly.map(finite) : []
  };
}

function createHandler(store, now = () => new Date().toISOString()) {
  return async event => {
    const claims = event.requestContext?.authorizer?.jwt?.claims;
    if (claims?.token_use !== 'access' || !idIsValid(claims.sub)) return error(401,'LOGIN_REQUIRED');
    try {
      const profile = await store.get(profileKey(claims.sub));
      if (profile?.active !== true || !Object.hasOwn(roles, profile.role)) return error(403,'FORBIDDEN');
      const account = accountView(profile, claims);
      if (event.routeKey === 'GET /api/session') return reply(200, {account});
      if (event.routeKey === 'GET /api/buildings') {
        const last = event.queryStringParameters?.after;
        if (last !== undefined && !idIsValid(last)) return error(400,'INVALID_CURSOR');
        const page = await store.buildings(last);
        const buildings = page.items.filter(b => canAccess(profile,b)).map(b => ({
          id:b.id, building_name:b.building_name, source:'aws', updated_at:b.updated_at,
          total_units:b.total_units ?? 0, vacant_units:b.vacant_units ?? 0, unpaid:b.unpaid ?? 0
        }));
        return reply(200, {account, buildings, next:page.next ?? null});
      }
      const id = event.pathParameters?.buildingId ?? event.queryStringParameters?.id;
      if (!idIsValid(id)) return error(400,'INVALID_BUILDING');
      const building = await store.get(buildingKey(id));
      if (!canAccess(profile, building)) return error(404,'BUILDING_NOT_FOUND');
      if (event.routeKey === 'GET /api/building') {
        return reply(200, {building:summaryOf(building, await store.get(recordKey(id,'portal-summary')))});
      }
      const kind = event.pathParameters?.kind;
      if (!idIsValid(kind)) return error(400,'INVALID_RECORD_TYPE');
      if (['owner','sub_admin'].includes(profile.role)) return error(403,'FORBIDDEN');
      const record = recordKey(id,kind);
      if (event.routeKey === 'GET /api/v1/buildings/{buildingId}/records/{kind}') {
        const previous = await store.get(record);
        if (!previous) return error(404,'RECORD_NOT_FOUND');
        const {revision, updated_at, schemaVersion, payload} = previous;
        return reply(200,{revision,updated_at,schemaVersion,payload});
      }
      if (event.routeKey !== 'PUT /api/v1/buildings/{buildingId}/records/{kind}') return error(404,'NOT_FOUND');
      const body = decodeBody(event);
      if (!body || !idIsValid(body.requestId) || !Number.isSafeInteger(body.baseRevision) ||
          body.baseRevision < 0 || body.baseRevision >= Number.MAX_SAFE_INTEGER ||
          !Number.isSafeInteger(body.schemaVersion) || body.schemaVersion < 1 ||
          !body.payload || typeof body.payload !== 'object') return error(400,'INVALID_SYNC_REQUEST');
      if (body.requestId.length > 120 || Buffer.byteLength(JSON.stringify(body.payload)) > 350000) return error(413,'PAYLOAD_TOO_LARGE');
      const receipt = key(record.pk, 'REQUEST#' + kind + '#' + body.requestId);
      const digest = createHash('sha256').update(JSON.stringify([body.baseRevision,body.schemaVersion,body.payload])).digest('hex');
      const updated_at = now();
      const revision = body.baseRevision + 1;
      const ack = {revision,updated_at};
      const retryAck = previous => previous?.actor === claims.sub && previous?.digest === digest ? reply(200,previous.ack) : error(409,'REVISION_CONFLICT');
      const prior = await store.get(receipt);
      if (prior) return retryAck(prior);
      const item = {...record,revision,updated_at,schemaVersion:body.schemaVersion,payload:body.payload};
      const marker = {...receipt,actor:claims.sub,digest,ack,expires_at:Math.floor(Date.parse(updated_at)/1000)+86400};
      if (await store.write(item,marker,body.baseRevision)) return reply(200,ack);
      return retryAck(await store.get(receipt));
    } catch {
      return error(503,'AUTH_STORAGE_UNAVAILABLE');
    }
  };
}

module.exports = {createHandler, canAccess};

let handler;
module.exports.handler = async event => {
  if (!handler) {
    const {DynamoDBClient, GetItemCommand, QueryCommand, TransactWriteItemsCommand} = require('@aws-sdk/client-dynamodb');
    const client = new DynamoDBClient({});
    const TableName = process.env.PORTAL_TABLE;
    const marshall = item => {
      const {pk,sk,revision,expires_at,...data} = item;
      return {pk:{S:pk},sk:{S:sk},data:{S:JSON.stringify(data)},
        ...(revision === undefined ? {} : {revision:{N:String(revision)}}),
        ...(expires_at === undefined ? {} : {expires_at:{N:String(expires_at)}})};
    };
    const unmarshal = i => i && {...JSON.parse(i.data.S), ...(i.revision ? {revision:Number(i.revision.N)} : {})};
    handler = createHandler({
      async get(k) {
        const {Item} = await client.send(new GetItemCommand({TableName,Key:{pk:{S:k.pk},sk:{S:k.sk}},ConsistentRead:true}));
        return unmarshal(Item);
      },
      async buildings(after) {
        const response = await client.send(new QueryCommand({
          TableName, KeyConditionExpression:'pk = :pk', ExpressionAttributeValues:{':pk':{S:'BUILDING'}},
          ConsistentRead:true, Limit:100,
          ...(after ? {ExclusiveStartKey:{pk:{S:'BUILDING'},sk:{S:after}}} : {})
        }));
        return {items:(response.Items || []).map(unmarshal),next:response.LastEvaluatedKey?.sk.S};
      },
      async write(item,receipt,previous) {
        try {
          await client.send(new TransactWriteItemsCommand({TransactItems:[
            {Put:{TableName,Item:marshall(item),
              ...(previous === 0 ? {ConditionExpression:'attribute_not_exists(pk)'} :
                {ConditionExpression:'revision = :previous',ExpressionAttributeValues:{':previous':{N:String(previous)}}})}},
            {Put:{TableName,Item:marshall(receipt),ConditionExpression:'attribute_not_exists(pk)'}}
          ]}));
          return true;
        } catch (err) {
          if (err.name === 'TransactionCanceledException' &&
              err.CancellationReasons?.some(reason => reason.Code === 'ConditionalCheckFailed')) return false;
          throw err;
        }
      }
    });
  }
  return handler(event);
};
