'use strict';
const $=s=>document.querySelector(s), won=n=>Number(n).toLocaleString('ko-KR')+'원';
let current=null,account=null,epoch=0,cleanView=null;
function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function tab(name){for(const el of document.querySelectorAll('[data-tab]'))el.setAttribute('aria-pressed',String(el.dataset.tab===name));for(const id of ['overview','units','cleaning','reports'])$('#'+id).hidden=id!==name;}
function drawUnits(){const grid=$('#unit-grid');grid.replaceChildren();if(!current)return;const filter=$('#unit-filter').value;for(const u of current.units){if(filter!=='all'&&u.status!==filter)continue;const el=make('div','unit '+(u.status==='미납'?'bad':u.status==='공실'?'empty':''));el.append(make('strong','',u.number+'호'),make('p','',u.status));if(u.status==='미납')el.append(make('p','','차임 '+won(u.rent_unpaid)),make('p','','관리비 '+won(u.fee_unpaid)));grid.append(el);}}
function renderBuilding(data){current=data;$('#building-list').hidden=true;$('#profile').hidden=true;$('#login').hidden=true;$('#dashboard').hidden=false;$('#building-title').textContent=data.building_name;$('#stamp').textContent=(data.source==='pc-test'?'PC 마지막 수신 ':'예시 기준일 ')+new Date(data.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});const grid=$('#metrics');grid.replaceChildren();for(const [label,v,cls] of [['전체 호실',data.units.length+'호실'],['공실',data.units.filter(u=>u.status==='공실').length+'호실'],['차임 수납',won(data.rent_received)],['관리비 수납',won(data.fee_received)],['차임 미납',won(data.rent_unpaid),'alert'],['관리비 미납',won(data.fee_unpaid),'alert']]){const x=make('div','metric '+(cls||''));x.append(make('span','',label),make('strong','',v));grid.append(x);}const chart=$('#chart');chart.replaceChildren();const max=Math.max(1,...data.monthly);data.monthly.forEach((n,i)=>{const g=make('div','bar-group'),b=make('i');b.style.height=(n/max*130)+'px';b.title=(i+1)+'월 '+n+'만원';g.append(b,make('span','',i+1+'월'));chart.append(g);});$('#unit-filter').value='all';drawUnits();initCleaning(data);const pc=data.source==='pc-test';for(const el of document.querySelectorAll('[data-tab]'))el.hidden=pc&&el.dataset.tab!=='cleaning';$('#clean-source').textContent=pc?'PC에서 수신한 테스트 일정 · 실제 고객 자료 아님':'가상 일정입니다. 실제 PC 일정 동기화 및 관리자 완료 처리는 아직 연결되지 않았습니다.';$('#dashboard-note').textContent=pc?'PC 연동 테스트 전용 · 수신 자료는 7일 후 만료됩니다.':'이 화면은 가상 데이터로 구성된 개발용 샘플입니다.';tab(pc?'cleaning':'overview');}
$('#unit-filter').addEventListener('change',drawUnits);document.querySelectorAll('[data-tab]').forEach(el=>el.addEventListener('click',()=>tab(el.dataset.tab)));

