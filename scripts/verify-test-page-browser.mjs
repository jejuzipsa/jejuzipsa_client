// Local fixture only. Real Cognito credentials or production APIs are never used.
import http from 'node:http';
import {readFile,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import portal from '../backend/portal.cjs';
const publicDir=new URL('../public/',import.meta.url);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let account={username:'fixture',role:'owner',roleLabel:'건물주'};
const buildings=Array.from({length:6},(_,i)=>({id:i?'fixture'+i:'fixture',building_name:i?'검수용 건물 '+i:'검수용 건물',source:'aws',service_mask:4,total_units:1,vacant_units:0,unpaid:0,location:{source:'juso',e:910010+i*30,n:1501279}}));
let sessionValid=false,buildingRequests=0,restoreRequests=0,sessionRequests=0,restoreGate=null,release;
// Run CMS requests through the real AWS route handler with an isolated memory store.
const cmsItems=new Map(),cmsImages=new Map(),constructionImages=new Map(),cmsId=k=>k.pk+'/'+k.sk;
let rejectNextPublish=false,rejectNextDraft=false;const cmsWrites=[];
const fixturePhoto='a'.repeat(32),fixtureSite='b'.repeat(32),fixtureLog='c'.repeat(32),fixtureSitePhoto='d'.repeat(32);
const fixtureReport={schemaVersion:1,revision:1,payload:{posts:[{id:'fixture-report',day:'2026-12-25',kind:'청소',status:'완료',title:'검수 보고서',body:'테스트',room:'',writer:'fixture',created:'2026-12-25T00:00:00Z',video:'',photos:[fixturePhoto]}]}};
const cmsHandler=portal.createHandler({
 get:k=>k.pk==='ACCOUNT'?k.sk==='fixture-worker'?{active:true,role:'sub_admin',parentSub:'fixture'}:{active:true,role:account.role,companyIds:account.role==='company_admin'?['fixture-company']:[]}:k.pk==='BUILDING'&&k.sk==='fixture'?buildings[0]:k.pk==='BUILDING#fixture'&&k.sk==='RECORD#facility-reports'?structuredClone(fixtureReport):structuredClone(cmsItems.get(cmsId(k))),
 async constructionPage(pk,after){return {items:[...cmsItems.values()].filter(x=>x.pk===pk&&(!after||x.sk>after)),next:null};},
 async insertOnce(item){if(cmsItems.has(cmsId(item)))return false;cmsItems.set(cmsId(item),structuredClone(item));return true;},
 async writeSchedule(entries,receipt,checks){
  if(cmsItems.has(cmsId(receipt))||entries.some(e=>(cmsItems.get(cmsId(e.item))?.revision??0)!==e.previous)||checks.some(e=>(cmsItems.get(cmsId(e.key))?.revision??0)!==e.revision))return false;
  for(const {item} of entries)cmsItems.set(cmsId(item),structuredClone(item));cmsItems.set(cmsId(receipt),structuredClone(receipt));return true;
 }
},undefined,null,null,null,async address=>({address,status:'resolved',source:'juso',e:910000,n:1500000}),undefined,{cmsUpload:async(id,bytes)=>cmsImages.set(id,bytes),cmsRead:async id=>cmsImages.get(id),constructionUpload:async(s,l,p,bytes)=>constructionImages.set(s+'/'+l+'/'+p,bytes),constructionLinks:(s,l,photos)=>photos.map(p=>({...p,url:'/test-page-cleaning.webp'})),constructionImage:async(s,l,p)=>s===fixtureSite&&l===fixtureLog&&p===fixtureSitePhoto?readFile(new URL('test-page-cleaning.webp',publicDir)):null,cmsReportImage:async(b,p,id)=>b==='fixture'&&p==='fixture-report'&&id===fixturePhoto?readFile(new URL('test-page-cleaning.webp',publicDir)):null});
const fixture=http.createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 const json=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
 if(path==='/oauth2/authorize'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end('<h1 id="hosted-fixture">Hosted Cognito login fixture</h1>');}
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
  restoreRequests++;if(restoreGate)await restoreGate;
  if(!sessionValid||!req.headers.cookie?.includes('fixture_session=1'))return json({error:'SESSION_REVOKED'},401);
  return json({accessToken:'fixture.token.signature',hosted:false});
 }
 if(path==='/api/session/end'){sessionValid=false;res.setHeader('Set-Cookie','fixture_session=; Max-Age=0; Path=/');return json({ended:true});}
 const mediaPath=path.match(/^\/api\/session\/homepage-media\/([a-f0-9]{32})$/);
 if(mediaPath||['/api/session/homepage-cms','/api/session/homepage-content','/api/session/construction'].includes(path)){
  let body='';for await(const chunk of req)body+=chunk;
  const authenticated=req.headers.authorization==='Bearer fixture.token.signature';
  if(path==='/api/session/homepage-cms'&&body&&authenticated){
   const action=JSON.parse(body).action;
   if(['save-draft','publish'].includes(action)){
    cmsWrites.push(JSON.parse(body));
    if(action==='save-draft'&&rejectNextDraft){rejectNextDraft=false;return json({error:'FIXTURE_SAVE_FAILED'},503);}
    if(action==='publish'&&rejectNextPublish){rejectNextPublish=false;return json({error:'FIXTURE_PUBLISH_FAILED'},503);}
   }
  }
  const result=await cmsHandler({routeKey:req.method+' '+(mediaPath?'/api/session/homepage-media/{id}':path),pathParameters:mediaPath?{id:mediaPath[1]}:undefined,queryStringParameters:Object.fromEntries(new URL(req.url,'http://localhost').searchParams),body,headers:{origin:'https://jejuzipsa.kr'},requestContext:authenticated?{authorizer:{jwt:{claims:{sub:'fixture',token_use:'access'}}}}:{}});
  if(body&&JSON.parse(body).action==='upload-image'){const bytes=Buffer.from(JSON.parse(body).image,'base64');console.log('CMS FIXTURE UPLOAD',result.statusCode,bytes.length,bytes.subarray(0,42).toString('hex'));}
  res.writeHead(result.statusCode,result.headers);return res.end(result.isBase64Encoded?Buffer.from(result.body,'base64'):result.body);
 }
 if(path==='/api/session'){
  sessionRequests++;
  if(req.headers.authorization!=='Bearer fixture.token.signature')return json({error:'LOGIN_REQUIRED'},401);
  const view=new URL(req.url,'http://localhost').searchParams.get('view');
  if(view==='operations')return json({asOf:'2026-12-25T00:00:00Z',assets:[]});
  if(view==='members')return json({users:account.role==='company_admin'?[{sub:'fixture-worker',username:'검수 작업자',role:'sub_admin',active:true,enabled:true}]:[],buildings:[]});
  return json({account,sessionFeatures:{persistent:true,members:account.role==='site_admin'}});
 }
 if(path==='/api/buildings'){
  if(req.headers.authorization!=='Bearer fixture.token.signature')return json({error:'LOGIN_REQUIRED'},401);
  buildingRequests++;return json({account,buildings});}
 if(path==='/api/building'){
  if(req.headers.authorization!=='Bearer fixture.token.signature')return json({error:'LOGIN_REQUIRED'},401);
  const building=buildings.find(b=>b.id===new URL(req.url,'http://localhost').searchParams.get('id'));
  if(!building)return json({error:'NOT_FOUND'},404);
  return json({building:{...building,updated_at:'2026-12-25T00:00:00Z',units:[],monthly:[0],cleaning:[{day:'2026-12-25',category:'계단',status:'예정',memo:'fixture'}],rent_received:0,fee_received:0,rent_unpaid:0,fee_unpaid:0}});
 }
 if(path.endsWith('/records/facility-media')&&account.role==='site_admin'&&req.headers.authorization==='Bearer fixture.token.signature')return json({photos:[{id:fixturePhoto,thumb:'/test-page-cleaning.webp',full:'/test-page-cleaning.webp'}]});
 if(path.endsWith('/records/facility-reports')&&account.role==='site_admin'&&req.headers.authorization==='Bearer fixture.token.signature')return json(fixtureReport);
 if(path.endsWith('/records/facility-reports'))return json({schemaVersion:1,revision:1,payload:{posts:[{id:'fixture-report',day:'2026-12-25',kind:'청소',status:'완료',title:'검수 보고서',body:'테스트',room:'',writer:'fixture',created:'2026-12-25T00:00:00Z',video:''}]}});
 if(path==='/roadview.html'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('Roadview fixture');}
 if(path==='/map.html'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<button id="navigate">길찾기</button><div id="menu" hidden></div><script src="/fixture-map.js"></script>');}
 if(path==='/fixture-map.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(`const menu=document.getElementById('menu');document.getElementById('navigate').onclick=()=>{menu.hidden=false;parent.postMessage({type:'JZ_MAP_MENU_OPEN',menu:{kind:'navigation',id:null}},location.origin)};addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&e.data.type==='JZ_MAP_MENU_RESTORE'){menu.hidden=!e.data.menu;document.body.dataset.restored='1';}});parent.postMessage({type:'JZ_MAP_STATUS',state:'ready'},location.origin);`);}
 try{
  const name=path==='/'?'index.html':path.slice(1);
  if(name.includes('..'))throw Error('invalid path');
  let data=await readFile(new URL(name,publicDir));
  if(path==='/app.js')data=data.toString().replace('const awsPortalConfig = null;', 'const awsPortalConfig = {clientId:"fixture-client",apiOrigin:"'+origin+'",loginOrigin:"'+origin+'"};').replace("const cognitoEndpoint='https://cognito-idp.ap-southeast-2.amazonaws.com/';","const cognitoEndpoint='/mock-cognito';");
  const type=name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':name.endsWith('.webp')?'image/webp':name.endsWith('.woff2')?'font/woff2':'text/html; charset=utf-8';
  res.writeHead(200,{'Content-Type':type,'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'"});res.end(data);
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
 async function run(expression){const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
 async function until(expression){for(let i=0;i<100;i++){try{if(await run(expression))return;}catch{}await wait(100);}throw Error('Timed out: '+expression);}
 async function back(){await run('history.back()');}
 async function forward(){await run('history.forward()');}
 const visible=id=>'!document.getElementById('+JSON.stringify(id)+').hidden';
 await cdp('Page.enable');
 for(const [width,height] of [[1440,900],[390,844]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<650});
  const guestCounts=[restoreRequests,sessionRequests];
  await cdp('Page.navigate',{url:origin+'/'});
  await until('location.pathname==="/" && location.search==="" && document.getElementById("jz-preview").dataset.jzReady==="1" && document.querySelectorAll(".jz-card").length===3 && !document.getElementById("jz-preview").hidden');
  assert.ok(await run('document.documentElement.scrollWidth<=innerWidth'));
  assert.ok(await run('(()=>{const a=document.getElementById("jz-site-admin-link"),r=a.getBoundingClientRect(),f=a.parentElement.getBoundingClientRect();return a.getAttribute("href")==="/?site-admin=1&hosted=1"&&r.width>0&&r.height>0&&r.left>=f.left&&r.right<=innerWidth&&r.right>=innerWidth*.8&&getComputedStyle(a).visibility==="visible"})()'),'Public footer admin link is visible and right aligned');
  assert.deepEqual(await run('[...document.querySelectorAll(".jz-card b")].map(el=>el.textContent)'),['위탁관리','청소관리','시설물관리']);
  assert.ok(await run('!document.getElementById("jz-home").innerText.includes("내 물건 관리")'),'Internal property management not available without an implemented entitlement');
  await until('document.querySelectorAll("[data-jz-login]").length===2 && [...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("로그인"))');
  assert.deepEqual([restoreRequests,sessionRequests],guestCounts,'Guest startup needs no authentication API');
  await until('document.querySelector(".jz-brand img").complete && document.querySelector(".jz-brand img").naturalWidth>0');
  const homeStyle=await run('({background:getComputedStyle(document.getElementById("jz-home")).backgroundImage,homeOpacity:getComputedStyle(document.getElementById("jz-home")).opacity,brandOpacity:getComputedStyle(document.querySelector(".jz-brand")).opacity,cardOpacity:[...document.querySelectorAll(".jz-card")].map(c=>getComputedStyle(c).opacity),cardImages:[...document.querySelectorAll(".jz-card")].map(c=>getComputedStyle(c,c.classList.contains("jz-bg-2")?"::before":null).backgroundImage)})');
  // CSSOM omits the default 180deg (to bottom) angle when serializing.
  if(width<650)assert.match(homeStyle.background,/^linear-gradient\((?:180deg, )?rgba\(41, 49, 61, 0\.5\), rgba\(41, 49, 61, 0\.35\) 42%/);
  else assert.match(homeStyle.background,/^linear-gradient\(90deg, rgba\(41, 49, 61, 0\.5\), rgba\(41, 49, 61, 0\.34\) 45%/);
  assert.equal((homeStyle.background.match(/rgba\(255, 255, 255, 0\.2\)/g)||[]).length,2,'Exact 20% white photo layer');
  assert.ok(await run('document.getElementById("jz-home-photo").src.endsWith("/test-page-hero.webp")'));
  assert.equal(homeStyle.homeOpacity,'1');assert.equal(homeStyle.brandOpacity,'1');
  assert.deepEqual(homeStyle.cardOpacity,['1','1','1']);
  for(const name of ['management','property','cleaning'])assert.ok(homeStyle.cardImages.some(s=>s.includes('test-page-'+name+'.webp')));
  assert.ok(await run('(async()=>{const img=document.getElementById("jz-home-photo");await img.decode();window.__jzHomePhoto=img;return img.naturalWidth>0&&img.naturalHeight>0})()'),'Original persistent hero image decodes');
  assert.ok(await run('performance.getEntriesByName(document.getElementById("jz-home-photo").src).length>0'));
  assert.ok(await run('document.querySelector(".jz-brand img").src.endsWith("/test-page-ci.svg")'));
  assert.ok(await run('(async()=>{await document.fonts.load(\'400 20px "Jeju Hallasan"\',"JEJUZIPSA 제주집사");await document.fonts.ready;return [...document.fonts].some(f=>f.family.includes("Jeju Hallasan")&&f.status==="loaded")})()'));
  await cdp('DOM.enable');await cdp('CSS.enable');
  const nodeRoot=(await cdp('DOM.getDocument')).root.nodeId;
  for(const selector of ['.jz-header-wordmark','.jz-brand h1']){
   const nodeId=(await cdp('DOM.querySelector',{nodeId:nodeRoot,selector})).nodeId;
   const fonts=(await cdp('CSS.getPlatformFontsForNode',{nodeId})).fonts.filter(f=>f.glyphCount>0);
   assert.ok(fonts.length>0&&fonts.every(f=>f.isCustomFont&&/Jeju\s*Hallasan|제주한라산/i.test(f.familyName+' '+f.postScriptName)),selector+' uses actual Hallasan glyphs: '+JSON.stringify(fonts));
  }
  assert.ok(await run('(()=>{const brand=document.querySelector(".jz-brand"),mark=brand.querySelector(".jz-brand-mark").getBoundingClientRect(),copy=brand.querySelector(".jz-brand-copy").getBoundingClientRect();return mark.right<=copy.left&&Math.abs(mark.height-copy.height)<2&&getComputedStyle(brand.querySelector(".jz-eyebrow")).fontFamily==="Arial"&&getComputedStyle(brand.querySelector("h1")).fontWeight==="400"&&document.querySelector(".jz-header-wordmark").textContent==="JEJUZIPSA"&&document.documentElement.scrollWidth<=innerWidth})()'));
  console.log('FULL CI + HALLASAN GLYPHS PASS '+width+'x'+height);
  assert.ok(homeStyle.cardImages[2].includes('test-page-property.webp?v=2'),'Facility card uses updated photo');
  assert.ok(await run('(async()=>{const img=new Image();img.src="/test-page-property.webp?v=2";await img.decode();return img.naturalWidth===1000&&img.naturalHeight===563})()'),'Facility photo decodes at intended dimensions');
  assert.ok(homeStyle.cardImages[1].includes('test-page-cleaning.webp?v=3'),'Cleaning card uses updated photo');
  assert.ok(await run('(async()=>{const img=new Image();img.src="/test-page-cleaning.webp?v=3";await img.decode();return img.naturalWidth===1672&&img.naturalHeight===941})()'),'Cleaning photo decodes at intended dimensions');
  assert.ok(homeStyle.cardImages[0].includes('test-page-management.webp?v=2'),'Management card uses updated photo');
  assert.ok(await run('(async()=>{const img=new Image();img.src="/test-page-management.webp?v=2";await img.decode();return img.naturalWidth===1000&&img.naturalHeight===563})()'),'Management photo decodes at intended dimensions');
  const cropY=await run('[...document.querySelectorAll(".jz-card")].map(c=>getComputedStyle(c).backgroundPositionY.split(",").map(p=>p.trim()))');
  // CSSOM may serialize identical positions for all background layers as a single value.
  assert.ok(cropY.length===3&&cropY.every((layers,i)=>layers.length>0&&layers.every(p=>width<=650&&i===1?['100%','bottom'].includes(p):['50%','center'].includes(p))),'Only mobile cleaning card is bottom-aligned: '+JSON.stringify(cropY));
  const mirror=await run('(()=>{const c=document.querySelector(".jz-card.jz-bg-2"),photo=getComputedStyle(c,"::before");return {photo:photo.transform,position:photo.backgroundPositionY,card:getComputedStyle(c).transform,text:getComputedStyle(c.querySelector("b")).transform,arrow:getComputedStyle(c.querySelector("span")).transform,other:[...document.querySelectorAll(".jz-card:not(.jz-bg-2)")].map(x=>getComputedStyle(x,"::before").transform)}})()');
  assert.equal(mirror.photo,'matrix(-1, 0, 0, 1, 0, 0)');
  assert.ok(mirror.position.split(",").every(p=>(width<=650?["100%","bottom"]:["50%","center"]).includes(p.trim())));
  assert.equal(mirror.card,'none');assert.equal(mirror.text,'none');assert.equal(mirror.arrow,'none');assert.deepEqual(mirror.other,['none','none']);
  console.log('CLEANING MIRROR PASS '+width+'x'+height);
  console.log('CLEANING CROP PASS '+width+'x'+height+': '+JSON.stringify(cropY));
  console.log('MANAGEMENT PHOTO PASS '+width+'x'+height+': user-selected management image loaded');
  console.log('CLEANING PHOTO PASS '+width+'x'+height+': user-selected cleaning image loaded');
  console.log('FACILITY PHOTO PASS '+width+'x'+height+': tile replacement image loaded');
  console.log('OVERLAY PASS '+width+'x'+height+': white 20%, original photo, opaque brand/cards, responsive gradient');
  const firstPaint=await run('(()=>{const wanted=/test-page-(?:hero|management|cleaning|property)\\.webp|Jeju(?:Hallasan|Gothic)-Regular\\.woff2/;return {paint:performance.getEntriesByType("paint").map(e=>[e.name,Math.round(e.startTime)]),assets:performance.getEntriesByType("resource").filter(e=>wanted.test(e.name)).map(e=>({file:new URL(e.name).pathname,via:e.initiatorType,start:Math.round(e.startTime),end:Math.round(e.responseEnd),bytes:e.transferSize}))}})()');
  for(const suffix of ['JejuHallasan-Regular.woff2','JejuGothic-Regular.woff2','test-page-hero.webp','test-page-management.webp','test-page-cleaning.webp','test-page-property.webp']){
   assert.ok(firstPaint.assets.some(a=>a.file.endsWith('/'+suffix)&&a.via==='link'),'Early preload request: '+suffix+' '+JSON.stringify(firstPaint.assets));
  }
  console.log('FIRST PAINT ASSETS '+width+'x'+height+' '+JSON.stringify(firstPaint));

  // Customer catalog: category history, photos excluded, prices provisional and responsive disclosure.
  await run('document.querySelector(".jz-card.jz-bg-2").click()');
  await until('!document.getElementById("jz-cleaning-intro").hidden && document.querySelectorAll(".jz-intro-price-link").length===4');
  assert.ok(await run('document.getElementById("jz-catalog").hidden && document.getElementById("jz-detail").classList.contains("jz-immersive-mode") && !document.querySelector("#jz-cleaning-story a,#jz-cleaning-story button") && !document.getElementById("jz-cleaning-intro").textContent.includes("실제 청소 사례")'));
  assert.equal(await run('getComputedStyle(document.getElementById("jz-intro-groups")).gridTemplateColumns.split(" ").length'),1);
  assert.equal(await run('document.querySelector(".jz-cleaning-lead").textContent'),'건물과 주택의 깨끗함을 위한 모든 관리.');
  assert.equal(await run('document.querySelector(".jz-cleaning-description").textContent'),'공간의 특성을 파악하여 오염을 제거하는 맞춤 청소 서비스를 제공합니다.');
  assert.ok(await run('(()=>{const a=document.querySelector(".jz-cleaning-lead"),b=document.querySelector(".jz-cleaning-description"),r=b.getBoundingClientRect();return parseFloat(getComputedStyle(a).fontSize)>parseFloat(getComputedStyle(b).fontSize)&&getComputedStyle(a).fontWeight==="700"&&getComputedStyle(b).fontWeight==="400"&&r.right<=innerWidth&&r.left>=0&&r.bottom<=innerHeight})()'),'Copy hierarchy and viewport fit');
  console.log('CLEANING INTRO COPY PASS '+width+'x'+height);

  assert.deepEqual(await run('[...document.querySelectorAll(".jz-intro-price-link b")].map(a=>a.textContent)'),["건물 정기청소","건물 특별청소","건물 외부청소","주택 청소"]);
  assert.ok(await run('(async()=>{const photo=document.querySelector(".jz-cleaning-photo");await photo.decode();return photo.naturalWidth===1672&&photo.naturalHeight===941&&getComputedStyle(photo).objectFit==="cover"})()'));
  assert.ok(await run('(()=>{const first=document.querySelector(".jz-cleaning-first").getBoundingClientRect(),links=[...document.querySelectorAll(".jz-intro-price-link")];return first.height>=innerHeight-1&&links.every(a=>a.getBoundingClientRect().bottom<=innerHeight+1&&a.getBoundingClientRect().top>=0)})()'),'Four price links fit initial viewport');
  assert.ok(await run('document.getElementById("jz-cleaning-story").hidden && document.getElementById("jz-cleaning-story").children.length===0 && !document.querySelector(".jz-landing-slide") && !document.getElementById("jz-cleaning-intro").textContent.includes("깨끗한 공간의 일상")'));
  console.log('CLEANING LANDING PLACEHOLDER REMOVED PASS '+width+'x'+height);
  assert.ok(await run('document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll(".jz-intro-icon use")].every(el=>el.getBBox().width>0)'));
  assert.equal(await run('document.querySelectorAll("#jz-service-nav a").length'),3);
  assert.ok(await run('document.querySelector(".jz-detail-brand img").src.endsWith("/dolhareubang-head.svg")'));
  for(const [i,count] of [[1,11],[2,12],[3,14]]){
   await run('document.querySelectorAll(".jz-intro-price-link")['+i+'].click()');
   await until('!document.getElementById("jz-catalog").hidden && document.querySelectorAll(".jz-price-card").length==='+count);
   await back();await until('!document.getElementById("jz-cleaning-intro").hidden');
  }
  await run('document.querySelector(".jz-intro-price-link").click()');
  await until('!document.getElementById("jz-catalog").hidden && document.querySelectorAll(".jz-price-card").length===9');
  await until('document.querySelectorAll(".jz-price-card-photo").length===8');
  assert.deepEqual(await run('[...document.querySelectorAll(".jz-price-card-photo")].map(img=>img.getAttribute("src"))'),Array.from({length:8},(_,i)=>'/assets/cleaning/common-regular-'+String(i+1).padStart(2,'0')+'.webp?v=1'));
  assert.equal(await run('document.querySelectorAll(".jz-price-card")[8].querySelector(".jz-price-card-photo")===null'),true);
  assert.equal(await run('getComputedStyle(document.querySelector(".jz-category-button[aria-current=true]")).backgroundColor'),'rgb(223, 232, 241)');
  await back();await until('!document.getElementById("jz-cleaning-intro").hidden');
  await forward();await until('!document.getElementById("jz-catalog").hidden');

  assert.ok(await run('!document.getElementById("jz-banner") && !document.getElementById("jz-legacy-content") && document.getElementById("jz-management-intro").hidden && document.getElementById("jz-facility-intro").hidden'));
  assert.deepEqual(await run('[...document.querySelectorAll(".jz-category-button")].map(a=>a.textContent)'),['건물 정기청소','건물 특별청소','건물 외부청소','주택 청소']);
  assert.equal(await run('getComputedStyle(document.getElementById("jz-price-grid")).gridTemplateColumns.split(" ").length'),width<740?1:3);
  assert.equal(await run('getComputedStyle(document.getElementById("jz-categories")).gridTemplateColumns.split(" ").length'),width<740?2:4);
  assert.ok(await run('document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll(".jz-price strong")].every(el=>el.textContent==="협의") && document.querySelectorAll("#jz-catalog img").length===8'));
  assert.ok(await run('[...document.querySelectorAll(".jz-category-icon use,.jz-item-icon use")].every(el=>el.getBBox().width>0)'));
  assert.equal(await run('getComputedStyle(document.querySelector(".jz-price-description")).display==="none"'),width<740);
  await run('document.querySelector(".jz-price-more").click()');
  assert.ok(await run('!document.querySelector(".jz-price-extra").hidden && getComputedStyle(document.querySelector(".jz-price-description")).display!=="none"'));
  await run('document.querySelector(".jz-price-question").click()');
  assert.ok(await run('document.querySelector(".jz-price-extra").hidden'));
  if(process.env.JZ_CAPTURE_CATALOG_DIR){
   const shot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   await writeFile(join(process.env.JZ_CAPTURE_CATALOG_DIR,'cleaning-'+width+'.png'),Buffer.from(shot.data,'base64'));
  }
  if(width<740){
   await run('document.getElementById("jz-menu-toggle").click()');
   assert.ok(await run('getComputedStyle(document.getElementById("jz-service-nav")).display==="flex"'));
   await run('document.getElementById("jz-menu-toggle").click()');
   assert.ok(await run('getComputedStyle(document.getElementById("jz-service-nav")).display==="none"'));
  }else assert.ok(await run('getComputedStyle(document.getElementById("jz-service-nav")).display==="flex"'));
  for(const [category,count] of [[1,11],[2,12],[3,14]]){
   await run('document.querySelectorAll(".jz-category-button")['+category+'].click()');
   await until('document.querySelectorAll(".jz-price-card").length==='+count);
   assert.ok(await run('[...document.querySelectorAll(".jz-price strong")].every(el=>el.textContent==="협의") && document.documentElement.scrollWidth<=innerWidth'));
   assert.ok(await run('!document.getElementById("jz-catalog").textContent.includes("에어컨") && !document.getElementById("jz-catalog").textContent.includes("독극물")'));
  }
  await back();await until('document.querySelectorAll(".jz-price-card").length===12');
  await forward();await until('document.querySelectorAll(".jz-price-card").length===14');
  // Direct catalog login dialog stays on the selected category when closed.
  await run('document.querySelector("#jz-detail [data-jz-login]").click()');
  await until('document.getElementById("jz-login-dialog").open && !document.getElementById("login").hidden');
  await run('document.getElementById("jz-login-close").click()');
  await until('!document.getElementById("jz-login-dialog").open && location.hash==="#division-2-category-room" && !history.state?.jzLogin');
  if(width<740)await run('document.getElementById("jz-menu-toggle").click()');
  await run('document.querySelectorAll("#jz-service-nav a")[1].click()');
  await until('!document.getElementById("jz-cleaning-intro").hidden');
  const heroBeforeReturn=await run('performance.getEntriesByName(window.__jzHomePhoto.src).length');
  await run('document.querySelector(".jz-detail-brand").click()');
  await until('!document.getElementById("jz-home").hidden');
  assert.ok(await run('document.getElementById("jz-home-photo")===window.__jzHomePhoto && window.__jzHomePhoto.complete && window.__jzHomePhoto.naturalWidth>0'));
  assert.equal(await run('performance.getEntriesByName(window.__jzHomePhoto.src).length'),heroBeforeReturn,'No hero refetch on home return');
  console.log('INTRO + HERO REUSE PASS '+width+'x'+height);
  assert.deepEqual([restoreRequests,sessionRequests],guestCounts,'Catalog navigation does not call auth APIs for guests');
  console.log('CLEANING CATALOG PASS '+width+'x'+height+': 46 items, category icons, prices, disclosure, navigation, login dialog, history');
  await run('document.querySelector(".jz-card.jz-bg-0").click()');
  await until('!document.getElementById("jz-management-intro").hidden');
  const verifyStaticLanding=async(id,title)=>{
   assert.equal(await run('document.querySelector("#jz-'+id+'-intro h2").textContent'),title);
   assert.ok(await run('(async()=>{const section=document.getElementById("jz-'+id+'-intro"),photo=section.querySelector("img"),r=section.getBoundingClientRect(),copy=section.querySelector(".jz-cleaning-title").getBoundingClientRect();await photo.decode();return !section.hidden&&document.getElementById("jz-detail").classList.contains("jz-immersive-mode")&&document.getElementById("jz-cleaning-intro").hidden&&document.getElementById("jz-catalog").hidden&&photo.naturalWidth>0&&getComputedStyle(photo).objectFit==="cover"&&!section.querySelector("button,a,nav")&&r.height>=innerHeight-1&&copy.left>=0&&copy.right<=innerWidth+1&&copy.bottom<=innerHeight+1&&document.documentElement.scrollWidth<=innerWidth})()'));
  };
  await verifyStaticLanding('management','위탁관리');
  if(width<740)await run('document.getElementById("jz-menu-toggle").click()');
  await run('document.querySelectorAll("#jz-service-nav a")[2].click()');
  await until('!document.getElementById("jz-facility-intro").hidden && document.getElementById("jz-management-intro").hidden');
  await verifyStaticLanding('facility','시설물관리');
  await back();await until('!document.getElementById("jz-management-intro").hidden && document.getElementById("jz-facility-intro").hidden');
  await forward();await until('!document.getElementById("jz-facility-intro").hidden');
  await run('location.hash="division-1-tab-1"');
  await until('location.hash==="#division-1-tab-1" && !document.getElementById("jz-facility-intro").hidden');
  await verifyStaticLanding('facility','시설물관리');
  console.log('STATIC SERVICE LANDINGS PASS '+width+'x'+height+': shared hero, photos, copy, no content controls, header navigation, back/forward, legacy hash');
  await run('document.querySelector("#jz-detail [data-jz-login]").click()');
  await until('document.getElementById("jz-login-dialog").open && !document.getElementById("login").hidden');
  assert.ok(await run('document.getElementById("jz-login-dialog").getBoundingClientRect().width<=innerWidth'));
  await run('document.getElementById("user").value="fixture";document.getElementById("password").value="wrong";document.querySelector("#login-form button").click()');
  await until('document.getElementById("error").textContent.includes("비밀번호를 확인")');
  await run('document.getElementById("password").value="fixture-password";document.querySelector("#login-form button").click()');
  await until('!document.getElementById("auth-otp").hidden');
  await run('document.getElementById("auth-otp").value="123456";document.getElementById("auth-submit").click()');
  await until('location.pathname==="/" && location.search==="?manage=1" && !document.getElementById("building-list").hidden && document.getElementById("building-grid").textContent.includes("검수용 건물")');
  assert.ok(await run('document.getElementById("jz-preview").hidden && !document.getElementById("jz-login-dialog").open'));
  // Exercise native same-document traversals in both viewport configurations.
  await back();await until('location.pathname==="/" && location.search==="" && !document.getElementById("jz-detail").hidden && !document.getElementById("jz-login-dialog").open');
  await forward();await until('location.pathname==="/" && location.search==="?manage=1" && '+visible('building-list'));
  await run('[...document.querySelectorAll(".building-page-button")].find(b=>b.textContent==="2").click()');
  await until('document.querySelector("[aria-current=page]").textContent==="2"');
  await run('document.querySelector(".building-card").click()');
  await until(visible('dashboard')+' && '+visible('overview'));
  await until('document.querySelector("#detail-location-map iframe") && document.querySelector("#detail-location-roadview iframe")');
  const mapMenu='document.querySelector("#detail-location-map iframe").contentDocument.getElementById("menu")';
  // The fixture posts ready on load, after which the parent queues its initial menu restore.
  // Wait until the iframe has received that restore before simulating a user opening it.
  await until('document.querySelector("#detail-location-map iframe")?.classList.contains("is-ready") && document.querySelector("#detail-location-map iframe").contentDocument.body.dataset.restored==="1" && '+mapMenu);
  await run('document.querySelector("#detail-location-map iframe").contentDocument.getElementById("navigate").click()');
  await until('history.state?.mapMenu?.kind==="navigation" && !'+mapMenu+'.hidden');
  await back();await until(mapMenu+'.hidden');
  await forward();await until('!'+mapMenu+'.hidden');
  await back();await until(mapMenu+'.hidden');
  await run('document.querySelector("[data-tab=cleaning]").click()');
  await until('document.querySelector(".facility-post")');
  await run('document.querySelector(".facility-post").click()');
  await until('document.querySelector("#facility-board article")');
  await back();await until('!document.querySelector("#facility-board article") && '+visible('cleaning'));
  await forward();await until('document.querySelector("#facility-board article")');
  await back();await until('!document.querySelector("#facility-board article")');
  await run('document.querySelector(".clean-item").click()');
  await until('document.getElementById("clean-dialog").open');
  await back();await until('!document.getElementById("clean-dialog").open');
  await forward();await until('document.getElementById("clean-dialog").open');
  await back();await until('!document.getElementById("clean-dialog").open');
  await back();await until(visible('overview'));
  await back();await until(visible('building-list')+' && document.querySelector("[aria-current=page]").textContent==="2"');
  await forward();await until(visible('dashboard')+' && '+visible('overview'));
  await run('document.getElementById("profile-open").click()');
  await until(visible('profile'));
  await back();await until(visible('dashboard'));
  await forward();await until(visible('profile'));
  await back();await until(visible('dashboard'));
  await back();await until(visible('building-list'));
  console.log('NAV PASS '+width+'x'+height+': brochure/portal, list pagination, detail, facility, report, task dialog, profile back and forward');
  const baseline=buildingRequests;
  const beforeRestore=restoreRequests,beforeSession=sessionRequests;
  restoreGate=new Promise(r=>release=r);
  await cdp('Page.navigate',{url:origin+'/test_page#division-1'});
  await until('!document.getElementById("jz-facility-intro").hidden && document.getElementById("jz-detail").classList.contains("jz-immersive-mode")');
  assert.ok(await run('!document.querySelector("#jz-facility-intro button,#jz-facility-intro a")'));
  await until('location.pathname==="/test_page" && document.querySelectorAll(".jz-card").length===3 && !document.getElementById("jz-detail").hidden');
  await until('document.querySelectorAll("[data-jz-login]").length===2 && [...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("로그인"))');
  const buttonMs=await run('Math.round(performance.now())');
  await wait(1000);
  assert.ok(await run('[...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("로그인"))'));
  assert.equal(sessionRequests,beforeSession,'Session API cannot run before restore is verified');
  release();restoreGate=null;
  await until('[...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("관리페이지"))');
  const readyMs=await run('Math.round(performance.now())');
  assert.equal(restoreRequests,beforeRestore+1);assert.equal(sessionRequests,beforeSession+1);
  await run('window.dispatchEvent(new Event("focus"))');
  await wait(150);
  assert.equal(sessionRequests,beforeSession+1,'No duplicate session lookup on immediate focus');
  assert.equal(buildingRequests,baseline,'No hidden property requests on preview');
  console.log('PERF '+width+'x'+height+': clickable login observed '+buttonMs+'ms; verified label '+readyMs+'ms (includes synthetic 1s restore hold); restore=1, session=1');
  assert.ok(await run('!document.getElementById("jz-login-dialog").open && document.getElementById("building-list").hidden'));
  await run('window.__beforeReload=true');
  await cdp('Page.reload');
  await until('!window.__beforeReload && location.hash==="#division-1" && document.querySelectorAll("[data-jz-login]").length===2 && [...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("관리페이지"))');
  await run('location.hash="home"');
  await until('!document.getElementById("jz-home").hidden');
  const countsAfterReload=[restoreRequests,sessionRequests];
  await run('document.querySelector("#jz-home [data-jz-login]").click()');
  await until('location.pathname==="/" && location.search==="?manage=1" && !document.getElementById("building-list").hidden && document.getElementById("building-grid").textContent.includes("검수용 건물")');
  assert.deepEqual([restoreRequests,sessionRequests],countsAfterReload,'Management entry does not restore or check the session again');
  // A click during the slow restore opens the dialog immediately and cannot enter until verified.
  const earlyBefore=[restoreRequests,sessionRequests];
  restoreGate=new Promise(r=>release=r);
  await cdp('Page.navigate',{url:origin+'/test_page'});
  await until('location.pathname==="/test_page" && document.getElementById("jz-preview").dataset.jzReady==="1" && document.querySelectorAll(".jz-card").length===3');
  await run('document.querySelector("#jz-home [data-jz-login]").click()');
  await until('document.getElementById("jz-login-dialog").open && document.getElementById("login").hidden');
  assert.ok(await run('document.getElementById("building-list").hidden'));
  release();restoreGate=null;
  await until('location.pathname==="/" && location.search==="?manage=1" && !document.getElementById("building-list").hidden && document.getElementById("building-grid").textContent.includes("검수용 건물")');
  assert.deepEqual([restoreRequests,sessionRequests],earlyBefore.map(n=>n+1),'Early click shares the one restore and session lookup');
  await run('document.getElementById("list-logout").click()');
  await until('!document.getElementById("login").hidden');
  await back();await until('location.pathname==="/test_page"');
  await forward();await until('location.pathname==="/" && location.search==="?manage=1" && '+visible('login'));
  assert.ok(await run('document.getElementById("building-list").hidden && document.getElementById("dashboard").hidden'));
  await cdp('Page.navigate',{url:origin+'/test_page'});
  await until('location.pathname==="/test_page" && document.querySelectorAll("[data-jz-login]").length===2 && [...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("로그인"))');
  // A marker is never authentication: simulate a stale marker and revoked server session.
  await run('localStorage.setItem("jz-session-present","1")');
  await cdp('Page.reload');
  await until('document.querySelectorAll("[data-jz-login]").length===2 && [...document.querySelectorAll("[data-jz-login]")].every(b=>!b.disabled&&b.textContent.includes("로그인")) && localStorage.getItem("jz-session-present")===null');
  account={username:'fixture',role:'site_admin',roleLabel:'사이트 관리자'};
  await cdp('Page.navigate',{url:origin+'/?manage=1'});
  await until(visible('login')+' && document.getElementById("jz-preview").hidden');
  assert.ok(await run('document.getElementById("building-list").hidden&&document.getElementById("operations").hidden'));
  await cdp('Page.navigate',{url:origin+'/'});
  await until('document.getElementById("jz-preview").dataset.jzReady==="1" && !document.getElementById("jz-home").hidden');
  await run('document.getElementById("jz-site-admin-link").click()');
  await until('location.pathname==="/oauth2/authorize" && document.getElementById("hosted-fixture")');
  assert.ok(await run('(()=>{const u=new URLSearchParams(location.search),p=JSON.parse(sessionStorage.getItem("jz-pkce"));return u.get("response_type")==="code"&&u.get("client_id")==="fixture-client"&&u.get("redirect_uri")===location.origin+"/"&&u.get("code_challenge_method")==="S256"&&u.get("code_challenge").length>40&&u.get("state")===p.state&&p.adminOnly===true})()'));
  console.log('PUBLIC ADMIN HOSTED LINK PASS '+width+'x'+height);
  // Leave the hosted fixture without real credentials; the desktop direct entry remains usable.
  await cdp('Page.navigate',{url:origin+'/?site-admin=1'});
  await until(visible('login')+' && document.getElementById("jz-preview").hidden');
  assert.ok(await run('document.getElementById("login-title").textContent==="사이트 관리자 로그인"'));
  await run('document.getElementById("user").value="fixture";document.getElementById("password").value="fixture-password";document.querySelector("#login-form button").click()');
  await until('!document.getElementById("auth-otp").hidden');
  await run('document.getElementById("auth-otp").value="123456";document.getElementById("auth-submit").click()');
  await until(visible('operations'));
  await cdp('Page.navigate',{url:origin+'/?manage=1'});
  await until(visible('operations')+' && document.getElementById("jz-preview").hidden');
  await run('window.__beforePortalReload=true');
  await cdp('Page.reload');
  await until('!window.__beforePortalReload && '+visible('operations')+' && document.getElementById("jz-preview").hidden');
  console.log('ROOT PROMOTION + DIRECT MANAGEMENT PASS '+width+'x'+height);
  cmsItems.set('CONSTRUCTION/'+fixtureSite,{pk:'CONSTRUCTION',sk:fixtureSite,id:fixtureSite,name:'검수 공사 현장',companyId:'fixture-company',manager:'fixture-manager',workers:[],status:'완료',address:{road:'검수 주소',jibun:'',building_id:''},location:{status:'resolved',source:'juso',e:910000,n:1500000},revision:1,updated_at:'2026-12-25T00:00:00Z'});
  cmsItems.set('CONSTRUCTION#'+fixtureSite+'/'+fixtureLog,{pk:'CONSTRUCTION#'+fixtureSite,sk:fixtureLog,id:fixtureLog,day:'2026-12-25',title:'검수 일지',body:'비공개 현장 메모',writer:'fixture-manager',actor:'fixture-manager',photos:[{id:fixtureSitePhoto,stage:'작업 전',caption:'검수'}],revision:1,updated_at:'2026-12-25T00:00:00Z'});
  await run('[...document.querySelectorAll("#operations button")].find(b=>b.textContent==="공사 현장 관리").click()');
  await until(visible('construction-view')+'&&document.querySelector("#construction-view .facility-post")?.textContent.includes("검수 공사 현장")');
  await run('document.querySelector("#construction-view .facility-post").click()');
  await until('document.querySelector("#construction-view").textContent.includes("비공개 현장 메모")');
  assert.equal(await run('[...document.querySelectorAll("#construction-view button")].some(x=>x.textContent==="작업일지 작성")'),false);
  await run('[...document.querySelectorAll("#construction-view button")].find(b=>b.textContent==="사진 1장 보기").click()');
  await until('document.querySelector("#construction-view .construction-photos img")?.naturalWidth>0');
  await back();await until('document.querySelector("#construction-view .facility-post")?.textContent.includes("검수 공사 현장")');
  await forward();await until('document.querySelector("#construction-view").textContent.includes("비공개 현장 메모")');
  await back();await until('document.querySelector("#construction-view .facility-post")?.textContent.includes("검수 공사 현장")');
  await back();await until(visible('operations')+'&&document.getElementById("construction-view").hidden');
  console.log('CONSTRUCTION VIEW PASS '+width+'x'+height+': private site, map, log, photos, history');
  const cmsDialog='#cms-workspace';
  const cmsOpen='[...document.querySelectorAll("#operations button")].find(b=>b.textContent==="홈페이지 관리").click()';
  const cmsButton=label=>'[...document.querySelectorAll('+JSON.stringify(cmsDialog)+'+" button")].find(b=>b.textContent==='+JSON.stringify(label)+')';
  await run(cmsOpen);
  await until(cmsButton('초안 저장')+'?.disabled===false');
  assert.equal(await run('document.querySelector("#operations").classList.contains("cms-active")'),true);
  assert.equal(await run('document.querySelector("#cms-workspace").tagName'),"SECTION");
  const previewDoc='document.getElementById("cms-live-preview").contentDocument';
  await run('document.querySelectorAll(".cms-mobile-tabs button")[1].click()');
  await until(previewDoc+'?.querySelector("#jz-home h1")?.textContent==="제주집사"');
  assert.equal(await run(previewDoc+'?.querySelectorAll("script").length'),0);
  await until('(()=>{const doc='+previewDoc+';return doc?.defaultView.getComputedStyle(doc.querySelector("#jz-home-photo")).objectFit==="cover";})()');
  assert.equal(await run('document.getElementById("cms-live-preview").getAttribute("sandbox")'),"allow-same-origin");
  await run('(()=>{const d=document.querySelector("#cms-workspace .cms-preview-top select");d.value="mobile";d.dispatchEvent(new Event("change"));document.querySelectorAll(".cms-mobile-tabs button")[1].click();})()');
  await until('document.getElementById("cms-live-preview").contentWindow.innerWidth===390');
  await run('(()=>{const d=document.querySelector("#cms-workspace .cms-preview-top select");d.value="pc";d.dispatchEvent(new Event("change"));})()');
  await until('document.getElementById("cms-live-preview").contentWindow.innerWidth===1440');
  await run('document.querySelectorAll(".cms-mobile-tabs button")[0].click()');
  await back();await until('!document.getElementById("operations").classList.contains("cms-active")');
  await forward();await until('document.getElementById("operations").classList.contains("cms-active")');
  await until(cmsButton('게시')+'?.disabled===false');
  const writesBefore=cmsWrites.length;
  await run('window.confirm=()=>false;'+cmsButton('게시')+'.click()');
  assert.equal(cmsWrites.length,writesBefore);
  rejectNextDraft=true;
  await run('window.confirm=()=>true;'+cmsButton('게시')+'.click()');
  await until(cmsButton('게시')+'?.disabled===false');
  assert.deepEqual(cmsWrites.slice(writesBefore).map(x=>x.action),['save-draft']);
  assert.ok((await run('document.querySelector('+JSON.stringify(cmsDialog)+'+" [role=status]").textContent')).includes('초안 저장 실패'));
  assert.equal(await run('(()=>{const b='+cmsButton('게시')+';b.click();const blocked=b.disabled&&getComputedStyle(b).cursor==="wait";b.click();return blocked})()'),true);
  await until('document.querySelector('+JSON.stringify(cmsDialog)+'+" [role=status]").textContent.includes("게시 완료 · v1")');
  assert.deepEqual(cmsWrites.slice(writesBefore).map(x=>x.action),['save-draft','save-draft','publish']);
  assert.equal(cmsWrites.at(-1).draftRevision,1);
  const initialCatalog=(await (await fetch(origin+'/api/session/homepage-content')).json()).content.catalog;
  assert.equal(initialCatalog.length,46);assert.ok(initialCatalog.every(r=>r.oneTime===null&&r.regular===null));
  await run('(()=>{const dialog=document.querySelector('+JSON.stringify(cmsDialog)+'),input=dialog.querySelector("label input");input.value="제주집사 CMS 검수";input.dispatchEvent(new Event("input",{bubbles:true}));})()');
  await until(previewDoc+'.querySelector("#jz-home h1").textContent==="제주집사 CMS 검수"');
  assert.equal(await run('document.querySelector("#jz-home h1").textContent'),"제주집사");
  await run('(()=>{const s=document.querySelector("#cms-workspace .cms-page-select");s.value="trust";s.dispatchEvent(new Event("change"));})()');
  await until(previewDoc+'.querySelector("#jz-management-intro").hidden===false');
  assert.equal(await run(previewDoc+'.querySelector("#jz-management-intro .jz-cleaning-first .jz-cleaning-title h2").textContent'),"위탁관리");
  await run('(()=>{const select=document.querySelector('+JSON.stringify(cmsDialog)+'+" select");select.value="catalog";select.dispatchEvent(new Event("change",{bubbles:true}));})()');
  await until('!document.getElementById("cms-catalog-group").closest("div").hidden');
  for(const [group,count] of [['common-regular',9],['common-special',11],['exterior',12],['room',14]]){
   await run('(()=>{const s=document.getElementById("cms-catalog-group");s.value='+JSON.stringify(group)+';s.dispatchEvent(new Event("change"));})()');
   assert.equal(await run('document.getElementById("cms-catalog-item").options.length'),count);
  }
  await run('(()=>{const s=document.getElementById("cms-catalog-group");s.value="common-regular";s.dispatchEvent(new Event("change"));})()');
  const setCatalogField=(id,value)=>run('(()=>{const e=document.getElementById('+JSON.stringify('cms-catalog-'+id)+');e.value='+JSON.stringify(value)+';e.dispatchEvent(new Event("input",{bubbles:true}));})()');
  await setCatalogField('oneTime','invalid');assert.equal(await run(cmsButton('초안 저장')+'.disabled'),true);
  assert.equal(await run('(()=>{const b='+cmsButton('게시')+';return b.disabled&&getComputedStyle(b).cursor==="not-allowed"})()'),true);
  await setCatalogField('oneTime','25000');await setCatalogField('regular','15000');await setCatalogField('summary','가격표 검수 설명');
  await until(previewDoc+'.querySelector("#jz-price-grid .jz-price-once strong")?.textContent==="25,000원"');
  assert.equal(await run(previewDoc+'.querySelector(".jz-price-once span").textContent'),'1회 청소');
  assert.equal(await run(previewDoc+'.querySelector(".jz-price-regular span").textContent'),'정기 청소 (회당)');
  await run('document.getElementById("cms-catalog-per-pyeong").click()');
  assert.equal(await run(previewDoc+'.querySelector(".jz-price-once span").textContent'),'1회 청소 (평당)');
  await run('document.getElementById("cms-catalog-per-pyeong").click()');
  assert.equal(await run(previewDoc+'.querySelector(".jz-price-once span").textContent'),'1회 청소');
  await run('document.getElementById("cms-catalog-per-pyeong").click()');
  assert.equal((await (await fetch(origin+'/api/session/homepage-content')).json()).content.catalog[0].perPyeong,undefined);
  await run('document.getElementById("cms-price-contract-enabled").click()');
  await setCatalogField('contract','10000');
  assert.equal(await run(previewDoc+'.querySelector(".jz-price-contract strong").textContent'),'10,000원');
  assert.equal(await run(previewDoc+'.querySelector(".jz-price-contract").classList.contains("jz-price-wide")'),true);
  await run('document.getElementById("cms-price-oneTime-enabled").click();document.getElementById("cms-price-regular-enabled").click()');
  assert.equal(await run(previewDoc+'.querySelectorAll(".jz-price-card:first-child .jz-price").length'),1);
  await run('document.getElementById("cms-price-contract-enabled").click()');
  assert.equal(await run(previewDoc+'.querySelector(".jz-price-card:first-child .jz-price span").textContent'),'별도 견적 문의');
  await run('document.getElementById("cms-price-oneTime-enabled").click();document.getElementById("cms-price-regular-enabled").click()');
  assert.equal(await run('document.getElementById("cms-catalog-contract").value'),'10000');
  // The real price card and category navigation drive the left editor; changes never publish automatically.
  await run('document.querySelectorAll(".cms-mobile-tabs button")[1].click();'+previewDoc+'.querySelectorAll(".jz-category-button")[3].click()');
  assert.equal(await run('document.getElementById("cms-catalog-group").value'),"room");
  await run(previewDoc+'.querySelectorAll(".jz-category-button")[0].click()');
  assert.equal(await run('document.getElementById("cms-catalog-group").value'),"common-regular");
  await run(previewDoc+'.querySelectorAll("[data-cms-catalog-id]")[1].click()');
  const hiddenId=initialCatalog[1].id;
  assert.equal(await run('document.getElementById("cms-catalog-item").value'),hiddenId);
  assert.equal(await run('document.getElementById("cms-catalog-name").value'),initialCatalog[1].name);
  assert.equal(await run(previewDoc+'.querySelector(".jz-cms-catalog-selected").dataset.cmsCatalogId'),hiddenId);
  assert.equal(await run('document.getElementById("cms-workspace").classList.contains("cms-preview-selected")'),false);
  await run('document.getElementById("cms-catalog-visibility").click()');
  assert.equal(await run(previewDoc+'.querySelectorAll("[data-cms-catalog-id]").length'),8);
  assert.equal(await run('document.getElementById("cms-catalog-item").selectedOptions[0].textContent.startsWith("[숨김]")'),true);
  await run('document.getElementById("cms-catalog-show-hidden").click()');
  assert.equal(await run(previewDoc+'.querySelectorAll("[data-cms-catalog-id]").length'),9);
  assert.equal(await run(previewDoc+'.querySelector(".jz-cms-catalog-hidden").dataset.cmsCatalogId'),hiddenId);
  await run('document.getElementById("cms-catalog-visibility").click()');
  assert.equal(await run(previewDoc+'.querySelectorAll(".jz-cms-catalog-hidden").length'),0);
  await run('document.getElementById("cms-catalog-visibility").click();document.getElementById("cms-catalog-show-hidden").click()');
  await run(previewDoc+'.querySelector("[data-cms-catalog-add]").click()');
  const newId=await run('document.getElementById("cms-catalog-item").value');
  assert.match(newId,/^common-regular-new-[a-f0-9]{32}$/);
  await setCatalogField('name','신규 검수 청소');
  await setCatalogField('oneTime','33000');
  assert.equal(await run(previewDoc+'.querySelectorAll("[data-cms-catalog-id]").length'),9);
  assert.equal(await run(previewDoc+'.querySelector(".jz-cms-catalog-selected h4").textContent'),'신규 검수 청소');
  await run('document.getElementById("cms-catalog-up").click()');
  assert.equal(await run(previewDoc+'.querySelectorAll("[data-cms-catalog-id]")[7].dataset.cmsCatalogId'),newId);
  // Delete a newly created row, cancel once, then delete a baseline row.
  await run('document.getElementById("cms-catalog-add").click()');
  const tempId=await run('document.getElementById("cms-catalog-item").value');
  await run('window.confirm=()=>false;document.getElementById("cms-catalog-delete").click()');
  assert.equal(await run('document.getElementById("cms-catalog-item").value'),tempId);
  await run('window.confirm=()=>true;document.getElementById("cms-catalog-delete").click()');
  assert.equal(await run('[...document.getElementById("cms-catalog-item").options].some(o=>o.value==='+JSON.stringify(tempId)+')'),false);
  const deletedId=initialCatalog[2].id;
  await run('(()=>{const i=document.getElementById("cms-catalog-item");i.value='+JSON.stringify(deletedId)+';i.dispatchEvent(new Event("change"));document.getElementById("cms-catalog-delete").click();})()');
  assert.equal(await run('[...document.getElementById("cms-catalog-item").options].some(o=>o.value==='+JSON.stringify(deletedId)+')'),false);
  assert.equal(await run(previewDoc+'.querySelectorAll("[data-cms-catalog-id]").length'),8);
  assert.deepEqual((await (await fetch(origin+'/api/session/homepage-content')).json()).content.catalog,initialCatalog);

  await run('(()=>{const s=document.querySelector('+JSON.stringify(cmsDialog)+'+" select");s.value="media";s.dispatchEvent(new Event("change"));const p=document.getElementById("cms-media-page");p.value="cleaning";p.dispatchEvent(new Event("change"));})()');
  await run(cmsButton('콘텐츠 추가')+'.click()');
  await run('(()=>{const t=document.getElementById("cms-section-title");t.value="사진 검수";t.dispatchEvent(new Event("input"));fetch("/test-page-cleaning.webp").then(r=>r.blob()).then(blob=>{const dt=new DataTransfer();dt.items.add(new File([blob],"fixture.webp",{type:"image/webp"}));const f=document.getElementById("cms-section-file");f.files=dt.files;f.dispatchEvent(new Event("change"));});})()');
  try{await until(cmsButton('초안 저장')+'?.disabled===false');}catch(e){throw Error(e.message+'; status='+await run('document.querySelector('+JSON.stringify(cmsDialog)+'+" [role=status]").textContent')+'; section='+await run('document.getElementById("cms-media-sections").value')+'; uploaded='+cmsImages.size);}
  assert.equal(cmsImages.size,1);
  await until(previewDoc+'.querySelector("#jz-cleaning-intro .jz-cms-photo img")?.src.startsWith("blob:")');
  const mediaId=[...cmsImages.keys()][0];
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+mediaId)).status,404);
  await run(cmsButton('콘텐츠 추가')+'.click()');
  await run(cmsButton('현장 보고서 사진 불러오기')+'.click()');
  await until('document.getElementById("cms-source-building").options.length>1&&!document.getElementById("cms-source-building").disabled');
  const selectSource=(id,value)=>run('(()=>{const el=document.getElementById('+JSON.stringify(id)+');el.value='+JSON.stringify(value)+';el.dispatchEvent(new Event("change"));})()');
  await selectSource('cms-source-building','fixture');
  await until('document.getElementById("cms-source-report").options.length>1&&!document.getElementById("cms-source-report").disabled');
  await selectSource('cms-source-report','fixture-report');
  await until('document.getElementById("cms-source-photo").options.length>1&&!document.getElementById("cms-source-photo").disabled');
  await selectSource('cms-source-photo',fixturePhoto);
  await selectSource('cms-source-stage','작업 후');
  await until(cmsButton('선택 사진을 초안에 복사')+'?.disabled===false');
  await run('window.confirm=()=>false;'+cmsButton('선택 사진을 초안에 복사')+'.click()');assert.equal(cmsImages.size,1);
  await run('window.confirm=()=>true;'+cmsButton('선택 사진을 초안에 복사')+'.click()');
  try{await until(cmsButton('초안 저장')+'?.disabled===false');}catch(e){throw Error(e.message+'; import status='+await run('document.querySelector('+JSON.stringify(cmsDialog)+'+" [role=status]").textContent'));}
  assert.equal(cmsImages.size,2);const importedId=[...cmsImages.keys()].find(id=>id!==mediaId);
  assert.equal(await run('document.getElementById("cms-section-title").value'),'작업 후');
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+importedId)).status,404);
  await run(cmsButton('콘텐츠 추가')+'.click()');
  await run(cmsButton('현장 보고서 사진 불러오기')+'.click()');
  await until('document.getElementById("cms-source-kind")&&!document.getElementById("cms-source-kind").disabled');
  await selectSource('cms-source-kind','construction');
  await until('document.getElementById("cms-source-building").options.length>1&&!document.getElementById("cms-source-building").disabled');
  await selectSource('cms-source-building',fixtureSite);
  await until('document.getElementById("cms-source-report").options.length>1&&!document.getElementById("cms-source-report").disabled');
  await selectSource('cms-source-report',fixtureLog);
  await until('document.getElementById("cms-source-photo").options.length>1&&!document.getElementById("cms-source-photo").disabled');
  await selectSource('cms-source-photo',fixtureSitePhoto);
  await until(cmsButton('선택 사진을 초안에 복사')+'?.disabled===false');
  await run(cmsButton('선택 사진을 초안에 복사')+'.click()');
  await until(cmsButton('초안 저장')+'?.disabled===false');
  assert.equal(cmsImages.size,3);const portfolioId=[...cmsImages.keys()].find(id=>id!==mediaId&&id!==importedId);
  assert.equal(await run('document.getElementById("cms-section-title").value'),'작업 전');
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+portfolioId)).status,404);
  await run('document.getElementById("cms-media-kind").value="video";'+cmsButton('콘텐츠 추가')+'.click()');
  await run('(()=>{const t=document.getElementById("cms-section-video");t.value="https://youtu.be/AbCdEfGhIjK";t.dispatchEvent(new Event("input"));})()');
  // Card uploads use the existing authenticated upload, smaller WebP profiles, and live photos.
  await run('(()=>{const s=document.querySelector("#cms-workspace .cms-page-select");s.value="home";s.dispatchEvent(new Event("change"));})()');
  await run(previewDoc+'.querySelector(".jz-card.jz-bg-2").click()');
  assert.equal(await run('document.getElementById("cms-service-card").value'),'cleaning');
  const uploadCard=id=>run('fetch("/test-page-cleaning.webp").then(r=>r.blob()).then(blob=>{const dt=new DataTransfer();dt.items.add(new File([blob],"fixture.webp",{type:"image/webp"}));const f=document.getElementById('+JSON.stringify(id)+');f.files=dt.files;f.dispatchEvent(new Event("change"));})');
  await uploadCard('cms-services-card-file');
  await until(previewDoc+'.querySelector(".jz-custom-service-image")?.src.startsWith("blob:")');
  await until('!document.getElementById("cms-services-card-flip").disabled');
  await run('document.getElementById("cms-services-card-flip").click()');
  await until(previewDoc+'.querySelector(".jz-custom-service-image")?.style.transform==="scaleX(-1)"');
  await run('(()=>{const s=document.querySelector("#cms-workspace .cms-page-select");s.value="catalog";s.dispatchEvent(new Event("change"));const g=document.getElementById("cms-catalog-group");g.value="room";g.dispatchEvent(new Event("change"));})()');
  // Renaming a group updates the live category heading, menu and intro without changing its URL.
  const editGroup=(key,value)=>run('(()=>{const f=document.getElementById('+JSON.stringify('cms-group-'+key)+');f.value='+JSON.stringify(value)+';f.dispatchEvent(new Event("input",{bubbles:true}));})()');
  await editGroup('name',' ');assert.equal(await run(cmsButton('초안 저장')+'.disabled'),true);
  await editGroup('name','주택 맞춤 청소');await editGroup('description','주택별 맞춤 청소 <검수>');
  await until(previewDoc+'.querySelector("#jz-category-title").textContent==="주택 맞춤 청소"');
  assert.equal(await run(previewDoc+'.querySelector("#jz-category-description").textContent'),'주택별 맞춤 청소 <검수>');
  assert.equal(await run('document.querySelector("#cms-catalog-group").selectedOptions[0].textContent'),'주택 맞춤 청소');
  assert.equal(await run(previewDoc+'.querySelector(".jz-category-button[aria-current=true]").getAttribute("href")'),'#division-2-category-room');
  await run(cmsButton('분류 맨 앞')+'.click()');
  await until(previewDoc+'.querySelector(".jz-category-button").getAttribute("href")==="#division-2-category-room"');
  await run('(()=>{const g=document.getElementById("cms-catalog-group");g.value="common-regular";g.dispatchEvent(new Event("change"));const i=document.getElementById("cms-catalog-item");i.value='+JSON.stringify(initialCatalog[0].id)+';i.dispatchEvent(new Event("change"));})()');
  await uploadCard('cms-items-card-file');
  await until(previewDoc+'.querySelector(".jz-price-card-photo")?.src.startsWith("blob:")');
  await until('!document.getElementById("cms-items-card-reset").disabled');
  const cardIds=[...cmsImages.keys()].filter(id=>![mediaId,importedId,portfolioId].includes(id));assert.equal(cardIds.length,2);
  const pricePhoto=cmsImages.get(cardIds[1]);assert.ok(Math.max(...portal.webpSize(pricePhoto))<=720);assert.ok(pricePhoto.length<=120000);
  for(const id of cardIds)assert.equal((await fetch(origin+'/api/session/homepage-media/'+id)).status,404);
  // Separate portrait hero, position controls, and responsive preview without public draft access.
  await run('(()=>{const s=document.querySelector("#cms-workspace .cms-page-select");s.value="media";s.dispatchEvent(new Event("change"));const p=document.getElementById("cms-media-page");p.value="cleaning";p.dispatchEvent(new Event("change"));})()');
  await uploadCard('cms-hero-portrait-file');
  await until('!document.getElementById("cms-hero-portrait-reset").disabled');
  const portraitId=[...cmsImages.keys()].find(id=>![mediaId,importedId,portfolioId,...cardIds].includes(id));assert.ok(portraitId);
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+portraitId)).status,404);
  const deviceMode=value=>run('(()=>{const s=document.querySelector("#cms-workspace .cms-preview-top select");s.value='+JSON.stringify(value)+';s.dispatchEvent(new Event("change"));})()');
  await run('document.querySelectorAll(".cms-mobile-tabs button")[1].click()');
  await deviceMode('mobile');
  const heroPreview=previewDoc+'.querySelector("#jz-cleaning-intro .jz-cleaning-photo")';
  await until(heroPreview+'?.src.startsWith("blob:")');
  await run('(()=>{const s=document.getElementById("cms-portraitPosition-x");s.value="65";s.dispatchEvent(new Event("input"));})()');
  await until(heroPreview+'.style.objectPosition.startsWith("65%")');
  await deviceMode('landscape');await until('document.getElementById("cms-live-preview").contentWindow.innerWidth===844&&'+heroPreview+'.src.includes("test-page-cleaning.webp")');
  await deviceMode('pc');await until(heroPreview+'.src.includes("test-page-cleaning.webp")');
  await run('(()=>{const s=document.querySelector("#cms-workspace .cms-page-select");s.value="catalog";s.dispatchEvent(new Event("change"));})()');
  await until(cmsButton('초안 저장')+'?.disabled===false');
  await run(cmsButton('초안 저장')+'.click()');
  await until(cmsButton('초안 저장')+'?.disabled===true&&'+cmsButton('게시')+'?.disabled===false');
  // A further edit requires the direct publish flow to save a new revision.
  await editGroup('description','건물의 공용공간을 정기적으로 관리합니다.');
  await until(cmsButton('게시')+'?.disabled===false');
  rejectNextPublish=true;
  const dirtyWrites=cmsWrites.length;
  await run(cmsButton('게시')+'.click()');
  await until('document.querySelector('+JSON.stringify(cmsDialog)+'+" [role=status]").textContent.includes("게시 실패")');
  assert.deepEqual(cmsWrites.slice(dirtyWrites).map(x=>x.action),['save-draft','publish']);
  assert.equal(cmsWrites.at(-1).draftRevision,cmsWrites.at(-2).draftRevision+1);
  assert.equal(await run(cmsButton('초안 저장')+'.disabled'),true);
  assert.equal(await run(cmsButton('게시')+'.disabled'),false);
  assert.equal((await (await fetch(origin+'/api/session/homepage-content')).json()).content.home.title,'제주집사');
  assert.equal((await (await fetch(origin+'/api/session/homepage-content')).json()).content.catalog[0].oneTime,null);
  assert.equal((await (await fetch(origin+'/api/session/homepage-content')).json()).content.groupText.room.name,'주택 청소');
  await run(cmsButton('게시')+'.click()');
  await until('document.querySelector('+JSON.stringify(cmsDialog)+'+" [role=status]").textContent.includes("게시 완료 · v2")');
  assert.deepEqual(cmsWrites.slice(dirtyWrites).map(x=>x.action),['save-draft','publish','publish']);
  await cdp('Page.navigate',{url:origin+'/'});
  await until('document.querySelector(".jz-brand-copy h1").textContent==="제주집사 CMS 검수"');
  await run('location.hash="#division-2-category-common-regular"');
  await until('document.querySelector(".jz-price-once strong")?.textContent==="25,000원"');
  assert.equal(await run('document.querySelector(".jz-price-once span").textContent'),'1회 청소 (평당)');
  assert.equal(await run('document.querySelector(".jz-price-regular span").textContent'),'정기 청소 (회당)');
  assert.equal(await run('document.querySelector(".jz-price-regular strong").textContent'),'15,000원');
  assert.equal(await run('document.querySelector(".jz-price-summary").textContent'),'가격표 검수 설명');
  assert.equal(await run('document.querySelectorAll(".jz-price-card")[1].querySelector(".jz-price-once strong").textContent'),'협의');
  await until('document.querySelector(".jz-price-card-photo")?.src.includes("homepage-media")');
  assert.equal(await run('document.querySelector(".jz-category-button").getAttribute("href")'),'#division-2-category-room');
  const publicCatalog=(await (await fetch(origin+'/api/session/homepage-content')).json()).content.catalog;
  assert.ok(!publicCatalog.some(row=>row.id===hiddenId||row.id===deletedId||row.id===tempId||Object.hasOwn(row,'hidden')));
  assert.equal(publicCatalog.find(row=>row.id===newId).oneTime,33000);
  assert.equal(await run('[...document.querySelectorAll(".jz-price-card h4")].some(el=>el.textContent==="신규 검수 청소")'),true);
  assert.equal(await run('[...document.querySelectorAll(".jz-price-card h4")].some(el=>el.textContent==='+JSON.stringify(initialCatalog[1].name)+')'),false);
  assert.equal(await run('document.querySelectorAll("[data-cms-catalog-id],[data-cms-catalog-add]").length'),0);

  await run('location.hash="#division-2"');
  await until('document.querySelector("#jz-detail .jz-cms-video-link")?.href.endsWith("AbCdEfGhIjK")');
  const liveHero='document.querySelector("#jz-cleaning-intro .jz-cleaning-photo")';
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await until(liveHero+'.src.endsWith('+JSON.stringify(portraitId)+')&&'+liveHero+'.style.objectPosition.startsWith("65%")');
  await cdp('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
  await until(liveHero+'.src.includes("test-page-cleaning.webp")');
  await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<650});
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+portraitId)).status,200);
  console.log('PORTRAIT HERO ROTATION PASS '+width+'x'+height);

  assert.equal(await run('document.querySelector(".jz-intro-price-link").getAttribute("href")'),'#division-2-category-room');
  assert.equal(await run('document.querySelector(".jz-intro-price-link b").textContent'),'주택 맞춤 청소');
  await run('location.hash="#division-2-category-room"');
  await until('document.querySelector("#jz-category-title").textContent==="주택 맞춤 청소"');
  assert.equal(await run('document.querySelector("#jz-category-description").textContent'),'주택별 맞춤 청소 <검수>');

  for(const id of cardIds)assert.equal((await fetch(origin+'/api/session/homepage-media/'+id)).status,200);
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+mediaId)).status,200);
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+importedId)).status,200);
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+portfolioId)).status,200);
  assert.equal(await run('[...document.querySelectorAll(".jz-cms-photo h3")].some(el=>el.textContent==="작업 후")'),true);
  const publishedImported=JSON.stringify((await (await fetch(origin+'/api/session/homepage-content')).json()).content.media);
  assert.ok(!publishedImported.includes('fixture-report')&&!publishedImported.includes(fixturePhoto));
  await cdp('Page.navigate',{url:origin+'/?manage=1'});
  await until(visible('operations'));
  await run(cmsOpen);
  await run('(()=>{const s=document.querySelector("#cms-workspace .cms-page-select");s.value="history";s.dispatchEvent(new Event("change"));})()');
  await until(cmsButton('이전 버전 복원')+'?.disabled===false');
  await run('window.confirm=()=>true;document.querySelector('+JSON.stringify(cmsDialog)+'+" input[type=number]").value="1";'+cmsButton('이전 버전 복원')+'.click()');
  await until('document.querySelector('+JSON.stringify(cmsDialog)+'+" [role=status]").textContent.includes("복원 완료 · v3")');
  assert.equal((await (await fetch(origin+'/api/session/homepage-content')).json()).content.home.title,'제주집사');
  assert.deepEqual((await (await fetch(origin+'/api/session/homepage-content')).json()).content.catalog,initialCatalog);
  assert.equal((await (await fetch(origin+'/api/session/homepage-content')).json()).content.groupText.room.name,'주택 청소');
  await run(cmsButton('운영 관리로')+'.click()');
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+mediaId)).status,404);
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+importedId)).status,404);
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+portfolioId)).status,404);
  for(const id of cardIds)assert.equal((await fetch(origin+'/api/session/homepage-media/'+id)).status,404);
  assert.equal((await fetch(origin+'/api/session/homepage-media/'+portraitId)).status,404);
  cmsItems.clear();cmsImages.clear();
  console.log('HOMEPAGE CMS PASS '+width+'x'+height+': draft, publish, public render, restore, 46 legacy rows, interactive catalog selection, add, hide, delete, reorder, public filtering, prices, media and report photo import');

  await run('document.getElementById("ops-members").click()');
  await until(visible('members-view'));
  await back();await until(visible('operations'));
  await forward();await until(visible('members-view'));
  await back();await until(visible('operations'));
  await run('document.getElementById("ops-buildings").click()');
  await until(visible('building-list'));
  await back();await until(visible('operations'));
  await forward();await until(visible('building-list'));
  await run('document.getElementById("list-logout").click()');
  await until(visible('login'));
  await back();await until('document.getElementById("operations").hidden && '+visible('login'));
  account={username:'fixture',role:'company_admin',roleLabel:'메인관리자'};
  await cdp('Page.navigate',{url:origin+'/?manage=1'});await until(visible('login'));
  await run('document.getElementById("user").value="fixture";document.getElementById("password").value="fixture-password";document.querySelector("#login-form button").click()');
  await until('!document.getElementById("auth-otp").hidden');
  await run('document.getElementById("auth-otp").value="123456";document.getElementById("auth-submit").click()');
  await until(visible('building-list')+'&&!document.getElementById("construction-open").hidden');
  await run('document.getElementById("construction-open").click()');
  const siteButton=label=>'[...document.querySelectorAll("#construction-view button")].find(b=>b.textContent==='+JSON.stringify(label)+')';
  await until(siteButton('현장 등록')+'?.disabled===false');await run(siteButton('현장 등록')+'.click()');
  await until(siteButton('저장')+'?.disabled===false');
  await run('document.getElementById("construction-name").value="신규 검수 현장";document.getElementById("construction-road").value="검수 주소";document.querySelector("#construction-view fieldset input").checked=true;'+siteButton('저장')+'.click()');
  await until(siteButton('작업일지 작성')+'?.disabled===false');
  await run(siteButton('작업일지 작성')+'.click()');
  await run('document.getElementById("construction-log-day").value="2026-12-25";document.getElementById("construction-log-title").value="작업 검수";document.getElementById("construction-log-body").value="일지 검수 내용";'+siteButton('일지 저장')+'.click()');
  await until(siteButton('사진 추가')+'?.disabled===false');await run(siteButton('사진 추가')+'.click()');
  await run('fetch("/test-page-cleaning.webp").then(r=>r.blob()).then(blob=>{const dt=new DataTransfer();dt.items.add(new File([blob],"fixture.webp",{type:"image/webp"}));document.getElementById("construction-photo-file").files=dt.files;document.getElementById("construction-photo-stage").value="작업 후";'+siteButton('사진 저장')+'.click();})');
  await until(siteButton('사진 1장 보기')+'?.disabled===false');
  assert.equal(constructionImages.size,1);await run(siteButton('사진 1장 보기')+'.click()');await until('document.querySelector("#construction-view .construction-photos img")?.naturalWidth>0');
  assert.equal(await run('document.querySelector("#construction-view .construction-photos").textContent.includes("작업 후")'),true);
  await run(siteButton('현장 수정')+'.click()');await until(siteButton('저장')+'?.disabled===false');
  assert.equal(await run('document.querySelector("#construction-view fieldset input").checked'),true);
  await run('document.getElementById("construction-status").value="완료";'+siteButton('저장')+'.click()');
  await until(siteButton('현장 수정')+'?.disabled===false&&document.querySelector("#construction-view").textContent.includes("완료")');
  await run(siteButton('현장 목록')+'.click()');await until(siteButton('관리 페이지')+'?.disabled===false');
  await run(siteButton('관리 페이지')+'.click()');await until(visible('building-list'));
  await run('document.getElementById("list-logout").click()');await until(visible('login'));
  cmsItems.clear();constructionImages.clear();
  console.log('CONSTRUCTION WRITE PASS '+width+'x'+height+': create, assignment, log, photo, status');
  account={username:'fixture',role:'owner',roleLabel:'건물주'};
  console.log('ADMIN NAV PASS '+width+'x'+height+': operations, members, list, logout stale history');
  console.log('PASS: '+width+'x'+height+' — homepage, brochure, login error, OTP, session restore, reload, management, logout, revoked marker');
 }
}finally{release?.();socket?.close();chrome.kill();fixture.close();await wait(200);await rm(profile,{recursive:true,force:true,maxRetries:3}).catch(()=>{});}
