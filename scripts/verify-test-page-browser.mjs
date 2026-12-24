// Local fixture only. Real Cognito credentials or production APIs are never used.
import http from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const publicDir=new URL('../public/',import.meta.url);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const account={username:'fixture',role:'owner',roleLabel:'건물주'};
let sessionValid=false,buildingRequests=0;
const fixture=http.createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 const json=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
 if(path==='/mock-cognito'){
  let data='';for await(const chunk of req)data+=chunk;const body=JSON.parse(data);
  if(req.headers['x-amz-target']?.endsWith('InitiateAuth')){
   if(body.AuthParameters.PASSWORD!=='fixture-password')return json({__type:'NotAuthorizedException'},400);
   return json({ChallengeName:'SOFTWARE_TOKEN_MFA',Session:'fixture-session',ChallengeParameters:{USERNAME:'fixture'}});
  }
  if(req.headers['x-amz-target']?.endsWith('RespondToAuthChallenge')&&body.ChallengeResponses.SOFTWARE_TOKEN_MFA_CODE==='123456')return json({AuthenticationResult:{AccessToken:'fixture.token.signature',RefreshToken:'fixture-refresh'}});
  return json({__type:'CodeMismatchException'},400);
 }
 if(path==='/api/session/persist'){
  if(req.headers.authorization!=='Bearer fixture.token.signature')return json({error:'LOGIN_REQUIRED'},401);
  sessionValid=true;res.setHeader('Set-Cookie','fixture_session=1; HttpOnly; SameSite=Lax; Path=/');return json({remembered:true});
 }
 if(path==='/api/session/restore'){
  if(!sessionValid||!req.headers.cookie?.includes('fixture_session=1'))return json({error:'SESSION_REVOKED'},401);
  return json({accessToken:'fixture.token.signature',hosted:false});
 }
 if(path==='/api/session/end'){sessionValid=false;res.setHeader('Set-Cookie','fixture_session=; Max-Age=0; Path=/');return json({ended:true});}
 if(path==='/api/session'){
  if(req.headers.authorization!=='Bearer fixture.token.signature')return json({error:'LOGIN_REQUIRED'},401);
  return json({account,sessionFeatures:{persistent:true}});
 }
 if(path==='/api/buildings'){
  if(req.headers.authorization!=='Bearer fixture.token.signature')return json({error:'LOGIN_REQUIRED'},401);
  buildingRequests++;return json({account,buildings:[{id:'fixture',building_name:'검수용 건물',source:'aws',service_mask:4,total_units:1,vacant_units:0,unpaid:0}]});}
 if(path==='/map.html'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('Map fixture');}
 try{
  const name=path==='/'?'index.html':path.slice(1);
  if(name.includes('..'))throw Error('invalid path');
  let data=await readFile(new URL(name,publicDir));
  if(path==='/app.js')data=data.toString().replace('const awsPortalConfig = null;', 'const awsPortalConfig = {clientId:"fixture-client",apiOrigin:"'+origin+'",loginOrigin:"'+origin+'"};').replace("const cognitoEndpoint='https://cognito-idp.ap-southeast-2.amazonaws.com/';","const cognitoEndpoint='/mock-cognito';");
  const type=name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':name.endsWith('.webp')?'image/webp':name.endsWith('.woff2')?'font/woff2':'text/html; charset=utf-8';
  res.writeHead(200,{'Content-Type':type,'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"});res.end(data);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+fixture.address().port;
const profile=await mkdtemp(join(tmpdir(),'jz-chrome-'));
const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let spawnErr,chromeErrors='';chrome.on('error',e=>{spawnErr=e});
chrome.stderr?.on('data',chunk=>{chromeErrors=(chromeErrors+chunk).slice(-8000);});
let socket;
try{
 let port;
 for(let i=0;i<400;i++){if(spawnErr)throw spawnErr;if(chrome.exitCode!==null)throw Error('Chrome exited '+chrome.exitCode+': '+chromeErrors);try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break;}catch{await wait(100);}}
 assert.ok(port,'Chrome debugging port unavailable: '+chromeErrors);
 const target=await (await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
 let id=0;const pending=new Map();
 socket.addEventListener('message',e=>{const result=JSON.parse(e.data);const callback=pending.get(result.id);if(callback){pending.delete(result.id);result.error?callback.reject(Error(JSON.stringify(result.error))):callback.resolve(result.result);}});
 function cdp(method,params={}){return new Promise((resolve,reject)=>{const key=++id;pending.set(key,{resolve,reject});socket.send(JSON.stringify({id:key,method,params}));});}
 async function run(expression){const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
 async function until(expression){for(let i=0;i<100;i++){try{if(await run(expression))return;}catch{}await wait(100);}throw Error('Timed out: '+expression);}
 await cdp('Page.enable');
 for(const [width,height] of [[1440,900],[390,844]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<650});
  await cdp('Page.navigate',{url:origin+'/test_page'});
  await until('location.pathname==="/test_page" && document.querySelectorAll(".jz-card").length===3');
  assert.ok(await run('document.documentElement.scrollWidth<=innerWidth'));
  await until('document.querySelectorAll("[data-jz-login]").length===2 && [...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("로그인"))');
  await until('document.querySelector(".jz-brand img").complete && document.querySelector(".jz-brand img").naturalWidth>0');
  await run('document.querySelector(".jz-card").click()');
  await until('!document.getElementById("jz-detail").hidden');
  await run('[...document.querySelectorAll("#jz-tabs button")].find(b=>b.textContent==="가격표").click()');
  assert.match(await run('document.getElementById("jz-panel").textContent'),/실제 단가표/);
  await run('document.querySelector("#jz-detail [data-jz-login]").click()');
  await until('document.getElementById("jz-login-dialog").open && !document.getElementById("login").hidden');
  assert.ok(await run('document.getElementById("jz-login-dialog").getBoundingClientRect().width<=innerWidth'));
  await run('document.getElementById("user").value="fixture";document.getElementById("password").value="wrong";document.querySelector("#login-form button").click()');
  await until('document.getElementById("error").textContent.includes("비밀번호를 확인")');
  await run('document.getElementById("password").value="fixture-password";document.querySelector("#login-form button").click()');
  await until('!document.getElementById("auth-otp").hidden');
  await run('document.getElementById("auth-otp").value="123456";document.getElementById("auth-submit").click()');
  await until('location.pathname==="/" && !document.getElementById("building-list").hidden && document.getElementById("building-grid").textContent.includes("검수용 건물")');
  assert.ok(await run('document.getElementById("jz-preview").hidden && !document.getElementById("jz-login-dialog").open'));
  const baseline=buildingRequests;
  await cdp('Page.navigate',{url:origin+'/test_page#division-1'});
  await until('location.pathname==="/test_page" && document.querySelectorAll("[data-jz-login]").length===2 && [...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("관리페이지")) && !document.getElementById("jz-detail").hidden');
  assert.equal(buildingRequests,baseline,'No hidden property requests on preview');
  assert.ok(await run('!document.getElementById("jz-login-dialog").open && document.getElementById("building-list").hidden'));
  await run('window.__beforeReload=true');
  await cdp('Page.reload');
  await until('!window.__beforeReload && location.hash==="#division-1" && document.querySelectorAll("[data-jz-login]").length===2 && [...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("관리페이지"))');
  await run('location.hash="home"');
  await until('!document.getElementById("jz-home").hidden');
  await run('document.querySelector("#jz-home [data-jz-login]").click()');
  await until('location.pathname==="/" && !document.getElementById("building-list").hidden && document.getElementById("building-grid").textContent.includes("검수용 건물")');
  await run('document.getElementById("list-logout").click()');
  await until('!document.getElementById("login").hidden');
  await cdp('Page.navigate',{url:origin+'/test_page'});
  await until('location.pathname==="/test_page" && document.querySelectorAll("[data-jz-login]").length===2 && [...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("로그인"))');
  // A marker is never authentication: simulate a stale marker and revoked server session.
  await run('localStorage.setItem("jz-session-present","1")');
  await cdp('Page.reload');
  await until('document.querySelectorAll("[data-jz-login]").length===2 && [...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("로그인")) && localStorage.getItem("jz-session-present")===null');
  console.log('PASS: '+width+'x'+height+' — homepage, brochure, login error, OTP, session restore, reload, management, logout, revoked marker');
 }
}finally{socket?.close();chrome.kill();fixture.close();await wait(200);await rm(profile,{recursive:true,force:true,maxRetries:3}).catch(()=>{});}
