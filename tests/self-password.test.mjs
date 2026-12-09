import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import portal from '../backend/portal.cjs';
const {createHandler,createMembers,createSessionService}=portal;
const now=()=> '2026-12-09T14:00:00Z',at=Date.parse(now())/1000;
function fixture({failCutoff=false,failSignout=false}={}){
 const m=new Map([['ACCOUNT/owner',{active:true,role:'owner'}],['ACCOUNT/other',{active:true,role:'owner'}]]),calls=[],k=x=>x.pk+'/'+x.sk;
 const store={get:async x=>m.get(k(x)),put:async x=>m.set(k(x),x),setCutoff:async x=>{if(failCutoff)throw Error('unavailable');m.set(k(x),x);}};
 const directory={changePassword:async(token,old,next)=>{calls.push({op:'change',token});if(old!=='SyntheticOld12!')throw Object.assign(Error('invalid'),{name:'NotAuthorizedException'});},signOut:async token=>{calls.push({op:'signout',token});if(failSignout)throw Error('unavailable');}};
 const claims=(sub='owner',auth_time=at-10)=>({sub,auth_time,origin_jti:'origin-'+sub,token_use:'access'});
 const jwt=c=>'h.'+Buffer.from(JSON.stringify(c)).toString('base64url')+'.s';
 const sessions=createSessionService(store,now,async()=>({access_token:jwt(claims())}),async()=>{});
 const handler=createHandler(store,now,null,sessions,createMembers(store,now,directory));
 const call=(body,{sub='owner',time=at-10,origin='https://jejuzipsa.kr',route='POST /api/session/members',cookie}={})=>handler({routeKey:route,headers:{origin,authorization:'Bearer '+jwt(claims(sub,time))},body:JSON.stringify(body),cookies:cookie?[cookie]:[],requestContext:{authorizer:{jwt:{claims:claims(sub,time)}}}});
 return {call,m,calls};
}
const change={action:'self-password',currentPassword:'SyntheticOld12!',newPassword:'SyntheticNew12!'};
test('password change is self-only, validates old password and rejects foreign origin',async()=>{
 const f=fixture();
 assert.equal((await f.call({...change,sub:'other'})).statusCode,400);
 assert.equal((await f.call(change,{origin:'https://foreign.example'})).statusCode,403);
 assert.equal((await f.call({...change,newPassword:'short'})).statusCode,400);
 assert.equal((await f.call({...change,newPassword:change.currentPassword})).statusCode,400);
 assert.equal(f.calls.length,0);
 assert.equal((await f.call({...change,currentPassword:'wrong'})).statusCode,400);
 assert.equal(f.m.has('AUTH#USER_CUTOFF/owner'),false);
});
test('successful change expires only original account sessions and clears cookie',async()=>{
 const f=fixture();
 const persisted=await f.call({refreshToken:'synthetic-refresh-token'},{route:'POST /api/session/persist'});
 assert.equal(persisted.statusCode,200);
 const cookie=persisted.cookies[0].split(';')[0];
 const result=await f.call(change);
 assert.equal(result.statusCode,200);assert.equal(JSON.parse(result.body).sessionsRevoked,true);
 assert.match(result.cookies[0],/Max-Age=0/);
 assert.deepEqual(f.calls.map(c=>c.op),['change','signout']);
 assert.equal((await f.call(null,{route:'GET /api/session'})).statusCode,401);
 assert.equal((await f.call({},{route:'POST /api/session/restore',cookie})).statusCode,401);
 assert.equal((await f.call(null,{route:'GET /api/session',sub:'other'})).statusCode,200);
 assert.equal((await f.call(null,{route:'GET /api/session',time:at+1})).statusCode,200);
 assert.ok(!JSON.stringify([...f.m.values()]).includes(change.newPassword));
 assert.ok(!result.body.includes(change.currentPassword));
});
test('partial signout failure reports password changed without claiming complete revocation',async()=>{
 const f=fixture({failSignout:true}),result=JSON.parse((await f.call(change)).body);
 assert.equal(result.changed,true);assert.equal(result.sessionsRevoked,false);assert.equal(result.applicationSessionsRevoked,true);
 assert.equal((await f.call(null,{route:'GET /api/session'})).statusCode,401);
});
test('AWS profile shows password form when supported and uses authenticated action',async()=>{
 const a=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.ok(a.includes("$('#password-form').hidden=!!awsPortalConfig&&!sessionFeatures?.changePassword"));
 assert.ok(a.includes("sessionPost('members',{action:'self-password',currentPassword,newPassword},true)"));
 assert.ok(a.includes("request('/api/change-password',{currentPassword,newPassword})"));
});

test('self-service password change also accepts the new eight-character policy',async()=>{
 const f=fixture();
 assert.equal((await f.call({...change,newPassword:'abcde12!'})).statusCode,200);
 for(const password of ['abcdef12','1234567!','abc12!','abcdefg!']){
  const g=fixture();assert.equal((await g.call({...change,newPassword:password})).statusCode,400);
 }
});