const messages={AUTH_STORAGE_NOT_CONFIGURED:'관리자 인증 설정이 아직 완료되지 않았습니다.',AUTH_STORAGE_UNAVAILABLE:'인증 서버에 연결할 수 없습니다.',INVALID_CREDENTIALS:'아이디 또는 비밀번호를 확인해 주세요.',TOO_MANY_ATTEMPTS:'로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.',LOGIN_REQUIRED:'로그인 시간이 만료되었습니다. 다시 로그인해 주세요.',ORIGIN_DENIED:'정식 접속 주소에서 로그인해 주세요.',INVALID_CURRENT_PASSWORD:'현재 비밀번호가 일치하지 않습니다.',PASSWORD_LENGTH:'새 비밀번호는 12~256자로 설정해 주세요.',PASSWORD_UNCHANGED:'기존 비밀번호와 다른 비밀번호를 입력하세요.',PASSWORD_CHANGE_CONFLICT:'계정 상태가 변경되었습니다. 다시 로그인해 주세요.'};
async function request(path,body){
 const options={credentials:'same-origin',cache:'no-store'};
 if(body!==undefined){options.method='POST';options.headers={'Content-Type':'application/json'};options.body=JSON.stringify(body);}
 const res=await fetch(path,options);const data=await res.json();if(!res.ok){const e=new Error(messages[data.error]||'요청을 처리하지 못했습니다.');e.status=res.status;throw e;}return data;
}
function resetLogin(message=''){
 epoch++;account=null;current=null;$('#building-grid').replaceChildren();$('#metrics').replaceChildren();$('#unit-grid').replaceChildren();$('#chart').replaceChildren();$('#clean-list').replaceChildren();$('#clean-days').replaceChildren();$('#clean-summary').textContent='';$('#clean-date').textContent='';$('#clean-month').textContent='';cleanView=null;
 $('#building-list').hidden=true;$('#dashboard').hidden=true;$('#login').hidden=false;$('#header-role').textContent='';$('#header-role').hidden=true;$('#profile-open').hidden=true;$('#profile').hidden=true;$('#password-form').reset();$('#profile-user').textContent='';$('#profile-role').textContent='';$('#profile-error').textContent='';$('#login-form').reset();$('#error').textContent=message;
}
async function showBuildings(){
 const ticket=++epoch;$('#list-error').textContent='';
 try{
  const data=await request('/api/buildings');if(ticket!==epoch)return;
  account=data.account;current=null;cleanView=null;$('#clean-list').replaceChildren();$('#clean-days').replaceChildren();$('#header-role').textContent=account.roleLabel;$('#header-role').hidden=false;$('#profile-open').hidden=false;$('#profile').hidden=true;$('#password-form').reset();$('#list-role').textContent=account.roleLabel;
  $('#login').hidden=true;$('#dashboard').hidden=true;$('#building-list').hidden=false;
  const grid=$('#building-grid');grid.replaceChildren();
  for(const b of data.buildings){
   const card=make('button','building-card');card.type='button';
   card.append(make('strong','',b.building_name));if(b.source==='pc-test'){card.append(make('span','pc-sync-label','PC 수신 확인 · 청소 '+b.cleaning_count+'건'),make('span','','마지막 수신 '+new Date(b.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})));}else card.append(make('span','','전체 '+b.total_units+'호실 · 공실 '+b.vacant_units+'호실'),make('span','building-unpaid','미납 '+won(b.unpaid)));card.append(make('span','building-link','관리 현황 보기 →'));
   card.addEventListener('click',()=>openBuilding(b.id));grid.append(card);
  }
  if(!data.buildings.length)grid.append(make('p','muted','등록된 건물이 없습니다.'));
 }catch(e){if(ticket!==epoch)return;resetLogin(e.message);}
}
async function openBuilding(id){
 const ticket=++epoch;$('#list-error').textContent='';
 try{const data=await request('/api/building?id='+encodeURIComponent(id));if(ticket!==epoch)return;$('#mode').textContent=account.roleLabel+(data.building.source==='pc-test'?' / PC 수신 테스트':' / 가상 데이터');$('#back-buildings').hidden=false;$('#logout').textContent='로그아웃';renderBuilding(data.building);}
 catch(e){if(ticket!==epoch)return;if(e.status===401)resetLogin(e.message);else $('#list-error').textContent=e.message;}
}
$('#login-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');if(btn.disabled)return;btn.disabled=true;$('#error').textContent='';
 const ticket=++epoch;const username=$('#user').value,password=$('#password').value;$('#password').value='';
 try{const data=await request('/api/login',{username,password});if(ticket!==epoch)return;account=data.account;await showBuildings();}
 catch(err){if(ticket===epoch)$('#error').textContent=err.message;}finally{btn.disabled=false;}
});
async function logout(){
 if(!account){resetLogin();return;}
 const ticket=++epoch;
 try{await request('/api/logout',{});if(ticket===epoch)resetLogin();}
 catch(e){if(ticket===epoch)resetLogin('서버 로그아웃 확인에 실패했습니다. 브라우저를 닫기 전 다시 로그인하여 로그아웃해 주세요.');}
}
$('#logout').addEventListener('click',logout);$('#list-logout').addEventListener('click',logout);$('#back-buildings').addEventListener('click',showBuildings);
(async()=>{const ticket=epoch;try{const data=await request('/api/session');if(ticket!==epoch)return;account=data.account;await showBuildings();}catch{}})();

