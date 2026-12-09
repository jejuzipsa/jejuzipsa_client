import test from 'node:test';import assert from 'node:assert/strict';import portal from '../backend/portal.cjs';import {readFile} from 'node:fs/promises';
const {createHandler,createSessionService}=portal;
const now=()=> '2026-12-09T14:00:00Z',at=Date.parse(now())/1000;
function fixture(){
 const m=new Map(),k=x=>x.pk+'/'+x.sk;
 const store={get:async x=>m.get(k(x)),put:async x=>m.set(k(x),x),setCutoff:async x=>{if(!m.has(k(x))||m.get(k(x)).revision<x.revision)m.set(k(x),x);}};
 for(const [sub,role] of [['root','site_admin'],['owner','owner']])m.set('ACCOUNT/'+sub,{active:true,role});
 const claim=(sub='root',auth_time=at-100)=>({sub,auth_time,origin_jti:'origin-'+sub,token_use:'access'});
 const jwt=c=>'header.'+Buffer.from(JSON.stringify(c)).toString('base64url')+'.signature';
 const sessions=createSessionService(store,now,async refresh=>({access_token:jwt(claim(refresh.startsWith('owner')?'owner':'root'))}),async()=>{});
 const handler=createHandler(store,now,null,sessions);
 const call=(routeKey,c,body={},cookie,origin='https://jejuzipsa.kr')=>handler({routeKey,headers:{origin},body:JSON.stringify(body),cookies:cookie?[cookie]:[],requestContext:c?{authorizer:{jwt:{claims:c}}}:{}});
 return {m,store,claim,call};
}
test('global logout requires administrator and confirmation; rejects old and refreshed authentication',async()=>{
 const f=fixture();
 assert.equal((await f.call('POST /api/session/logout-all',f.claim('owner'),{confirm:true})).statusCode,403);
 assert.equal((await f.call('POST /api/session/logout-all',f.claim(),{})).statusCode,400);
 assert.equal((await f.call('POST /api/session/logout-all',f.claim(),{confirm:true})).statusCode,200);
 for(const sub of ['root','owner']){
  assert.equal((await f.call('GET /api/session',{...f.claim(sub),iat:at+100})).statusCode,401);
  assert.equal((await f.call('GET /api/session',f.claim(sub,at+1))).statusCode,200);
 }
});
test('secure session persistence, matching identity, origin, restore and logout',async()=>{
 const f=fixture(),p=await f.call('POST /api/session/persist',f.claim(),{refreshToken:'root-refresh-synthetic'});
 assert.equal(p.statusCode,200);assert.match(p.cookies[0],/Secure; HttpOnly; SameSite=Strict/);
 const cookie=p.cookies[0].split(';')[0];
 assert.ok(!p.body.includes('refresh'));
 assert.equal((await f.call('POST /api/session/restore',null,{},cookie,'https://other.example')).statusCode,403);
 assert.equal((await f.call('POST /api/session/restore',null,{},cookie)).statusCode,200);
 assert.equal((await f.call('POST /api/session/persist',f.claim(),{refreshToken:'owner-refresh-synthetic'})).statusCode,401);
 assert.equal((await f.call('POST /api/session/end',null,{},cookie)).statusCode,200);
 assert.equal((await f.call('POST /api/session/restore',null,{},cookie)).statusCode,401);
});
test('global cutoff prevents remembered session restoration',async()=>{
 const f=fixture(),p=await f.call('POST /api/session/persist',f.claim('owner'),{refreshToken:'owner-refresh-synthetic'});
 await f.call('POST /api/session/logout-all',f.claim(),{confirm:true});
 assert.equal((await f.call('POST /api/session/restore',null,{},p.cookies[0].split(';')[0])).statusCode,401);
});
test('session routes use uncached same-origin CloudFront and browser storage has marker only',async()=>{
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8'),a=await read('public/app.js'),j=JSON.parse(await read('infrastructure/backend.json')),w=JSON.parse(await read('infrastructure/website.json'));
 assert.ok(a.includes("localStorage.setItem(rememberMarker,'1')"));
 assert.ok(!/localStorage.setItem[^\n]*(?:Token|token)/.test(a));
 assert.equal(j.Resources.SessionLogoutAll.Properties.AuthorizationType,'JWT');
 assert.equal(j.Resources.SessionRestore.Properties.AuthorizationType,'NONE');
 assert.equal(j.Resources.PortalClient.Properties.RefreshTokenValidity,30);
 assert.equal(w.Resources.Distribution.Properties.DistributionConfig.CacheBehaviors['Fn::If'][1][0].PathPattern,'/api/session/*');
});

test('browser refresh validates the same authenticated account and original session',async()=>{
 const vm=await import('node:vm');
 const a=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const code=a.slice(a.indexOf('function readToken('),a.indexOf('async function sessionPost('));
 const ctx=vm.createContext({atob});
 vm.runInContext(code,ctx);
 const token=(sub,origin,auth,exp)=>'h.'+Buffer.from(JSON.stringify({sub,origin_jti:origin,auth_time:auth,exp})).toString('base64url')+'.s';
 const old=token('alice','s1',1,10);
 ctx.old=old;ctx.valid=token('alice','s1',1,20);ctx.changed=token('bob','s2',2,20);ctx.other=token('alice','s2',1,20);
 assert.equal(vm.runInContext('sameSession(old,valid)',ctx),true);
 assert.equal(vm.runInContext('sameSession(old,changed)',ctx),false);
 assert.equal(vm.runInContext('sameSession(old,other)',ctx),false);
});
