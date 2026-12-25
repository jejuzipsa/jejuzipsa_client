import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('direct browser map uses provider tiles without an AWS proxy',async()=>{
 const [js,config,assets,infra,wf]=await Promise.all(['public/map.js','public/map-config.js','scripts/aws-website-assets.txt','infrastructure/website.json','.github/workflows/aws-website.yml'].map(read));
 assert.match(js,/https:\/\/map\.ngii\.go\.kr\/openapi\/Gettile\.do/);
 assert.doesNotMatch(js,/fetch\(|\/api\/|XMLHttpRequest/);
 assert.match(config,/window\.jejuNgiiKey = null/);
 for(const name of ['map.html','map.js','map.css','map-config.js'])assert.ok(assets.split(/\r?\n/).includes(name));
 const {Resources}=JSON.parse(infra);
 const sec=Resources.MapHeaders.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig;
 assert.match(sec.ContentSecurityPolicy.ContentSecurityPolicy,/img-src 'self' https:\/\/map\.ngii\.go\.kr/);
 assert.match(sec.ContentSecurityPolicy.ContentSecurityPolicy,/script-src 'self';/);
 assert.equal(sec.ReferrerPolicy.ReferrerPolicy,'strict-origin-when-cross-origin');
 assert.equal(sec.FrameOptions.FrameOption,'SAMEORIGIN');
 assert.match(sec.ContentSecurityPolicy.ContentSecurityPolicy,/frame-ancestors 'self'/);
 assert.equal(Resources.Headers.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig.FrameOptions.FrameOption,'DENY');
 assert.equal(Resources.Distribution.Properties.DistributionConfig.DefaultCacheBehavior.ResponseHeadersPolicyId.Ref,'Headers');
 assert.equal(Resources.Distribution.Properties.DistributionConfig.CacheBehaviors['Fn::If'][1].find(x=>x.PathPattern==='/map.html').ResponseHeadersPolicyId.Ref,'MapHeaders');
 assert.match(wf,/Viewer asset upload failed: \$object/);
 assert.ok(wf.indexOf('Website uploaded and HTTPS content verified.')<wf.indexOf('publish_viewer map'));
});

test('desktop pin data is in-memory and native events are restricted',async()=>{const js=await read('public/map.js');assert.match(js,/window\.__jzDesktop/);assert.match(js,/delete window\.__jzDesktop/);assert.match(js,/name\.textContent=p\.name/);assert.match(js,/signal\('open'/);assert.match(js,/signal\('position'/);assert.doesNotMatch(js,/localStorage|sessionStorage|innerHTML|sendBeacon/);});

import vm from 'node:vm';
test('initial viewport fits one and all pins, and geolocation projection matches EPSG:5179',async()=>{const js=await read('public/map.js');const ctx=vm.createContext({});vm.runInContext(js.slice(0,js.indexOf('(() => {')),ctx);const call=s=>JSON.parse(vm.runInContext('JSON.stringify('+s+')',ctx));assert.equal(call('fitPins([],320,400)'),null);assert.deepEqual(call('fitPins([{e:900000,n:1490000}],320,400)'),{center:[900000,1490000],zoom:16});const points=[{e:900000,n:1490000},{e:910000,n:1500000},{e:895000,n:1492000}];for(const [w,h] of [[320,400],[1000,600]]){const fit=call('fitPins('+JSON.stringify(points)+','+w+','+h+')');const r=2088.96/2**(fit.zoom-5);for(const p of points){assert.ok(Math.abs(p.e-fit.center[0])/r<=w/2-88);assert.ok(Math.abs(p.n-fit.center[1])/r<=h/2-60);}}const origin=call('projectLocation(38,127.5)');assert.ok(Math.abs(origin[0]-1000000)<.01&&Math.abs(origin[1]-2000000)<.01);const jeju=call('projectLocation(33.4996,126.5312)');assert.ok(jeju[0]>900000&&jeju[0]<920000&&jeju[1]>1490000&&jeju[1]<1510000);assert.equal(call('projectLocation(0,0)'),null);});
test('map overlay buttons and opt-in location do not require separate provider requests',async()=>{const [h,js,c]=await Promise.all(['public/map.html','public/map.js','public/map.css'].map(read));assert.doesNotMatch(h,/<header>|<footer>/);assert.match(h,/id="locate"/);assert.match(js,/navigator\.geolocation\.getCurrentPosition/);assert.match(c,/rgba\(255,255,255,\.82\)/);assert.doesNotMatch(js,/localStorage|sessionStorage|watchPosition/);});


test('same-zoom resize keeps existing image nodes and requests only newly visible tiles',async()=>{
 const js=await read('public/map.js');
 const frames=new Map();let id=0,requests=0,observer;
 class Element{constructor(){this.children=[];this.style={};this.classList={add(){},toggle(){}};this.clientWidth=520;this.clientHeight=400;this.hidden=false;}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 replaceChildren(){for(const n of this.children)n.parent=null;this.children=[];}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}}
 addEventListener(){} setAttribute(){} set src(v){this.url=v;requests++;} }
 const elements=new Map();const el=k=>{if(!elements.has(k))elements.set(k,new Element());return elements.get(k);};
 const window={jejuNgiiKey:'synthetic-test-key'};window.parent=window;
 const ctx=vm.createContext({window,document:{getElementById:el,createElement:()=>new Element(),querySelector:el,body:el('body')},location:{hash:''},URLSearchParams,requestAnimationFrame:f=>{frames.set(++id,f);return id;},cancelAnimationFrame:i=>frames.delete(i),ResizeObserver:class{constructor(f){observer=f;}observe(){}}});
 const flush=()=>{for(let k=0;frames.size&&k<10;k++){const batch=[...frames.values()];frames.clear();for(const f of batch)f();}};
 vm.runInContext(js,ctx);flush();const before=el('tiles').children.slice();assert.ok(before.length>0);for(const t of before){t.naturalWidth=t.naturalHeight=256;t.onload();}flush();assert.equal(el('notice').hidden,true);
 const count=requests;observer();flush();assert.equal(requests,count);assert.deepEqual(el('tiles').children,before);
 el('map').clientHeight+=320;observer();flush();assert.ok(before.every(t=>el('tiles').children.includes(t)));assert.equal(requests-count,el('tiles').children.length-before.length);assert.equal(el('notice').hidden,true);
 el('plus').onclick();flush();assert.ok(before.every(t=>!el('tiles').children.includes(t)));const after=el('tiles').children.length;before[0].onload();flush();assert.equal(el('tiles').children.length,after);
});


test('wheel zoom keeps the cursor coordinate fixed; buttons keep the center',async()=>{
 const js=await read('public/map.js'),ctx=vm.createContext({});vm.runInContext(js.slice(0,js.indexOf('(() => {')),ctx);
 const call=(center,z,d,dx=0,dy=0)=>JSON.parse(vm.runInContext('JSON.stringify(zoomAt('+[JSON.stringify(center),z,d,dx,dy].join(',')+'))',ctx));
 const start=[910000,1490000],res=z=>2088.96/2**(z-5);
 for(const [dx,dy] of [[190,-130],[-180,100],[0,0]])for(const d of [-1,1]){
  const out=call(start,12,d,dx,dy);assert.equal(out.zoom,12+d);
  assert.ok(Math.abs(start[0]+dx*res(12)-out.center[0]-dx*res(out.zoom))<1e-8);
  assert.ok(Math.abs(start[1]-dy*res(12)-out.center[1]+dy*res(out.zoom))<1e-8);
  const back=call(out.center,out.zoom,-d,dx,dy);assert.ok(Math.abs(back.center[0]-start[0])<1e-8&&Math.abs(back.center[1]-start[1])<1e-8);
 }
 assert.deepEqual(call(start,12,1),{center:start,zoom:13});
 assert.deepEqual(call(start,18,1,180,100),{center:start,zoom:18});
 assert.deepEqual(call(start,5,-1,180,100),{center:start,zoom:5});
 const edge=call([500001,1200001],10,1,-200,200);assert.deepEqual(edge.center,[500000,1200000]);
 assert.match(js,/change\(ev\.deltaY<0\?1:-1,dx,dy\)/);assert.match(js,/document\.getElementById\('plus'\)\.onclick=\(\)=>change\(1\)/);
});


test('desktop pins arriving before real bounds are fitted on the first real render, late pins refit, identical pins preserve user zoom',async()=>{
 const js=await read('public/map.js'),frames=new Map();let seq=0,observer;
 class Element{constructor(){this.children=[];this.style={};this.classList={add(){},toggle(){}};this.clientWidth=1;this.clientHeight=1;this.hidden=false;}append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}replaceChildren(){this.children=[];}remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}addEventListener(){}setAttribute(){}set src(v){this.url=v;}}
 const elements=new Map(),el=k=>{if(!elements.has(k))elements.set(k,new Element());return elements.get(k);};
 const window={jejuNgiiKey:'synthetic-test-key',__jzDesktop:{nonce:'a'.repeat(24),pins:[]}};window.parent=window;
 const ctx=vm.createContext({window,document:{getElementById:el,createElement:()=>new Element(),querySelector:el,body:el('body')},location:{hash:''},URLSearchParams,requestAnimationFrame:f=>{frames.set(++seq,f);return seq;},cancelAnimationFrame:i=>frames.delete(i),ResizeObserver:class{constructor(f){observer=f;}observe(){}}});
 const flush=()=>{for(let k=0;frames.size&&k<10;k++){const batch=[...frames.values()];frames.clear();for(const f of batch)f();}};
 const finish=()=>{flush();for(const t of el('tiles').children){t.naturalWidth=t.naturalHeight=256;t.onload();}flush();};
 vm.runInContext(js,ctx);flush();const rows=[{id:1,e:910000,n:1490000,name:'A'},{id:2,e:915000,n:1491000,name:'B'}];
 assert.equal(window.jzMap.setPins(rows,true),2);flush();assert.equal(el('tiles').children.length,0);
 el('map').clientWidth=900;el('map').clientHeight=450;observer();finish();assert.equal(el('pins').children.length,2);
 const zoom=()=>new URL(el('tiles').children[0].url).searchParams.get('tilematrix');const initial=zoom();assert.notEqual(initial,'L10');
 window.jzMap.zoom(1);finish();const userZoom=zoom();assert.notEqual(userZoom,initial);
 window.jzMap.setPins(rows,false);finish();assert.equal(zoom(),userZoom);
 window.jzMap.setPins([...rows,{id:3,e:920000,n:1493000,name:'C'}],true);finish();assert.equal(el('pins').children.length,3);
});

