import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const [a,h,rv]=await Promise.all(['public/app.js','public/index.html','public/roadview.js'].map(read));
const code=a.slice(a.indexOf('// Selected-property location'),a.indexOf('function tab(name,restore=false)'));
const ctx=vm.createContext({});vm.runInContext(code,ctx);
const evalJSON=s=>JSON.parse(vm.runInContext('JSON.stringify('+s+')',ctx));
test('EPSG:5179 inverse matches independent PROJ fixtures',()=>{
 for(const [e,n,lat,lon] of [[910010.5457116975,1501279.7888660107,33.4996,126.5312],[1000000,2000000,38,127.5],[953901.1653121515,1952032.0809790876,37.5665,126.978],[1143467.3796645734,1688281.9820715075,35.1796,129.0756],[884296.9327268586,1473431.6238053543,33.246,126.258]]){
 const r=evalJSON('roadviewPosition('+e+','+n+')');assert.ok(Math.abs(r.lat-lat)<1e-6);assert.ok(Math.abs(r.lon-lon)<1e-6);}
 assert.equal(evalJSON('roadviewPosition(0,0)'),null);
});
test('only selected authorized official pin, no default or other property',()=>{
 const rows=[{id:'a',location:{source:'juso',e:910010,n:1501279}},{id:'b',location:{source:'juso',e:884296,n:1473431}},{id:'c',location:{source:'manual',e:910010,n:1501279}}];
 const sel=(id,source='aws')=>evalJSON('selectedPin('+JSON.stringify({id,source,building_name:'test'})+','+JSON.stringify(rows)+')');
 assert.equal(sel('b').e,884296);assert.equal(sel('c'),null);assert.equal(sel('missing'),null);assert.equal(sel('a','demo'),null);
});
test('overview placement and isolation; no all-building pins or SDK in portal',()=>{
 const overview=h.split('<section id="overview">')[1].split('<section id="units"')[0];
 assert.ok(overview.indexOf('id="chart"')<overview.indexOf('id="detail-location-map"'));assert.ok(overview.indexOf('id="detail-location-map"')<overview.indexOf('id="detail-location-roadview"'));
 assert.match(code,/setAttribute\('sandbox','allow-scripts'\)/);assert.doesNotMatch(code,/allow-same-origin/);assert.match(code,/pins:\[pin\]/);
 assert.match(code,/event.source===road.contentWindow&&event.origin==='null'/);assert.match(code,/removeEventListener\('message',receive\)/);assert.match(code,/noopener noreferrer/);assert.match(a,/unmountBuildingMap\(\);unmountDetailLocation\(\);current=data/);assert.match(rv,/JZ_ROADVIEW_STATUS/);
});


test('detail viewers use available content width for responsive side-by-side or stacked layout',async()=>{
 const css=await read('public/style.css');
 assert.match(css,/\.detail-location\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,400px\),1fr\)\);gap:16px/);
 assert.match(css,/\.detail-location \.building-map-host,\.detail-roadview-host\{position:relative;min-width:0;/);
 assert.match(css,/\.detail-location \.building-map-host,\.detail-roadview-host\{height:clamp\(280px,45svh,480px\)\}/);
 assert.doesNotMatch(code,/ResizeObserver|matchMedia/); // CSS reflows without reloading either iframe.
 assert.match(code,/if\(state!=='ready'\)clearTimeout\(mt\)/);
 const list=a.slice(a.indexOf('function mountBuildingMap()'),a.indexOf('async function showBuildings(restore=false)'));
 assert.match(list,/if\(state!=='ready'\)clearTimeout\(timer\)/);
 const wf=await read('.github/workflows/aws-website.yml');assert.match(wf,/Roadview same-origin embedding headers verified/);assert.match(wf,/Roadview embedding headers not verified/);
});

 test('management category labels match desktop without guessing legacy categories',()=>{
 const run=mask=>evalJSON('pinServiceType('+JSON.stringify(mask)+')');
 assert.deepEqual([1,2,3,4,5,6,7,null,0,'3'].map(run),['(청소)','(임대)','(청소,임대)','(위탁)','(위탁)','(위탁)','(위탁)','','','']);
 assert.equal(evalJSON('selectedPin({source:"aws",id:"x",building_name:"test"},[{id:"x",service_mask:3,location:{source:"juso",e:910000,n:1490000}}])').kind,'(청소,임대)');
 assert.match(a,/kind:pinServiceType\(b.service_mask\)/);
 });

test('rental widgets require a confirmed rental or full management type on AWS',()=>{
 const show=(mask,source='aws')=>evalJSON('buildingShowsRent('+JSON.stringify({source,service_mask:mask})+')');
 assert.deepEqual([1,2,3,4,5,6,7,null,0,'3'].map(x=>show(x)),[false,true,true,true,true,true,true,false,false,false]);
 assert.equal(show(undefined,'demo'),true);assert.equal(show(undefined,'pc-test'),false);
 assert.match(a,/else if\(buildingShowsRent\(b\)\)card.append/);
 assert.match(a,/grid.hidden=!rent/);
 assert.match(a,/\['units','reports'\].includes\(el.dataset.tab\)/);
 assert.ok(h.includes('id="rent-chart-panel"'));
});
