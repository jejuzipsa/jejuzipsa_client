import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const [a,h,css]=await Promise.all(['public/app.js','public/index.html','public/style.css'].map(read));
const code=a.slice(a.indexOf('// C0103:'),a.indexOf('function updateFooterAccount()'));
const ctx=vm.createContext({awsPortalConfig:{},account:{role:'company_admin'},buildingRows:[{id:'b1'}]});
vm.runInContext(a.slice(a.indexOf('function dateKey('),a.indexOf('function clearCleaningDetail()'))+code,ctx);
const run=s=>vm.runInContext(s,ctx);
test('compact week and month preserve selected date, including year boundaries',()=>{
 assert.equal(run("workDays('2026-12-31','week').join(',')"),'2026-12-27,2026-12-28,2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-02');
 assert.equal(run("workDays('2026-05-15','month').length"),42);
 assert.equal(run("workShift('2026-12-31','month',1)"),'2027-01-01');
 assert.equal(run("workDayValid('2026-02-30')"),false);
 assert.equal(run("workDayValid('2028-02-29')"),true);
});
test('admin only and valid saved events',()=>{
 assert.equal(run("workAllowed({id:'b1',source:'aws'})"),true);
 assert.equal(run("workAllowed({id:'b2',source:'aws'})"),false);
 assert.equal(run("account.role='owner';workAllowed({id:'b1',source:'aws'})"),false);
 assert.equal(run("account.role='sub_admin';workAllowed({id:'b1',source:'aws'})"),false);
 assert.equal(run("account.role='company_admin';workAllowed({id:'b1',source:'demo'})"),false);
 const row={id:'event1',day:'2026-12-11',title:'test',kind:'청소',status:'예정',time:'',memo:''};
 assert.equal(run('workRow('+JSON.stringify(row)+').title'),'test');
 assert.equal(run('workRow('+JSON.stringify({...row,time:'25:00'})+')'),null);
 assert.throws(()=>run('workRecord('+JSON.stringify({schemaVersion:1,revision:1,payload:{events:[row,row]}})+')'));
});
test('inline layout, existing API revision protection, no browser persistence',()=>{
 assert.ok(h.indexOf('id="metrics"')<h.indexOf('id="work-calendar"'));assert.ok(h.indexOf('id="work-calendar"')<h.indexOf('id="detail-location-map"'));
 assert.match(css,/\.work-grid\{display:grid;grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/);
 assert.match(code,/baseRevision:s.revision/);assert.match(code,/'PUT'/);assert.match(code,/RECORD_NOT_FOUND/);assert.doesNotMatch(code,/localStorage|sessionStorage|innerHTML|showModal|window\.open/);
 assert.match(a,/function unmountDetailLocation\(\)\{\s*unmountWorkCalendar\(\)/);
});

test('empty date cell also opens inline creation',()=>{assert.match(code,/event.target===cell\)openWorkEditor\(s,day\)/);});