test('navigation uses inverse projection and five destination links',async()=>{const js=await read('public/map.js'),ctx=vm.createContext({});vm.runInContext(js.slice(0,js.indexOf('(() => {')),ctx);const result=JSON.parse(vm.runInContext("JSON.stringify(navigationLinks({name:'Test & building',e:projectLocation(33.4996,126.5312)[0],n:projectLocation(33.4996,126.5312)[1]}))",ctx));assert.equal(result.length,5);assert.match(result[0][1],/33\.4996000,126\.5312000/);assert.match(result[1][1],/^nmap:/);assert.match(result[2][1],/^tmap:/);assert.match(result[3][1],/google\.com\/maps\/dir/);assert.match(result[4][1],/maps\.apple\.com/);assert.match(await read('public/map.html'),/id="locate"[^]*id="navigate"/);});

test('Apple Maps visibility is limited to Apple mobile devices',async()=>{const js=await read('public/map.js'),ctx=vm.createContext({});vm.runInContext(js.slice(0,js.indexOf('(() => {')),ctx);for(const [device,expected] of [[{userAgent:'iPhone'},true],[{userAgent:'iPad'},true],[{userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5},true],[{userAgent:'Android'},false],[{userAgent:'Windows'},false],[{userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:0},false]])assert.equal(vm.runInContext('isAppleMobileDevice('+JSON.stringify(device)+')',ctx),expected);assert.ok(js.includes("if(label==='Apple 지도'&&!isAppleMobileDevice(navigator))continue;"));});

