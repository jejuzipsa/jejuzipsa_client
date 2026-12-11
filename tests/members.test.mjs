import test from 'node:test';import assert from 'node:assert/strict';import portal from '../backend/portal.cjs';
const {createHandler,createMembers}=portal;
const now=()=> '2026-12-09T14:00:00Z',t=Date.parse(now())/1000;
function fixture(){
 const profiles={root:{role:'site_admin',active:true},mainA:{role:'company_admin',active:true,companyIds:['c1']},mainB:{role:'company_admin',active:true,companyIds:['c2']},childA:{role:'owner',active:true,parentSub:'mainA',parentUsername:'mainA',buildingIds:['b1','b2']},childB:{role:'sub_admin',active:true,parentSub:'mainB',buildingIds:['b2']}};
 const buildings=[{id:'b1',company_id:'c1',building_name:'A'},{id:'b2',company_id:'c2',building_name:'B'}];
 const db=new Map([...Object.entries(profiles).map(([k,v])=>['ACCOUNT/'+k,v]),...buildings.map(x=>['BUILDING/'+x.id,x])]),key=x=>x.pk+'/'+x.sk;
 const user=(username,sub,status='CONFIRMED')=>({Username:username,Enabled:true,UserStatus:status,Attributes:[{Name:'sub',Value:sub},{Name:'email',Value:'fake@example.test'}]});
 const users=new Map(Object.keys(profiles).map(k=>[k,user(k,k)]));let invitations=0;
 const store={get:async k=>db.get(key(k)),put:async x=>db.set(key(x),x),insertOnce:async x=>{if(db.has(key(x)))return false;db.set(key(x),x);return true;},buildings:async()=>({items:buildings})};
 const directory={list:async()=>({users:[...users.values()]}),get:async name=>users.get(name),create:async name=>{invitations++;const u=user(name,'new'+invitations,'CONFIRMED');users.set(name,u);return u;},disable:async name=>{users.get(name).Enabled=false;},enable:async name=>{users.get(name).Enabled=true;},setPermanent:async(name,password)=>{users.get(name).UserStatus='CONFIRMED';},resend:async()=>{}};
 const handler=createHandler(store,now,null,null,createMembers(store,now,directory));
 const call=(sub,body,view='members',auth_time=t+1,origin='https://jejuzipsa.kr')=>handler({routeKey:body?'POST /api/session/members':view==='buildings'?'GET /api/buildings':'GET /api/session',queryStringParameters:body?{}:{view},headers:{origin},body:JSON.stringify(body),requestContext:{authorizer:{jwt:{claims:{sub,username:sub,token_use:'access',auth_time}}}}});
 return {call,db,users,inviteCount:()=>invitations};
}
const create=(role,scope=[])=>({action:'create',username:'newuser',password:'SyntheticPassword12!',contact:'010-0000-0000',role,scope});
test('site creates main administrators only; main creates own scoped children only',async()=>{
 const f=fixture();
 assert.equal((await f.call('root',create('owner'))).statusCode,400);
 assert.equal((await f.call('mainA',create('company_admin'))).statusCode,400);
 assert.equal((await f.call('mainA',create('owner',['b2']))).statusCode,400);
 assert.equal((await f.call('childA',create('owner'))).statusCode,403);
 assert.equal((await f.call('mainA',create('owner',['b1']),'members',t+1,'https://foreign.example')).statusCode,403);
 assert.equal(f.inviteCount(),0);
 assert.equal((await f.call('root',create('company_admin'))).statusCode,201);
 assert.match(f.db.get('ACCOUNT/new1').companyIds[0],/^company-/);
 assert.equal((await f.call('mainA',{...create('owner',['b1']),username:'newowner'})).statusCode,201);
 assert.equal(f.db.get('ACCOUNT/new2').parentSub,'mainA');
 assert.deepEqual(f.db.get('ACCOUNT/new2').buildingIds,['b1']);
});
test('list and mutations stay within parent hierarchy',async()=>{
 const f=fixture();
 assert.equal(JSON.parse((await f.call('root')).body).users.length,5);
 const list=JSON.parse((await f.call('mainA')).body);
 assert.deepEqual(list.users.map(x=>x.username),['childA']);
 assert.deepEqual(list.buildings.map(x=>x.id),['b1']);
 for(const [sub,target] of [['mainA','childB'],['mainA','mainB'],['root','root'],['root','childA']])
 assert.equal((await f.call(sub,{action:'disable',username:target})).statusCode,403);
 assert.equal((await f.call('mainA',{action:'disable',username:'childA'})).statusCode,200);
 assert.equal(f.db.get('ACCOUNT/childA').active,false);
});
test('child building access is bounded by active parent company and cutoff',async()=>{
 const f=fixture();
 assert.deepEqual(JSON.parse((await f.call('childA',null,'buildings')).body).buildings.map(x=>x.id),['b1']);
 assert.equal((await f.call('root',{action:'disable',username:'mainA'})).statusCode,200);
 assert.equal((await f.call('childA',null,'buildings')).statusCode,403);
 assert.equal((await f.call('root',{action:'enable',username:'mainA'})).statusCode,200);
 assert.equal((await f.call('childA',null,'buildings',t-1)).statusCode,401);
 assert.equal((await f.call('childA',null,'buildings',t+1)).statusCode,200);
});

