import test from 'node:test';
import assert from 'node:assert/strict';
import portal from '../backend/portal.cjs';
const {createHandler}=portal;

function fixture() {
  const items = new Map();
  const name = ({pk,sk}) => pk+'/'+sk;
  const seed = (pk,sk,value) => items.set(name({pk,sk}),value);
  seed('ACCOUNT','root',{active:true,role:'site_admin'});
  seed('ACCOUNT','staff',{active:true,role:'company_admin',companyIds:['c1']});
  seed('ACCOUNT','customer',{active:true,role:'owner',buildingIds:['b1']});
  seed('ACCOUNT','deputy',{active:true,role:'sub_admin',buildingIds:['b2']});
  seed('BUILDING','b1',{id:'b1',company_id:'c1',building_name:'Example'});
  seed('BUILDING','b2',{id:'b2',company_id:'c2',building_name:'Other'});
  const handler=createHandler({
    get:k=>items.get(name(k)),
    buildings:()=>({items:[items.get('BUILDING/b1'),items.get('BUILDING/b2')]}),
    write(item,receipt,expected){
      if((items.get(name(item))?.revision||0)!==expected||items.has(name(receipt)))return false;
      items.set(name(item),item);items.set(name(receipt),receipt);return true;
    }
  },()=> '2026-12-09T00:00:00Z');
  return async (routeKey,sub,buildingId,kind,body,token_use='access')=>{
    const result=await handler({routeKey,pathParameters:{buildingId,kind},body:JSON.stringify(body),
      requestContext:sub?{authorizer:{jwt:{claims:{sub,token_use}}}}:{}});
    return [result.statusCode,JSON.parse(result.body)];
  };
}
const read='GET /api/v1/buildings/{buildingId}/records/{kind}';
const write='PUT /api/v1/buildings/{buildingId}/records/{kind}';

test('AWS portal denies missing identity, ID tokens, and missing account mappings',async()=>{
  const call=fixture();
  assert.equal((await call('GET /api/session'))[0],401);
  assert.equal((await call('GET /api/session','root',null,null,null,'id'))[0],401);
  assert.equal((await call('GET /api/session','unknown'))[0],403);
});
test('three account roles apply building scope and customer writes are denied',async()=>{
  const call=fixture();
  assert.equal((await call('GET /api/buildings','root'))[1].buildings.length,2);
  assert.equal((await call('GET /api/buildings','staff'))[1].buildings.length,1);
  assert.equal((await call('GET /api/buildings','customer'))[1].buildings.length,1);
  assert.equal((await call('GET /api/building','staff','b2'))[0],404);
  assert.equal((await call(write,'customer','b1','calendar'))[0],403);
  assert.equal((await call(read,'customer','b1','calendar'))[0],403);
});
test('sync preserves configurable types and retains the calendar projection across retries',async()=>{
  const call=fixture();
  const body={requestId:'m1',baseRevision:0,schemaVersion:1,payload:{
    cleaning:[{day:'2026-12-09',category:'Example',room:'101',status:'예정',scheduled_time:'09:15',internal:'omitted'}]
  }};
  const first=await call(write,'staff','b1','portal-summary',body);
  assert.equal(first[0],200);
  assert.deepEqual(await call(write,'staff','b1','portal-summary',body),first);
  assert.equal((await call(write,'staff','b1','portal-summary',{...body,requestId:'m2'}))[0],409);
  assert.equal((await call(write,'staff','b1','portal-summary',{...body,payload:{different:true}}))[0],409);
  assert.equal((await call(read,'staff','b1','portal-summary'))[1].revision,1);
  const [status,view]=await call('GET /api/building','customer','b1');
  assert.equal(status,200);
  assert.equal(view.building.cleaning[0].scheduled_time,'09:15');
  assert.equal(view.building.cleaning[0].day,'2026-12-09');
  assert.equal(Object.hasOwn(view.building.cleaning[0],'internal'),false);
  assert.equal((await call(write,'staff','b1','future-module',{...body,payload:{additional:{field:1}}}))[0],200);
});

test('deputy accounts can read only their assigned buildings',async()=>{
  const call=fixture();
  assert.equal((await call('GET /api/session','deputy'))[1].account.roleLabel,'부관리자');
  assert.deepEqual((await call('GET /api/buildings','deputy'))[1].buildings.map(b=>b.id),['b2']);
  assert.equal((await call('GET /api/building','deputy','b1'))[0],404);
  assert.equal((await call('GET /api/building','deputy','b2'))[0],200);
  assert.equal((await call(write,'deputy','b2','portal-summary',{}))[0],403);
});

test('operations view requires verified site administrator; ordinary sessions unaffected',async()=>{
 const profiles={root:{active:true,role:'site_admin'},owner:{active:true,role:'owner'},staff:{active:true,role:'company_admin'},deputy:{active:true,role:'sub_admin'}};let calls=0,marks=0;
 const handler=createHandler({get:k=>profiles[k.sk],markActive:async()=>{marks++;}},()=> '2026-12-09T00:00:00Z',async()=>{calls++;return {credit:{status:'ok',value:{credits:{amount:12,unit:'USD'}}}};});
 const call=(sub,view)=>handler({routeKey:'GET /api/session',queryStringParameters:view?{view}:undefined,requestContext:{authorizer:{jwt:{claims:{sub,token_use:'access'}}}}});
 for(const sub of ['owner','staff','deputy','unknown'])assert.equal((await call(sub,'operations')).statusCode,403);
 assert.equal(calls,0);assert.equal((await call('root','operations')).statusCode,200);assert.equal(calls,1);
 assert.equal((await call('owner')).statusCode,200);assert.equal(marks,1);
});


test('OTP is optional per enrolled account and TOTP remains available', async()=>{
 const {readFile}=await import('node:fs/promises');
 const template=JSON.parse(await readFile(new URL('../infrastructure/backend.json',import.meta.url),'utf8'));
 const pool=template.Resources.Pool.Properties;
 assert.equal(pool.MfaConfiguration,'OPTIONAL');
 assert.ok(pool.EnabledMfas.includes('SOFTWARE_TOKEN_MFA'));
});