test('external app confirmation is not treated as launch failure',async()=>{const js=await read('public/map.js');assert.ok(js.includes('설치 페이지 (앱이 없는 경우)'));assert.ok(!js.includes('실행 안 됨 · 설치 또는 다시 시도'));assert.ok(js.includes('S.browser_fallback_url='));});
test('navigation menu uses local App Store artwork for all five existing services',async()=>{
 const js=await read('public/map.js'),css=await read('public/map.css'),drawn=[];
 const fakeCanvas=()=>({hidden:false,setAttribute(name,value){this[name]=value;},getContext(){return {drawImage(...args){drawn.push(args.slice(1));}}},remove(){}});
 const ctx=vm.createContext({document:{createElement:tag=>{assert.equal(tag,'canvas');return fakeCanvas();}},Uint8Array,Blob,atob,createImageBitmap:async blob=>{assert.equal(blob.type,'image/jpeg');const data=new Uint8Array(await blob.arrayBuffer());assert.deepEqual([...data.slice(0,3)],[255,216,255]);assert.ok(data.length>1000);return {close(){}};}});
 vm.runInContext(js.slice(0,js.indexOf('(() => {')),ctx);
 const icons=vm.runInContext("['카카오맵','네이버지도','티맵','Google 지도','Apple 지도'].map(navigationIcon)",ctx);
 await new Promise(r=>setImmediate(r));
 for(const icon of icons){assert.equal(icon.hidden,false);assert.equal(icon.width,100);assert.equal(icon.height,100);assert.equal(icon['aria-hidden'],'true');}
 assert.deepEqual(drawn,Array.from({length:5},()=>[0,0,100,100]));
 assert.equal(vm.runInContext("navigationIcon('unknown')",ctx),null);
 assert.match(js,/link.append\(icon\)/);assert.match(css,/\.navigation-link\{display:flex;align-items:center/);
 assert.match(css,/\.navigation-app-icon\{width:30px;height:30px/);
});