test('direct issuance validates password and contact, never stores or returns password',async()=>{
 const f=fixture();
 assert.equal((await f.call('root',{...create('company_admin'),password:'short'})).statusCode,400);
 assert.equal((await f.call('root',{...create('company_admin'),contact:''})).statusCode,400);
 const p=await f.call('root',create('company_admin'));
 assert.equal(p.statusCode,201);assert.equal(f.db.get('ACCOUNT/new1').contact,'010-0000-0000');
 assert.ok(!p.body.includes('SyntheticPassword12!'));assert.ok(!JSON.stringify([...f.db.values()]).includes('SyntheticPassword12!'));
});
test('member counts use actual assigned accessible buildings, and personal info is self-only',async()=>{
 const f=fixture(),list=JSON.parse((await f.call('root')).body);
 assert.equal(list.users.find(x=>x.username==='mainA').buildingCount,1);
 assert.equal(list.users.find(x=>x.username==='childA').buildingCount,1);
 const own={action:'self-info',contact:'010-1111-2222',email:'owner@example.test',address:'Example street'};
 assert.equal((await f.call('childA',{...own,sub:'childB'})).statusCode,400);
 assert.equal((await f.call('childA',own,'members',t+1,'https://foreign.example')).statusCode,403);
 assert.equal((await f.call('childA',own)).statusCode,200);
 assert.equal(JSON.parse((await f.call('childA',null,'myinfo')).body).info.address,'Example street');
 assert.equal(JSON.parse((await f.call('childB',null,'myinfo')).body).info.address,'');
 assert.equal(JSON.parse((await f.call('mainA')).body).users[0].contact,'010-1111-2222');
 assert.equal(f.db.get('ACCOUNT/childA').role,'owner');
});

test('eight-character password policy accepts either case and rejects missing character classes',async()=>{
 for(const password of ['abcde12!','ABCDE12!']){
  const f=fixture(),p=await f.call('root',{...create('company_admin'),password});
  assert.equal(p.statusCode,201);assert.equal(JSON.parse(p.body).member.status,'CONFIRMED');
 }
 for(const password of ['abc12!','abcdef12','abcdefg!','1234567!']){
  const f=fixture();assert.equal((await f.call('root',{...create('company_admin'),password})).statusCode,400);
 }
});
test('authorized manager can convert a pending existing password, but not reset a confirmed account through this path',async()=>{
 const f=fixture();f.users.get('childA').UserStatus='FORCE_CHANGE_PASSWORD';
 const body={action:'update',username:'childA',role:'owner',scope:['b1'],password:'abcde12!'};
 assert.equal((await f.call('mainB',body)).statusCode,403);
 assert.equal((await f.call('mainA',body)).statusCode,200);
 assert.equal(f.users.get('childA').UserStatus,'CONFIRMED');
 assert.equal((await f.call('mainA',body)).statusCode,400);
});


test('new username is lowercase while existing member identifiers are not rewritten',async()=>{
 const f=fixture();const p=await f.call('root',{...create('company_admin'),username:'NeWUser'});
 assert.equal(p.statusCode,201);assert.equal(JSON.parse(p.body).member.username,'newuser');assert.ok(f.users.has('newuser'));
 assert.equal((await f.call('mainA',{action:'disable',username:'childA'})).statusCode,200);
});
