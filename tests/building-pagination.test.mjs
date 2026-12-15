import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');const [a,h,c,m]=await Promise.all(['public/app.js','public/index.html','public/style.css','public/map.js'].map(read));
const ctx=vm.createContext({});vm.runInContext(a.slice(a.indexOf('const buildingPageSize='),a.indexOf('function renderBuildingPage(')),ctx);const info=(length,page)=>JSON.parse(vm.runInContext('JSON.stringify(buildingPageInfo(Array.from({length:'+length+'},(_,i)=>i+1),'+page+'))',ctx));
test('five rows per page, fixed first/last and immediate neighbors',()=>{assert.deepEqual(info(75,7),{page:7,total:15,tokens:[1,'…',6,7,8,'…',15],rows:[31,32,33,34,35]});assert.deepEqual(info(75,1).tokens,[1,2,'…',15]);assert.deepEqual(info(75,15).tokens,[1,'…',14,15]);assert.deepEqual(info(75,3).tokens,[1,2,3,4,'…',15]);assert.deepEqual(info(75,13).tokens,[1,'…',12,13,14,15]);assert.deepEqual(info(56,99).rows,[56]);assert.deepEqual(info(0,0).tokens,[1]);assert.deepEqual(info(0,0).rows,[]);assert.deepEqual(info(15,2).tokens,[1,2,3]);});
test('all four navigation buttons and current page styling',()=>{const render=a.slice(a.indexOf('function renderBuildingPage('),a.indexOf('function unmountBuildingMap('));for(const label of ['첫 페이지','이전 페이지','다음 페이지','마지막 페이지'])assert.ok(render.includes(label));assert.match(render,/add\('«',1,/);assert.match(render,/add\('»',page.total,/);assert.match(render,/add\('‹',page.page-1,/);assert.match(render,/add\('›',page.page\+1,/);assert.match(c,/building-page-button\[aria-current=page\]\{font-weight:800/);});
test('map follows list and navigation; page changes do not recreate map',()=>{assert.ok(h.indexOf('id="building-grid"')<h.indexOf('id="building-pagination"'));assert.ok(h.indexOf('id="building-pagination"')<h.indexOf('id="building-map-panel"'));const render=a.slice(a.indexOf('function renderBuildingPage('),a.indexOf('function unmountBuildingMap('));assert.doesNotMatch(render,/mountBuildingMap|iframe/);assert.match(render,/aria-current/);assert.match(c,/building-map-host\{[^}]*height:clamp/);});
test('shared map validates parent and child; sends only authorized pin projection',()=>{assert.match(a,/event\.origin!==location\.origin\|\|event\.source!==frame\.contentWindow/);assert.match(a,/frame\.src='\/map\.html'/);assert.match(m,/postMessage\(\{type:'JZ_MAP_STATUS',state:kind\},location\.origin\)/);assert.match(m,/event\.origin!==location\.origin\|\|event\.source!==window\.parent/);assert.match(a,/pins\.some\(p=>p\.id===event\.data\.id\)/);assert.match(a,/JZ_MAP_PINS/);});

test('building cards and details display AWS service categories without guessing',()=>{
 const context=vm.createContext({});
 vm.runInContext(a.slice(a.indexOf('function buildingServiceLabel('),a.indexOf('function pinServiceType(')),context);
 const label=v=>vm.runInContext('buildingServiceLabel('+JSON.stringify(v)+')',context);
 assert.deepEqual([1,2,3,4,5,6,7,null,0,'3'].map(label),['청소관리','임대관리','청소관리 · 임대관리','위탁관리','위탁관리','위탁관리','위탁관리','관리 유형 미동기화','관리 유형 미동기화','관리 유형 미동기화']);
 assert.match(a,/buildingServiceLabel\(b.service_mask\)/);
 assert.match(a,/buildingServiceLabel\(data.service_mask\)/);
 assert.ok(h.includes('id="building-service"'));
});
