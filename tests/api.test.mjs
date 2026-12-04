import test from 'node:test';import assert from 'node:assert/strict';
import {createPortal,canAccess,visibleBuildings,ROLES} from '../lib/portal-auth.mjs';
import {hashPassword} from '../lib/security.mjs';
import snapshots from '../api/v1/snapshots.js';
function invoke(fn,req={}){let status,body;const headers={};const res={setHeader(k,v){headers[k]=v},status(n){status=n;return this},json(v){body=v}};return Promise.resolve(fn(req,res)).then(()=>({status,body,headers}));}
test('missing credentials or shared storage fail closed; upload remains locked',async()=>{for(const action of ['login','logout','session','buildings','building']){const r=await invoke(createPortal({env:{}})(action));assert.equal(r.status,503);assert.equal(r.body.error,'AUTH_STORAGE_NOT_CONFIGURED');assert.match(r.headers['Cache-Control'],/no-store/);}assert.equal((await invoke(snapshots)).status,503);});
test('role isolation',()=>{const a={active:true,role:ROLES.SITE},company={active:true,role:ROLES.COMPANY,companyIds:['demo-company-a']},owner={active:true,role:ROLES.OWNER,buildingIds:['demo-3']};assert.equal(visibleBuildings(a).length,3);assert.equal(visibleBuildings(company).length,2);assert.deepEqual(visibleBuildings(owner).map(b=>b.id),['demo-3']);assert.equal(visibleBuildings({...a,active:false}).length,0);assert.equal(canAccess({active:true,role:'unknown'},{id:'demo-3'}),false);});
test('admin login, secure cookie, list/detail, logout and password rotation',async()=>{
 const hash=await hashPassword('synthetic-test-password'),env={JZ_ADMIN_USERNAME:'test-admin',JZ_ADMIN_PASSWORD_HASH:hash,JZ_PORTAL_ORIGIN:'https://example.test',UPSTASH_REDIS_REST_URL:'https://redis.example.test',UPSTASH_REDIS_REST_TOKEN:'synthetic'};
 const store=new Map();let clock=100000;
 const command=async(c,args)=>{const [op,key,val]=args;if(op==='SET'){store.set(key,val);return 'OK';}if(op==='DEL'){store.delete(key);return 1;}if(op==='EVAL'){const k=args[3];if(key.includes('INCR')){const n=(store.get(k)||0)+1;store.set(k,n);return n;}const state=store.get(k);if(!state)return null;const v=JSON.parse(state);if(v.version!==args[4]||v.expires<=Number(args[5])){store.delete(k);return null;}return state;}throw Error('unexpected');};
 const p=createPortal({env,command,now:()=>clock}),post={method:'POST',headers:{origin:env.JZ_PORTAL_ORIGIN,'content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'},body:{username:'test-admin',password:'synthetic-test-password'}};
 assert.equal((await invoke(p('buildings'),{method:'GET'})).status,401);
 assert.equal((await invoke(p('login'),{...post,headers:{...post.headers,origin:'https://bad.test'}})).status,403);
 assert.equal((await invoke(p('login'),{...post,body:{...post.body,password:'wrong'}})).status,401);
 let r=await invoke(p('login'),post);assert.equal(r.status,200);assert.equal(r.body.account.role,ROLES.SITE);assert.match(r.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Strict/);
 let req={method:'GET',headers:{cookie:r.headers['Set-Cookie'].split(';')[0]}};assert.equal((await invoke(p('session'),req)).status,200);r=await invoke(p('buildings'),req);assert.equal(r.body.buildings.length,3);assert.equal(r.body.demo,true);
 assert.equal((await invoke(p('building'),{...req,query:{id:'demo-2'}})).body.building.id,'demo-2');assert.equal((await invoke(p('building'),{...req,query:{id:'unknown'}})).status,404);
 const out=await invoke(p('logout'),{method:'POST',headers:{...req.headers,origin:env.JZ_PORTAL_ORIGIN}});assert.equal(out.status,200);assert.match(out.headers['Set-Cookie'],/Max-Age=0/);assert.equal((await invoke(p('session'),req)).status,401);
 r=await invoke(p('login'),post);req.headers.cookie=r.headers['Set-Cookie'].split(';')[0];env.JZ_ADMIN_PASSWORD_HASH=await hashPassword('new-synthetic-password');assert.equal((await invoke(p('session'),req)).status,401);
 env.JZ_ADMIN_PASSWORD_HASH=hash;r=await invoke(p('login'),post);req.headers.cookie=r.headers['Set-Cookie'].split(';')[0];clock+=86401;assert.equal((await invoke(p('session'),req)).status,401);
 const denied=createPortal({env,command:async()=>11});assert.equal((await invoke(denied('login'),post)).status,429);
 const failed=createPortal({env,command:async()=>{throw Error('offline')}});assert.equal((await invoke(failed('login'),post)).status,503);
});
