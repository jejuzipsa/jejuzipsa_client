import test from 'node:test';
import assert from 'node:assert/strict';
import portal from '../backend/portal.cjs';
const {createHandler}=portal;

function fixture(resolveAddress,media) {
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
    buildings:()=>({items:[...items.entries()].filter(([k])=>k.startsWith('BUILDING/')).map(([,v])=>v)}),
    insertOnce(item){if(items.has(name(item)))return false;items.set(name(item),item);return true;},
    writeSchedule(entries,receipt,checks){if(items.has(name(receipt))||entries.some(e=>(items.get(name(e.item))?.revision||0)!==e.previous)||checks.some(e=>(items.get(name(e.key))?.revision||0)!==e.revision))return false;for(const e of entries)items.set(name(e.item),e.item);items.set(name(receipt),receipt);return true;},
    write(item,receipt,expected,guard){
      if(guard&&items.has(name(guard)))return false;
      if((items.get(name(item))?.revision||0)!==expected||items.has(name(receipt)))return false;
      items.set(name(item),item);items.set(name(receipt),receipt);return true;
    }
  },()=> '2026-12-09T00:00:00Z',null,null,null,resolveAddress,undefined,media);
  return async (routeKey,sub,buildingId,kind,body,token_use='access',queryStringParameters)=>{
    const result=await handler({routeKey,pathParameters:{buildingId,kind},queryStringParameters,body:JSON.stringify(body),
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
    service_mask:3,cleaning:[{day:'2026-12-09',category:'Example',room:'101',status:'예정',scheduled_time:'09:15',scheduled_end:'10:15',internal:'omitted'}]
  }};
  const first=await call(write,'staff','b1','portal-summary',body);
  assert.equal(first[0],200);
  assert.deepEqual(await call(write,'staff','b1','portal-summary',body),first);
  assert.equal((await call(write,'staff','b1','portal-summary',{...body,requestId:'m2'}))[0],409);
  assert.equal((await call(write,'staff','b1','portal-summary',{...body,payload:{different:true}}))[0],409);
  assert.equal((await call(read,'staff','b1','portal-summary'))[1].revision,1);
  const [status,view]=await call('GET /api/building','customer','b1');
  assert.equal(status,200);
  assert.equal(view.building.service_mask,3);
  assert.equal((await call('GET /api/buildings','staff'))[1].buildings[0].service_mask,3);
  assert.equal((await call('GET /api/buildings','root'))[1].buildings.find(b=>b.id==='b2').service_mask,undefined);
  assert.equal(view.building.cleaning[0].scheduled_time,'09:15');
  assert.equal(view.building.cleaning[0].scheduled_end,'10:15');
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

test('PC registration uses authenticated company scope and is idempotent',async()=>{
 const call=fixture(), id='pc-'+ 'a'.repeat(32);
 const body={baseRevision:0,schemaVersion:1,requestId:'register',payload:{building_name:'Synthetic building'}};
 for(const role of ['root','customer','deputy'])assert.equal((await call(write,role,id,'portal-registration',body))[0],403);
 assert.equal((await call(write,'staff',id,'portal-registration',body))[0],200);
 assert.equal((await call(write,'staff',id,'portal-registration',body))[0],200);
 assert.equal((await call(write,'staff',id,'portal-registration',{...body,payload:{building_name:'Changed'}}))[0],409);
 assert.equal((await call(write,'staff','b2','portal-registration',body))[0],400);
 assert.equal((await call(write,'staff',id,'portal-summary',{baseRevision:0,schemaVersion:1,requestId:'summary',payload:{service_mask:3,units:[{number:'101',status:'공실'}],rent_unpaid:100}}))[0],200);
 const catalog=(await call('GET /api/buildings','staff'))[1].buildings;
 const building=catalog.find(b=>b.id===id);
 assert.equal(building.total_units,1);assert.equal(building.vacant_units,1);assert.equal(building.unpaid,100);
 assert.equal((await call('GET /api/building','deputy',id))[0],404);
});

test('official location cannot be written using generic sync and catalog respects existing scope',async()=>{const call=fixture();const result=await call(write,'staff','b1','official-address-location',{baseRevision:0,schemaVersion:1,requestId:'badpin',payload:{source:'juso',e:900000,n:1490000}});assert.equal(result[0],403);const catalog=(await call('GET /api/buildings','staff'))[1].buildings;assert.equal(catalog.length,1);assert.equal(Object.hasOwn(catalog[0],'location'),false);});

test('official address lookup uses exact address and matched building identifier; never accepts guessed coordinates',async()=>{
 const id='5011010100100010000000001',road='제주특별자치도 제주시 가상로 1',jibun='제주특별자치도 제주시 가상동 1',fields={admCd:'5011010100',rnMgtSn:'501103000001',udrtYn:'0',buldMnnm:'1',buldSlno:'0',bdMgtSn:id};let calls=0;
 const fetcher=async url=>{calls++;const u=new URL(url);assert.equal(u.hostname,'business.juso.go.kr');const coord=u.pathname.endsWith('addrCoordApi.do');assert.equal(u.searchParams.get('confmKey'),coord?'mock-coord':'mock-search');return {ok:true,json:async()=>({results:{common:{errorCode:'0',totalCount:'1'},juso:[coord?{...fields,entX:'910000',entY:'1490000'}:{...fields,roadAddrPart1:road,jibunAddr:jibun}]}})};};
 const resolve=portal.createAddressResolver({searchKey:'mock-search',coordinateKey:'mock-coord',fetcher});
 const call=fixture(resolve),payload={road,jibun,building_id:id};
 const body={baseRevision:0,schemaVersion:1,requestId:'address-1',payload};
 assert.equal((await call(write,'customer','b1','portal-address',body))[0],403);
 assert.equal((await call(write,'staff','b2','portal-address',body))[0],404);
 assert.equal((await call(write,'staff','b1','portal-address',{...body,payload:{...payload,e:910000,n:1490000}}))[0],400);
 assert.equal(calls,0);
 const first=await call(write,'staff','b1','portal-address',body);assert.equal(first[0],200);assert.equal(first[1].locationStatus,'resolved');assert.equal(calls,2);
 assert.deepEqual(await call(write,'staff','b1','portal-address',body),first);assert.equal(calls,2);
 const list=(await call('GET /api/buildings','customer'))[1].buildings;
 assert.deepEqual(list[0].location,{source:'juso',e:910000,n:1490000});assert.equal(list[0].address,road);
 assert.equal((await call('GET /api/buildings','deputy'))[1].buildings[0].location,undefined);
 assert.equal((await call(write,'staff','b1','portal-address',{...body,baseRevision:1,requestId:'address-2',payload:{road:'제주특별자치도 제주시 가상로 2'}}))[1].locationStatus,'not_found');
 const changed=(await call('GET /api/buildings','staff'))[1].buildings[0];assert.equal(changed.location,undefined);assert.equal(changed.address,'제주특별자치도 제주시 가상로 2');
});
test('address without keys is retained, with no invented pin',async()=>{
 const call=fixture(),body={baseRevision:0,schemaVersion:1,requestId:'addr',payload:{road:'가상로 1'}};
 assert.equal((await call(write,'staff','b1','portal-address',body))[1].locationStatus,'not_configured');
 const view=(await call('GET /api/buildings','staff'))[1].buildings[0];assert.equal(view.address,'가상로 1');assert.equal(view.location,undefined);
});

test('inline deploy template is within CloudFormation byte limit and compiled handler loads',async()=>{
 const {mkdtemp,readFile,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),{execFileSync}=await import('node:child_process'),{createRequire}=await import('node:module'),{writeFile}=await import('node:fs/promises');
 const dir=await mkdtemp(join(tmpdir(),'jz-backend-'));
 try{const output=join(dir,'backend.json');execFileSync(process.execPath,['scripts/build-backend.mjs',output]);const raw=await readFile(output);assert.ok(raw.byteLength<=51200);const code=JSON.parse(raw).Resources.Handler.Properties.Code.ZipFile;const modulePath=join(dir,'portal.cjs');await writeFile(modulePath,code);const packaged=createRequire(import.meta.url)(modulePath);assert.equal(typeof packaged.createHandler,'function');assert.equal(typeof packaged.createAddressResolver,'function');assert.deepEqual(packaged.addressInput({road:'가상로 1'}),portal.addressInput({road:'가상로 1'}));}
 finally{await rm(dir,{recursive:true,force:true});}
});


test('central address search is role protected, validates input, and returns only public address fields',async()=>{
 const calls=[];const search=portal.createAddressSearch({searchKey:'synthetic-secret',fetcher:async(url,options)=>{
  calls.push([url,options]);return {ok:true,text:async()=>JSON.stringify({results:{common:{errorCode:'0',totalCount:'21'},juso:[{roadAddr:'Synthetic road 1',jibunAddr:'Synthetic lot',zipNo:'12345',bdMgtSn:'1'.repeat(25),admCd:'2'.repeat(10),bdNm:'Synthetic',secret:'do not return'}]}})};
 }});
 const profiles={staff:{active:true,role:'company_admin'},owner:{active:true,role:'owner'},disabled:{active:false,role:'company_admin'}};
 const handler=createHandler({get:k=>k.pk==='ACCOUNT'?profiles[k.sk]:null},undefined,null,null,null,undefined,search);
 const call=(sub,body,token_use='access')=>handler({routeKey:'POST /api/address/search',body:JSON.stringify(body),requestContext:sub?{authorizer:{jwt:{claims:{sub,token_use}}}}:{}});
 const input={keyword:'Synthetic road',page:2};
 assert.equal((await call(null,input)).statusCode,401);assert.equal((await call('staff',input,'id')).statusCode,401);
 for(const sub of ['owner','disabled','unknown'])assert.equal((await call(sub,input)).statusCode,403);
 for(const invalid of [{keyword:'a',page:1},{keyword:'abc',page:0},{keyword:'abc',page:1,detail:'private'},{keyword:'abc',page:1001}])assert.equal((await call('staff',invalid)).statusCode,400);
 assert.equal(calls.length,0);
 const result=await call('staff',input);assert.equal(result.statusCode,200);assert.equal(result.headers['cache-control'],'no-store');
 assert.deepEqual(JSON.parse(result.body),{total:21,rows:[{road:'Synthetic road 1',jibun:'Synthetic lot',postal:'12345',building_name:'Synthetic',building_id:'1'.repeat(25),admin_code:'2'.repeat(10)}]});
 assert.equal(calls[0][0],'https://business.juso.go.kr/addrlink/addrLinkApi.do');assert.equal(calls[0][1].method,'POST');assert.equal(calls[0][1].body.get('confmKey'),'synthetic-secret');assert.equal(calls[0][1].body.get('currentPage'),'2');assert.equal(calls[0][1].redirect,'error');
 assert.equal((await portal.createAddressSearch()({keyword:'abc',page:1})).statusCode,503);
 const failed=await portal.createAddressSearch({searchKey:'synthetic-secret',fetcher:async()=>{throw Error('synthetic-secret')}})({keyword:'abc',page:1});assert.equal(failed.statusCode,502);assert.doesNotMatch(failed.body,/synthetic-secret/);
 const {readFile}=await import('node:fs/promises');const config=JSON.parse(await readFile(new URL('../infrastructure/backend.json',import.meta.url),'utf8'));assert.equal(config.Resources.AddressSearch.Properties.AuthorizationType,'JWT');assert.equal(config.Resources.AddressSearch.Properties.RouteKey,'POST /api/address/search');
});


test('manual work calendar record stays separate from summary and within existing building permission',async()=>{
 const call=fixture(),body={requestId:'calendar1',baseRevision:0,schemaVersion:1,payload:{events:[{id:'event1',day:'2026-12-11',title:'Synthetic',kind:'기타 업무',status:'예정',time:'',memo:''}]}};
 assert.equal((await call(write,'staff','b1','work-calendar',body))[0],200);
 assert.deepEqual((await call(read,'staff','b1','work-calendar'))[1].payload,body.payload);
 assert.equal((await call(write,'staff','b1','work-calendar',{...body,requestId:'calendar2'}))[0],409);
 for(const role of ['customer','deputy']){assert.ok([403,404].includes((await call(read,role,'b1','work-calendar'))[0]));assert.ok([403,404].includes((await call(write,role,'b1','work-calendar',body))[0]));}
 assert.equal((await call(read,'staff','b2','work-calendar'))[0],404);
 assert.equal((await call(read,'staff','b1','portal-summary'))[0],404);
 const view=(await call('GET /api/building','customer','b1'))[1].building;assert.equal(view.events,undefined);
});

test('cleaning-only legacy registration does not project stale rental metrics',async()=>{
 const call=fixture();
 const payload={service_mask:1,units:[{number:'101',status:'공실',rent_unpaid:100}],rent_unpaid:100,rent_received:200,fee_received:50,monthly:[200],cleaning:[]};
 assert.equal((await call(write,'staff','b1','portal-summary',{requestId:'clean-only',baseRevision:0,schemaVersion:1,payload}))[0],200);
 const list=(await call('GET /api/buildings','customer'))[1].buildings[0];
 assert.equal(list.service_mask,1);assert.equal(list.total_units,0);assert.equal(list.unpaid,0);
 const detail=(await call('GET /api/building','customer','b1'))[1].building;
 assert.equal(detail.service_mask,1);assert.deepEqual(detail.units,[]);assert.deepEqual(detail.monthly,[]);
 for(const k of ['rent_received','fee_received','rent_unpaid','fee_unpaid'])assert.equal(detail[k],0);
 assert.deepEqual((await call(read,'staff','b1','portal-summary'))[1].payload,payload);
});

test('optional managed unit nickname is projected without changing the stable number',async()=>{const call=fixture();const payload={service_mask:7,units:[{number:'302',label:'본채',status:'공실'}]};assert.equal((await call(write,'staff','b1','portal-summary',{requestId:'label',baseRevision:0,schemaVersion:1,payload}))[0],200);const u=(await call('GET /api/building','customer','b1'))[1].building.units[0];assert.equal(u.number,'302');assert.equal(u.label,'본채');});

test('facility reports enforce author identity, preserve creation, and reject cross-account edits',async()=>{
 const call=fixture(),kind='facility-reports',p={id:'post1',day:'2026-12-15',kind:'청소',status:'완료',title:'가상',body:'내용',room:'',video:'',writer:'forged',created:'2026-12-15T00:00:00Z'};
 const body=(posts,baseRevision,requestId)=>({posts,baseRevision,requestId});
 const put=(sub,id,posts,rev,req)=>call(write,sub,id,kind,{baseRevision:rev,requestId:req,schemaVersion:1,payload:{posts}});
 assert.equal((await put('staff','b1',[p],0,'one'))[0],200);
 const view=(await call(read,'staff','b1',kind))[1],original=view.payload.posts[0];
 assert.equal(original.writer,'staff');assert.equal(original.created,'2026-12-09T00:00:00Z');assert.deepEqual(view.editableIds,['post1']);
 assert.equal((await call(read,'customer','b1',kind))[0],200);
 assert.deepEqual((await call(read,'customer','b1',kind))[1].editableIds,[]);
 assert.equal((await put('customer','b1',[{...original,body:'changed'}],1,'denied'))[0],403);
 assert.equal((await put('staff','b1',[{...original,writer:'other'}],1,'forged'))[0],403);
 assert.equal((await put('staff','b1',[],1,'remove'))[0],403);
 assert.equal((await put('staff','b1',[{...original,body:'edited'}],1,'edit'))[0],200);
 const edited=(await call(read,'staff','b1',kind))[1].payload.posts[0];
 assert.equal(edited.body,'edited');assert.equal(edited.created,original.created);assert.ok(edited.edited_at);
 assert.equal((await put('staff','b1',[original],1,'stale'))[0],409);
 assert.equal((await call(read,'deputy','b1',kind))[0],404);
 assert.equal((await put('deputy','b2',[p],0,'deputy1'))[0],200);
});

test('schedule window finite recurrence, legacy and delta protection',async()=>{
 const call=fixture(),kind='schedule-window',old={id:'old',day:'2026-12-11',title:'Old',kind:'청소',status:'예정',time:'',memo:''};
 const put=(payload,requestId)=>call(write,'staff','b1',kind,{baseRevision:0,schemaVersion:1,requestId,payload});
 const get=(months,known='')=>call(read,'staff','b1',kind,undefined,'access',{months,known});
 assert.equal((await call(write,'staff','b1','work-calendar',{baseRevision:0,schemaVersion:1,requestId:'legacy',payload:{events:[old]}}))[0],200);
 assert.equal((await get('2026-12'))[1].buckets[0].events[0].id,'old');
 const event={day:'2026-12-15',title:'Repeat',kind:'청소',status:'예정',time:'09:00',end:'10:00',memo:''},create={op:'create',event,pattern:{mode:'repeat',months:1,weekdays:[1,3,5]}};
 const result=await put(create,'series');assert.equal(result[0],200);assert.equal(result[1].count,13);assert.deepEqual(await put(create,'series'),result);
 const dec=(await get('2026-12'))[1].buckets[0];assert.ok(dec.events.some(p=>p.id==='old'));
 assert.equal((await get('2026-12','2026-12:'+dec.revision))[1].buckets[0].unchanged,true);
 const first=dec.events.find(p=>p.series==='series');
 assert.equal((await put({op:'edit',id:first.id,fromDay:first.day,expected:first.version,event:{...event,day:'2027-01-02',title:'Moved'}},'move'))[0],200);
 assert.equal((await put({op:'edit',id:first.id,fromDay:first.day,expected:first.version,event},'stale'))[0],409);
 assert.ok((await get('2027-01'))[1].buckets[0].events.some(p=>p.id===first.id&&p.title==='Moved'));
 assert.equal((await get('2026-12'))[1].buckets[0].events.some(p=>p.id===first.id),false);
 assert.equal((await call(write,'staff','b1','work-calendar',{baseRevision:1,schemaVersion:1,requestId:'old-client',payload:{events:[]}}))[0],409);
 assert.equal((await call(read,'customer','b1',kind,undefined,'access',{months:'2026-12'}))[0],403);
 assert.equal((await call(read,'staff','b1','schedule-month-2026-12'))[0],403);
});

test('private report photo authorization and legacy metadata preservation',async()=>{
 const calls=[],id='a'.repeat(32),post={id:'post1',day:'2026-12-15',kind:'청소',status:'완료',title:'Test',body:'Test',room:'',video:'',writer:'staff',created:'2026-12-09T00:00:00Z',photos:[id]};
 const media={prepare:(...a)=>{calls.push(['prepare',...a]);return [];},links:(...a)=>{calls.push(['links',...a]);return [];},finalize:async(...a)=>calls.push(['finalize',...a])};
 const call=fixture(undefined,media),writePost=(p,rev,req)=>call(write,'staff','b1','facility-reports',{requestId:req,baseRevision:rev,schemaVersion:1,payload:{posts:[p]}});
 assert.equal((await call(write,'customer','b1','facility-media',{postId:'post1',ids:[id]}))[0],403);
 assert.equal((await call(write,'staff','b1','facility-media',{postId:'post1',ids:[id]}))[0],200);
 assert.equal((await writePost(post,0,'new'))[0],200);
 assert.ok(calls.some(x=>x[0]==='finalize'&&x[1]==='staff'&&x[2]==='b1'));
 assert.equal((await call(read,'customer','b1','facility-media',undefined,'access',{postId:'post1'}))[0],200);
 assert.equal((await call(read,'deputy','b1','facility-media',undefined,'access',{postId:'post1'}))[0],404);
 const {photos,...legacy}=post;
 assert.equal((await writePost({...legacy,body:'legacy edit'},1,'edit'))[0],200);
 assert.deepEqual((await call(read,'staff','b1','facility-reports'))[1].payload.posts[0].photos,[id]);
 assert.equal((await call(write,'staff','b1','facility-media',{postId:'post1',ids:[id]}))[0],403);
});
test('media signing scopes keys and expires in five minutes',()=>{
 const signed=portal.mediaSign('test-bucket','ap-southeast-2',{access:'FAKE',secret:'synthetic',token:'token'},'2026-12-16T01:30:00Z');
 const key=portal.photoKey('b1','p1','a'.repeat(32),'full'),post=signed.post('staging/a/'+key,768000),policy=JSON.parse(Buffer.from(post.fields.policy,'base64'));
 assert.equal(policy.expiration,'2026-12-16T01:35:00.000Z');assert.ok(policy.conditions.some(c=>Array.isArray(c)&&c[0]==='content-length-range'&&c[2]===768000));
 assert.equal(new URL(signed.get(key)).searchParams.get('X-Amz-Expires'),'300');
 assert.match(key,/^buildings\/b1\/reports\/p1\//);
});
