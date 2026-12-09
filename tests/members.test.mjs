import test from 'node:test';import assert from 'node:assert/strict';import portal from '../backend/portal.cjs';
const {createHandler,createMembers}=portal;
const now=()=> '2026-12-09T14:00:00Z';
function fixture(){
 const db=new Map([['ACCOUNT/root',{role:'site_admin',active:true}],['ACCOUNT/owner',{role:'owner',active:true,buildingIds:['b1']}]]),key=x=>x.pk+'/'+x.sk;
 const user=(username,sub,status='CONFIRMED')=>({Username:username,Enabled:true,UserStatus:status,Attributes:[{Name:'sub',Value:sub},{Name:'email',Value:'fake@example.test'}]});
 const users=new Map([['root',user('root','root')],['owner',user('owner','owner')]]);let invitations=0;
 const store={get:async k=>db.get(key(k)),put:async x=>db.set(key(x),x),insertOnce:async x=>{if(db.has(key(x)))return false;db.set(key(x),x);return true;},buildings:async()=>({items:[{id:'b1',company_id:'c1',building_name:'Example'}]})};
 const directory={list:async()=>({users:[...users.values()]}),get:async name=>users.get(name),create:async name=>{invitations++;const u=user(name,'newsub','FORCE_CHANGE_PASSWORD');users.set(name,u);return u;},disable:async name=>{users.get(name).Enabled=false;},enable:async name=>{users.get(name).Enabled=true;},resend:async()=>{}};
 const handler=createHandler(store,now,null,null,createMembers(store,now,directory));
 const call=(sub,body,origin='https://jejuzipsa.kr',auth_time=Date.parse(now())/1000+1)=>handler({routeKey:body?'POST /api/session/members':'GET /api/session',queryStringParameters:body?{}:{view:'members'},headers:{origin},body:JSON.stringify(body),requestContext:{authorizer:{jwt:{claims:{sub,token_use:'access',auth_time}}}}});
 return {call,db,users,inviteCount:()=>invitations};
}
test('member directory and mutations require administrator, origin and valid building scope',async()=>{
 const f=fixture(),body={action:'create',username:'example-user',email:'fake@example.test',role:'owner',scope:['b1']};
 assert.equal((await f.call('owner')).statusCode,403);
 assert.equal((await f.call('owner',body)).statusCode,403);
 assert.equal((await f.call('root',body,'https://foreign.example')).statusCode,403);
 assert.equal((await f.call('root',{...body,scope:['unknown']})).statusCode,400);
 assert.equal((await f.call('root',{...body,role:'site_admin'})).statusCode,400);
 assert.equal(f.inviteCount(),0);
 assert.equal((await f.call('root',body)).statusCode,201);
 assert.deepEqual(f.db.get('ACCOUNT/newsub').buildingIds,['b1']);
 assert.equal(f.inviteCount(),1);
 const data=JSON.parse((await f.call('root')).body);assert.equal(data.users.length,3);assert.equal(data.buildings[0].companyId,'c1');
});
test('protect administrator; disable and re-enable keep prior authentication invalid',async()=>{
 const f=fixture();
 assert.equal((await f.call('root',{action:'disable',username:'root'})).statusCode,403);
 assert.equal((await f.call('root',{action:'disable',username:'owner'})).statusCode,200);
 assert.equal(f.db.get('ACCOUNT/owner').active,false);assert.equal(f.users.get('owner').Enabled,false);
 assert.equal((await f.call('root',{action:'enable',username:'owner'})).statusCode,200);
 assert.equal(f.db.get('ACCOUNT/owner').active,true);assert.equal(f.db.get('ACCOUNT/owner').revokedBefore,Date.parse(now())/1000);
 assert.equal((await f.call('owner',null,'https://jejuzipsa.kr',Date.parse(now())/1000-1)).statusCode,401);
});