$('#profile-open').addEventListener('click',async()=>{
 const ticket=++epoch;
 try{const data=await request('/api/session');if(ticket!==epoch)return;account=data.account;$('#profile-user').textContent=account.username;$('#profile-role').textContent=account.roleLabel;$('#password-form').reset();$('#profile-error').textContent='';$('#building-list').hidden=true;$('#dashboard').hidden=true;$('#profile').hidden=false;}
 catch(e){if(ticket===epoch)resetLogin(e.message);}
});
$('#profile-back').addEventListener('click',showBuildings);
$('#password-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');if(btn.disabled)return;
 const currentPassword=$('#current-password').value,newPassword=$('#new-password').value,confirm=$('#confirm-password').value;
 if(newPassword!==confirm){$('#profile-error').textContent='새 비밀번호 확인이 일치하지 않습니다.';return;}
 if(newPassword===currentPassword){$('#profile-error').textContent=messages.PASSWORD_UNCHANGED;return;}
 btn.disabled=true;$('#profile-error').textContent='';e.currentTarget.reset();const ticket=++epoch;
 try{await request('/api/change-password',{currentPassword,newPassword});resetLogin('비밀번호를 변경했습니다. 새 비밀번호로 로그인하세요.');}
 catch(err){if(ticket===epoch){if(err.status===401||err.status===409)resetLogin(err.message);else $('#profile-error').textContent=err.message;}}
 finally{btn.disabled=false;}
});


// Calendar is a read-only view of the authenticated building response.
const cleanStatus={예정:'planned',완료:'completed',취소:'canceled'};
function dateKey(y,m,d){return String(y).padStart(4,'0')+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
function initCleaning(data){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const part=k=>today.find(x=>x.type===k)?.value;
 const fallback=dateKey(Number(part('year')),Number(part('month'))-1,Number(part('day')));
 const snapshotDate=String(data.updated_at||'').slice(0,10);
 const key=/^\d{4}-\d{2}-\d{2}$/.test(snapshotDate)?snapshotDate:fallback;
 const [y,m]=key.split('-').map(Number);
 cleanView={y,m:m-1,day:null,items:Array.isArray(data.cleaning)?data.cleaning:[]};
 drawCleaning();
}
function moveCleaning(delta){
 if(!cleanView)return;
 const t=new Date(Date.UTC(cleanView.y,cleanView.m+delta,1));
 cleanView.y=t.getUTCFullYear();cleanView.m=t.getUTCMonth();cleanView.day=null;drawCleaning();
}
function drawCleaning(){
 if(!cleanView)return;
 const {y,m,day,items}=cleanView,prefix=dateKey(y,m,1).slice(0,7);
 const monthItems=items.filter(t=>typeof t.day==='string'&&t.day.slice(0,7)===prefix);
 $('#clean-month').textContent=y+'년 '+(m+1)+'월';
 const grid=$('#clean-days');grid.replaceChildren();
 const first=new Date(Date.UTC(y,m,1)).getUTCDay(),count=new Date(Date.UTC(y,m+1,0)).getUTCDate();
 for(let i=0;i<first;i++)grid.append(make('span','clean-blank'));
 for(let d=1;d<=count;d++){
  const key=dateKey(y,m,d),events=monthItems.filter(t=>t.day===key),button=make('button','clean-day');
  button.type='button';button.setAttribute('aria-pressed',String(day===key));button.setAttribute('aria-label',key+' 청소 '+events.length+'건');
  button.append(make('span','',String(d)));
  const dots=make('span','clean-dots');
  for(const status of Object.keys(cleanStatus))if(events.some(t=>t.status===status)){const dot=make('i','clean-dot '+cleanStatus[status]);dot.setAttribute('aria-hidden','true');dots.append(dot);}
  button.append(dots);button.addEventListener('click',()=>{cleanView.day=key;drawCleaning();});grid.append(button);
 }
 $('#clean-date').textContent=day?day+' 일정':(m+1)+'월 전체 일정';
 const shown=(day?monthItems.filter(t=>t.day===day):monthItems).slice().sort((a,b)=>a.day.localeCompare(b.day)||a.category.localeCompare(b.category));
 $('#clean-summary').textContent='전체 '+shown.length+'건 · 예정 '+shown.filter(t=>t.status==='예정').length+' · 완료 '+shown.filter(t=>t.status==='완료').length+' · 취소 '+shown.filter(t=>t.status==='취소').length;
 const list=$('#clean-list');list.replaceChildren();
 for(const t of shown){
  const row=make('div','clean-item'),left=make('div','clean-item-main');
  left.append(make('span','clean-item-date',t.day),make('strong','',t.category+(t.room?' · '+t.room+'호':'')));
  if(t.status==='완료'&&t.completed_at)left.append(make('span','muted','완료 '+t.completed_at.replace('T',' ').slice(0,16)));
  row.append(left,make('span','clean-state '+(cleanStatus[t.status]||''),t.status));list.append(row);
 }
 if(!shown.length)list.append(make('p','clean-empty','등록된 청소 일정이 없습니다.'));
}
$('#clean-prev').addEventListener('click',()=>moveCleaning(-1));$('#clean-next').addEventListener('click',()=>moveCleaning(1));
$('#clean-all').addEventListener('click',()=>{if(cleanView){cleanView.day=null;drawCleaning();}});
