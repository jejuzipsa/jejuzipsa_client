import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const [a,h,css]=await Promise.all(['public/app.js','public/index.html','public/style.css'].map(read));
const code=a.slice(a.indexOf('// C0103:'),a.indexOf('function updateFooterAccount()'));
const ctx=vm.createContext({awsPortalConfig:{},account:{role:'company_admin'},buildingRows:[{id:'b1'}],URL});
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

test('facility calendar shows only facility categories and preserves shared record',()=>{
 const rows=[{kind:'청소'},{kind:'계약'},{kind:'시설·수리'},{kind:'시설 점검'},{kind:'시설 기타'},{kind:'방문·미팅'}];
 const actual=JSON.parse(run('JSON.stringify(workVisible('+JSON.stringify(rows)+',"facility"))'));
 assert.deepEqual(actual,[rows[0],rows[2],rows[3],rows[4]]);
 assert.equal(run('workVisible('+JSON.stringify(rows)+',"all").length'),6);
 assert.match(code,/workVisible\(\[\.\.\.s.cleaning/);
 assert.match(code,/const kinds=s.scope==='facility'\?facilityKinds:workKinds/);
 assert.match(code,/workPath\(s.id\)/);
 assert.ok(h.indexOf('id="facility-calendar"')<h.indexOf('id="facility-board"'));
 assert.ok(h.indexOf('id="facility-board"')<h.indexOf('id="legacy-cleaning"'));
});
test('facility board validation, filter and separate record',()=>{
 const post={id:'test',day:'2026-12-12',kind:'청소',status:'완료',title:'가상',body:'가상 내용',room:'',writer:'synthetic',created:'2026-12-12T00:00:00Z',video:''};
 assert.equal(run('facilityPost('+JSON.stringify(post)+').title'),'가상');
 assert.equal(run('facilityPost('+JSON.stringify({...post,kind:'계약'})+')'),null);
 assert.equal(run('facilityPath("b1")'),'/api/v1/buildings/b1/records/facility-reports');
 assert.equal(run('facilityFiltered('+JSON.stringify({posts:[post],filter:'시설·수리',search:''})+').length'),0);
 assert.equal(run('facilityFiltered('+JSON.stringify({posts:[post],filter:'전체',search:'가상'})+').length'),1);
 assert.match(code,/baseRevision:s.revision,schemaVersion:1,payload:\{posts\}/);
});

test('video accepts only HTTPS YouTube video links',()=>{assert.equal(run('facilityVideo("https://youtu.be/abcdefghijk")'),'https://www.youtube.com/watch?v=abcdefghijk');assert.equal(run('facilityVideo("javascript:alert(1)")'),null);assert.equal(run('facilityVideo("https://youtube.com.evil.test/watch?v=abcdefghijk")'),null);});

test('calendar navigation renders real SVG chevrons and colour-only hover',()=>{
 assert.match(code,/workNavButton\(-1,\(\)=>nav\(-1\),s.mode\)/);
 assert.match(code,/workNavButton\(1,\(\)=>nav\(1\),s.mode\)/);
 const element=tag=>({tag,attributes:{},children:[],setAttribute(k,v){this.attributes[k]=v},append(c){this.children.push(c)},addEventListener(){}});
 ctx.document={createElement:element,createElementNS:(_ns,tag)=>element(tag)};
 ctx.make=(tag,cls,text)=>{const e=element(tag);e.className=cls;e.textContent=text;return e;};
 for(const [direction,label,d] of [[-1,'이전 주','M15 5 L8 12 L15 19'],[1,'다음 주','M9 5 L16 12 L9 19']]){
  const b=run('workNavButton('+direction+',()=>{},"week")');
  assert.equal(b.attributes['aria-label'],label);
  assert.equal(b.children[0].tag,'svg');
  assert.equal(b.children[0].attributes.stroke,'currentColor');
  assert.equal(b.children[0].children[0].attributes.d,d);
 }
 assert.match(css,/button\.calendar-nav-arrow:hover:not\(:disabled\)[^{}]*\{[^}]*background:transparent;box-shadow:none/);
 for(const id of ['clean-prev','clean-next','clean-back-days','clean-forward-days'])assert.match(h,new RegExp('class="calendar-nav-arrow calendar-nav-(prev|next)" id="'+id+'" aria-label="[^"]+"><svg'));
});

test('report title follows chosen date and does not duplicate its prefix; optional location survives',()=>{
 assert.equal(run("facilityTitle('2026-12-15','','가상건물','계단','청소','완료')"),'26.12.15 가상건물 계단 청소 완료');
 assert.equal(run("facilityTitle('2026-12-15','25.01.01 수리 의견','가상','계단','시설·수리','완료')"),'26.12.15 수리 의견');
 const row={id:'test',day:'2026-12-15',kind:'청소',status:'완료',title:'가상',body:'내용',room:'',location:'옥상',writer:'test',created:'2026-12-15T00:00:00Z',video:''};
 assert.equal(run('facilityPost('+JSON.stringify(row)+').location'),'옥상');
 assert.equal(run('facilityDisplayTitle('+JSON.stringify({...row,title:'26.12.15 가상'})+')'),'26.12.15 가상');
 assert.match(code,/body.addEventListener\('focus',\(\)=>fillTitle\(\)\)/);
 assert.match(css,/\.compose-date\{width:175px\}/);
});

test('YouTube button toggles empty attachment and confirms removal of a nonempty URL',()=>{
 const toggle=(open,value,confirm)=>JSON.parse(run('JSON.stringify(toggleFacilityVideo('+JSON.stringify(open)+','+JSON.stringify(value)+',()=>'+confirm+'))'));
 const url='https://youtu.be/abcdefghijk';
 assert.deepEqual(toggle(false,'',false),{open:true,value:''});
 assert.deepEqual(toggle(true,'',false),{open:false,value:''});
 assert.deepEqual(toggle(true,'   ',false),{open:false,value:''});
 assert.deepEqual(toggle(true,url,false),{open:true,value:url});
 assert.deepEqual(toggle(true,url,true),{open:false,value:''});
 assert.match(code,/draft.videoOpen=next.open;video.value=next.value/);
 assert.match(code,/youtube.setAttribute\('aria-pressed',String\(next.open\)\)/);
});

test('facility work weekday and original creation date are independent in KST',()=>{
 assert.equal(run("facilityWorkDate('2026-12-15')"),'2026-12-15(화)');
 assert.equal(run("facilityWorkDate('2026-12-16')"),'2026-12-16(수)');
 assert.equal(run("facilityWorkDate('2027-01-01')"),'2027-01-01(금)');
 assert.equal(run("facilityWriterDate({writer:'synthetic',day:'2026-12-15',created:'2026-12-15T15:00:00Z'})"),'synthetic (2026-12-16)');
 assert.equal(run("facilityWriterDate({writer:'synthetic',created:'2026-12-15T14:59:59Z'})"),'synthetic (2026-12-15)');
 assert.equal(run("facilityWriterDate({writer:'synthetic',created:'invalid'})"),'synthetic');
 assert.match(code,/facilityWorkDate\(post.day\)/);assert.match(code,/facilityWriterDate\(post\)/);
});

test('facility board cache is session object scoped and editing requires server editable IDs',()=>{
 assert.match(code,/const facilityCaches=new WeakMap\(\)/);
 assert.match(code,/Date.now\(\)-cached.at<15000/);
 assert.match(code,/s.editableIds.includes\(p.id\)/);
 assert.match(code,/draft.edit\?draft.created:new Date/);
 assert.match(code,/JSON.stringify\(original\)!==draft.original/);
});

test('web recurrence matches PC finite month-end and consecutive days',()=>{
 assert.equal(run("workPatternDates('2027-01-31','repeat','',1,[0,1,2,3,4,5,6]).length"),28);
 assert.equal(run("workPatternDates('2026-12-30','range','2027-01-02',1,[]).length"),4);
 assert.equal(run("workPatternDates('2026-12-15','repeat','',1,[1,3,5]).length"),13);
 assert.equal(run("workMonths('2026-12-31','week').join(',')"),'2026-12,2027-01');
 assert.match(code,/baseRevision:0,schemaVersion:1,payload/);
});

test('report photo IDs and local compression are wired without embedding images',()=>{
 assert.equal(run("facilityPhotoList(['"+"a".repeat(32)+"'])"),true);
 assert.equal(run("facilityPhotoList(['https://example.com/file'])"),false);
 assert.match(code,/camera.setAttribute\('capture','environment'\)/);
 assert.match(code,/make\(2048,420000,768000/);assert.match(code,/make\(480,45000,61440/);
 assert.match(code,/uploadReportPhotos\(s,s.editor\)/);
});
