import {TEST_ID,TEST_KEY,validateTest,testBuilding} from './sync-test.mjs';
import {createHash} from 'node:crypto';
import {hashPassword,verifyPassword,newSession,sessionDigest} from './security.mjs';

export const ROLES=Object.freeze({SITE:'site_admin',COMPANY:'company_admin',OWNER:'owner'});
export const ROLE_LABELS=Object.freeze({site_admin:'사이트 관리자',company_admin:'위탁관리자',owner:'건물주'});
const PREFIX='jejuzipsa-client:v1:';
const IDLE=600, MAX_AGE=86400;
const COOKIE='__Host-jzsession';
const PASSWORD_KEY=PREFIX+'account:bootstrap-admin:password';
const INITIALIZED_KEY=PREFIX+'account:bootstrap-admin:initialized';
// Durable keys: initialization marker prevents fallback if only the hash disappears.
const READ_HASH_SCRIPT="local h=redis.call('GET',KEYS[1]); local m=redis.call('GET',KEYS[2]); if h and m=='1' then return h end; if h or m or ARGV[1]=='' then return false end; redis.call('SET',KEYS[1],ARGV[1]); redis.call('SET',KEYS[2],'1'); return ARGV[1]";
const CHANGE_HASH_SCRIPT="if redis.call('GET',KEYS[1])~=ARGV[1] or redis.call('GET',KEYS[2])~='1' then return 0 end; local v=redis.call('GET',KEYS[3]); if not v then return 0 end; local ok,s=pcall(cjson.decode,v); if not ok or type(s)~='table' or s.version~=ARGV[3] or type(s.expires)~='number' or s.expires<=tonumber(ARGV[4]) then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); redis.call('DEL',KEYS[3]); return 1";
const HASH=/^scrypt-v1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/;
const digest=s=>createHash('sha256').update(s).digest('hex');
export function config(env=process.env){
  const username=env.JZ_ADMIN_USERNAME||'',hash=env.JZ_ADMIN_PASSWORD_HASH||'';
  const url=(env.UPSTASH_REDIS_REST_URL||env.KV_REST_API_URL||'').replace(/\/+$/,'');
  const token=env.UPSTASH_REDIS_REST_TOKEN||env.KV_REST_API_TOKEN||'';
  const origin=env.JZ_PORTAL_ORIGIN||'';
  let valid=false;try{const a=new URL(origin),b=new URL(url);valid=a.origin===origin&&a.protocol==='https:'&&b.protocol==='https:'&&!b.username&&!b.password&&!b.search&&!b.hash;}catch{}
  return {username,hash,url,token,origin,configured:valid&&username.length>0&&username.length<=100&&(!hash||HASH.test(hash))&&!!token};
}
export function canAccess(account,building){
  if(!account||account.active!==true||!building)return false;
  if(account.role===ROLES.SITE)return true;
  if(account.role===ROLES.COMPANY)return Array.isArray(account.companyIds)&&account.companyIds.includes(building.company_id);
  if(account.role===ROLES.OWNER)return Array.isArray(account.buildingIds)&&account.buildingIds.includes(building.id);
  return false;
}
async function redis(c,args){
  const response=await fetch(c.url,{method:'POST',headers:{Authorization:'Bearer '+c.token,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error('storage unavailable');
  const data=await response.json();if(data.error||!Object.hasOwn(data,'result'))throw Error('storage unavailable');return data.result;
}
const LIMIT_SCRIPT="local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n";
const SESSION_SCRIPT="local v=redis.call('GET',KEYS[1]); if not v then return false end; local ok,s=pcall(cjson.decode,v); if not ok or type(s)~='table' or s.version~=ARGV[1] or type(s.expires)~='number' or s.expires<=tonumber(ARGV[2]) then redis.call('DEL',KEYS[1]);return false end; redis.call('EXPIRE',KEYS[1],math.min(tonumber(ARGV[3]),s.expires-tonumber(ARGV[2])));return v";
const version=c=>digest(JSON.stringify([c.username,c.hash,ROLES.SITE]));
const sessionKey=t=>PREFIX+'session:'+sessionDigest(t);
function cookie(req){
  const raw=String(req.headers?.cookie||'');const values=raw.split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
  if(values.length!==1)return null;const t=values[0].slice(COOKIE.length+1);return /^[A-Za-z0-9_-]{43}$/.test(t)?t:null;
}
function setCookie(res,t,max){res.setHeader('Set-Cookie',COOKIE+'='+t+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+max);}
function reply(res,status,body){res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');return res.status(status).json(body);}
function account(c){return {id:'bootstrap-admin',username:c.username,role:ROLES.SITE,active:true,companyIds:[],buildingIds:[]};}
function publicAccount(a){return {username:a.username,role:a.role,roleLabel:ROLE_LABELS[a.role]};}
const monthly=[530,580,550,620,570,640,590,610,630,590,620,250];
// Synthetic fixtures only. Real snapshots remain locked.
const BUILDINGS=[['demo-1','예시 건물 1','demo-company-a',12],['demo-2','예시 건물 2','demo-company-a',6],['demo-3','예시 건물 3','demo-company-b',9]].map(([id,name,company_id,count],index)=>{
 const units=Array.from({length:count},(_,i)=>({number:String((Math.floor(i/3)+1)*100+i%3+1),status:i===0?'공실':i===1?'미납':'완납',rent_unpaid:i===1?600000:0,fee_unpaid:i===1?40000:0})).reverse();
 const series=monthly.map(n=>Math.round(n*(index+1)/3));
 const cleaning=[{day:'2026-12-07',category:'계단',status:'완료',completed_at:'2026-12-07T10:30:00+09:00'},{day:'2026-12-08',category:'호실 예약',room:units[0].number,status:'예정'},{day:'2026-12-10',category:index===1?'옥상':'주차장',status:'예정'},{day:'2026-12-14',category:'계단',status:'예정'},{day:'2026-12-17',category:'기타',status:'취소'},{day:'2026-12-21',category:'계단',status:'예정'},{day:'2026-12-28',category:'계단',status:'예정'}].map((t,i)=>({id:id+'-clean-'+i,...t}));
 return {id,company_id,building_name:name,updated_at:'2026-12-08T20:00:00+09:00',units,cleaning,rent_received:series.reduce((a,b)=>a+b,0)*10000,fee_received:count*40000*10,rent_unpaid:600000,fee_unpaid:40000,monthly:series};
});
export function visibleBuildings(a,buildings=BUILDINGS){return buildings.filter(b=>canAccess(a,b));}
export function createPortal({env=process.env,command=redis,now=()=>Math.floor(Date.now()/1000)}={}){
  return action=>async(req,res)=>{
    const c=config(env);if(!c.configured)return reply(res,503,{error:'AUTH_STORAGE_NOT_CONFIGURED'});
    const call=args=>command(c,args);
    const post=action==='login'||action==='logout'||action==='change-password'||action==='sync-test';
    if(req.method!==(post?'POST':'GET'))return reply(res,405,{error:'METHOD_NOT_ALLOWED'});
    if(post&&req.headers?.origin!==c.origin)return reply(res,403,{error:'ORIGIN_DENIED'});
    try{
      const readHash=async()=>{const h=await call(['EVAL',READ_HASH_SCRIPT,'2',PASSWORD_KEY,INITIALIZED_KEY,c.hash]);if(typeof h!=='string'||!HASH.test(h))throw Error('credential storage unavailable');return h;};
      if(action==='login'){
        if(!String(req.headers?.['content-type']||'').toLowerCase().startsWith('application/json'))return reply(res,415,{error:'INVALID_CONTENT_TYPE'});
        if(Number(req.headers?.['content-length']||0)>4096)return reply(res,413,{error:'BODY_TOO_LARGE'});
        let body=req.body;if(typeof body==='string'){if(body.length>4096)return reply(res,413,{error:'BODY_TOO_LARGE'});try{body=JSON.parse(body);}catch{return reply(res,400,{error:'INVALID_INPUT'});}}
        if(!body||typeof body.username!=='string'||typeof body.password!=='string'||body.username.length>100||body.password.length>256||!body.username||!body.password)return reply(res,400,{error:'INVALID_INPUT'});
        const ip=String(req.headers?.['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
        const count=await call(['EVAL',LIMIT_SCRIPT,'1',PREFIX+'attempt:ip:'+digest(ip),'900']);
        const total=await call(['EVAL',LIMIT_SCRIPT,'1',PREFIX+'attempt:global','900']);
        if(!Number.isFinite(Number(count))||!Number.isFinite(Number(total)))throw Error('invalid limit');
        if(Number(count)>10||Number(total)>60)return reply(res,429,{error:'TOO_MANY_ATTEMPTS'});
        c.hash=await readHash();
        const valid=await verifyPassword(body.password,c.hash);
        if(!valid||body.username!==c.username)return reply(res,401,{error:'INVALID_CREDENTIALS'});
        const old=cookie(req);if(old)await call(['DEL',sessionKey(old)]);
        const token=newSession();
        const state=JSON.stringify({version:version(c),expires:now()+MAX_AGE});
        const saved=await call(['SET',sessionKey(token),state,'EX',String(IDLE)]);
        if(saved!=='OK')throw Error('session not stored');
        setCookie(res,token,MAX_AGE);return reply(res,200,{account:publicAccount(account(c))});
      }
      const token=cookie(req);
      if(action==='logout'){if(token)await call(['DEL',sessionKey(token)]);setCookie(res,'',0);return reply(res,200,{ok:true});}
      if(!token)return reply(res,401,{error:'LOGIN_REQUIRED'});
      c.hash=await readHash();
      const state=await call(['EVAL',SESSION_SCRIPT,'1',sessionKey(token),version(c),String(now()),String(IDLE)]);
      if(typeof state!=='string'){setCookie(res,'',0);return reply(res,401,{error:'LOGIN_REQUIRED'});}
      const a=account(c);
      if(action==='change-password'){
        if(!String(req.headers?.['content-type']||'').toLowerCase().startsWith('application/json'))return reply(res,415,{error:'INVALID_CONTENT_TYPE'});
        if(Number(req.headers?.['content-length']||0)>4096)return reply(res,413,{error:'BODY_TOO_LARGE'});
        let body=req.body;if(typeof body==='string'){if(body.length>4096)return reply(res,413,{error:'BODY_TOO_LARGE'});try{body=JSON.parse(body);}catch{return reply(res,400,{error:'INVALID_INPUT'});}}
        if(!body||typeof body.currentPassword!=='string'||!body.currentPassword||body.currentPassword.length>256||typeof body.newPassword!=='string'||body.newPassword.length<12||body.newPassword.length>256)return reply(res,400,{error:'PASSWORD_LENGTH'});
        if(body.currentPassword===body.newPassword)return reply(res,400,{error:'PASSWORD_UNCHANGED'});
        const n=await call(['EVAL',LIMIT_SCRIPT,'1',PREFIX+'attempt:password-change:'+digest(a.id),'900']);
        if(!Number.isFinite(Number(n)))throw Error('invalid limit');
        if(Number(n)>5)return reply(res,429,{error:'TOO_MANY_ATTEMPTS'});
        if(!await verifyPassword(body.currentPassword,c.hash))return reply(res,403,{error:'INVALID_CURRENT_PASSWORD'});
        const next=await hashPassword(body.newPassword);
        const changed=await call(['EVAL',CHANGE_HASH_SCRIPT,'3',PASSWORD_KEY,INITIALIZED_KEY,sessionKey(token),c.hash,next,version(c),String(now())]);
        if(changed!==1)return reply(res,409,{error:'PASSWORD_CHANGE_CONFLICT'});
        setCookie(res,'',0);return reply(res,200,{changed:true});
      }
      if(action==='session')return reply(res,200,{account:publicAccount(a)});
      if(action==='sync-test'){
        if(a.role!==ROLES.SITE)return reply(res,403,{error:'FORBIDDEN'});
        if(!String(req.headers?.['content-type']||'').toLowerCase().startsWith('application/json'))return reply(res,415,{error:'INVALID_CONTENT_TYPE'});
        if(Number(req.headers?.['content-length']||0)>20000)return reply(res,413,{error:'BODY_TOO_LARGE'});
        let body=req.body;try{if(typeof body==='string'){if(body.length>20000)return reply(res,413,{error:'BODY_TOO_LARGE'});body=JSON.parse(body);}if(JSON.stringify(body).length>20000)return reply(res,413,{error:'BODY_TOO_LARGE'});validateTest(body);}catch{return reply(res,400,{error:'INVALID_INPUT'});}
        const n=await call(['EVAL',LIMIT_SCRIPT,'1',PREFIX+'sync-test:rate','60']);if(!Number.isFinite(Number(n)))throw Error('invalid limit');if(Number(n)>10)return reply(res,429,{error:'TOO_MANY_ATTEMPTS'});
        const received_at=new Date(now()*1000).toISOString();const saved=await call(['SET',TEST_KEY,JSON.stringify({projection:body,received_at}),'EX','604800']);if(saved!=='OK')throw Error('test projection not stored');return reply(res,200,{ok:true,received_at,count:body.cleaning.length});
      }
      const test= a.role===ROLES.SITE && (action==='buildings'||(action==='building'&&req.query?.id===TEST_ID)) ? testBuilding(await call(['GET',TEST_KEY])):null;
      if(action==='buildings')return reply(res,200,{account:publicAccount(a),demo:true,buildings:[...(test?[test]:[]),...visibleBuildings(a)].map(b=>({id:b.id,building_name:b.building_name,total_units:b.units.length,vacant_units:b.units.filter(u=>u.status==='공실').length,unpaid:b.rent_unpaid+b.fee_unpaid,updated_at:b.updated_at,source:b.source||'demo',cleaning_count:b.cleaning?.length||0}))});
      if(action==='building'){
        const id=req.query?.id;
        if(typeof id!=='string'||id.length>100)return reply(res,400,{error:'INVALID_INPUT'});
        const b=id===TEST_ID?test:BUILDINGS.find(b=>b.id===id);if(!b||!canAccess(a,b))return reply(res,404,{error:'NOT_FOUND'});
        const {company_id,...data}=b;return reply(res,200,{demo:true,building:data});
      }
      return reply(res,404,{error:'NOT_FOUND'});
    }catch{return reply(res,503,{error:'AUTH_STORAGE_UNAVAILABLE'});}
  };
}
export const portal=createPortal();
