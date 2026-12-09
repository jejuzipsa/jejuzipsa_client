'use strict';
const awsPortalConfig = null; // deployment configuration marker
let awsAccessToken = '';

async function startAwsLogin() {
 const bytes=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 const verifier=bytes(),state=bytes();
 const redirectUri=location.origin+'/';
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
 const challenge=btoa(String.fromCharCode(...digest)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 sessionStorage.setItem('jz-pkce',JSON.stringify({verifier,state,at:Date.now()}));
 const url=new URL('/oauth2/authorize',awsPortalConfig.loginOrigin);
 url.search=new URLSearchParams({response_type:'code',client_id:awsPortalConfig.clientId,redirect_uri:redirectUri,
  scope:'openid aws.cognito.signin.user.admin',state,code_challenge_method:'S256',code_challenge:challenge});
 location.assign(url);
}

async function completeAwsLogin() {
 const params=new URLSearchParams(location.search);
 if(!params.has('code')&&!params.has('error'))return false;
 const pending=JSON.parse(sessionStorage.getItem('jz-pkce')||'null');
 sessionStorage.removeItem('jz-pkce');
 history.replaceState(null,'',location.pathname);
 if(!pending||params.get('state')!==pending.state||Date.now()-pending.at>600000||!params.get('code'))throw Error('로그인 요청을 확인할 수 없습니다. 다시 로그인해 주세요.');
 const endpoint=new URL('/oauth2/token',awsPortalConfig.loginOrigin);
 const body=new URLSearchParams({grant_type:'authorization_code',client_id:awsPortalConfig.clientId,
  code:params.get('code'),redirect_uri:location.origin+'/',code_verifier:pending.verifier});
 const response=await fetch(endpoint,{method:'POST',body,cache:'no-store'});
 if(!response.ok)throw Error('AWS 로그인에 실패했습니다. 다시 로그인해 주세요.');
 const token=await response.json();
 if(typeof token.access_token!=='string')throw Error('AWS 로그인 응답을 확인할 수 없습니다.');
 awsAccessToken=token.access_token;
 return true;
}
const $=s=>document.querySelector(s), won=n=>Number(n).toLocaleString('ko-KR')+'원';
let current=null,account=null,epoch=0,cleanView=null;
function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function tab(name){if(name!=='cleaning')clearCleaningDetail();for(const el of document.querySelectorAll('[data-tab]'))el.setAttribute('aria-pressed',String(el.dataset.tab===name));for(const id of ['overview','units','cleaning','reports'])$('#'+id).hidden=id!==name;}
function drawUnits(){const grid=$('#unit-grid');grid.replaceChildren();if(!current)return;const filter=$('#unit-filter').value;for(const u of current.units){if(filter!=='all'&&u.status!==filter)continue;const el=make('div','unit '+(u.status==='미납'?'bad':u.status==='공실'?'empty':''));el.append(make('strong','',u.number+'호'),make('p','',u.status));if(u.status==='미납')el.append(make('p','','차임 '+won(u.rent_unpaid)),make('p','','관리비 '+won(u.fee_unpaid)));grid.append(el);}}
function renderBuilding(data){current=data;$('#building-list').hidden=true;$('#profile').hidden=true;$('#login').hidden=true;$('#dashboard').hidden=false;$('#building-title').textContent=data.building_name;$('#stamp').textContent=(data.source==='aws'?'AWS 마지막 갱신 ':data.source==='pc-test'?'PC 마지막 수신 ':'예시 기준일 ')+new Date(data.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});const grid=$('#metrics');grid.replaceChildren();for(const [label,v,cls] of [['전체 호실',data.units.length+'호실'],['공실',data.units.filter(u=>u.status==='공실').length+'호실'],['차임 수납',won(data.rent_received)],['관리비 수납',won(data.fee_received)],['차임 미납',won(data.rent_unpaid),'alert'],['관리비 미납',won(data.fee_unpaid),'alert']]){const x=make('div','metric '+(cls||''));x.append(make('span','',label),make('strong','',v));grid.append(x);}const chart=$('#chart');chart.replaceChildren();const max=Math.max(1,...data.monthly);data.monthly.forEach((n,i)=>{const g=make('div','bar-group'),b=make('i');b.style.height=(n/max*130)+'px';b.title=(i+1)+'월 '+n+'만원';g.append(b,make('span','',i+1+'월'));chart.append(g);});$('#unit-filter').value='all';drawUnits();initCleaning(data);const pc=data.source==='pc-test';for(const el of document.querySelectorAll('[data-tab]'))el.hidden=pc&&el.dataset.tab!=='cleaning';$('#clean-source').textContent=data.source==='aws'?'AWS에 저장된 일정입니다.':pc?'PC에서 수신한 테스트 일정 · 실제 고객 자료 아님':'가상 일정입니다. 실제 PC 일정 동기화 및 관리자 완료 처리는 아직 연결되지 않았습니다.';$('#dashboard-note').textContent=data.source==='aws'?'AWS에서 조회한 관리 현황입니다.':pc?'PC 연동 테스트 전용 · 수신 자료는 7일 후 만료됩니다.':'이 화면은 가상 데이터로 구성된 개발용 샘플입니다.';tab(pc?'cleaning':'overview');}
$('#unit-filter').addEventListener('change',drawUnits);document.querySelectorAll('[data-tab]').forEach(el=>el.addEventListener('click',()=>tab(el.dataset.tab)));

const messages={AUTH_STORAGE_NOT_CONFIGURED:'관리자 인증 설정이 아직 완료되지 않았습니다.',AUTH_STORAGE_UNAVAILABLE:'인증 서버에 연결할 수 없습니다.',INVALID_CREDENTIALS:'아이디 또는 비밀번호를 확인해 주세요.',TOO_MANY_ATTEMPTS:'로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.',LOGIN_REQUIRED:'로그인 시간이 만료되었습니다. 다시 로그인해 주세요.',ORIGIN_DENIED:'정식 접속 주소에서 로그인해 주세요.',INVALID_CURRENT_PASSWORD:'현재 비밀번호가 일치하지 않습니다.',PASSWORD_LENGTH:'새 비밀번호는 12~256자로 설정해 주세요.',PASSWORD_UNCHANGED:'기존 비밀번호와 다른 비밀번호를 입력하세요.',PASSWORD_CHANGE_CONFLICT:'계정 상태가 변경되었습니다. 다시 로그인해 주세요.'};
async function request(path,body){
 const options={credentials:'same-origin',cache:'no-store'};
 if(body!==undefined){options.method='POST';options.headers={'Content-Type':'application/json'};options.body=JSON.stringify(body);}
 if(awsPortalConfig){
  if(!awsAccessToken)throw Object.assign(new Error(messages.LOGIN_REQUIRED),{status:401});
  options.credentials='omit';
  options.headers={...options.headers,Authorization:'Bearer '+awsAccessToken};
  path=new URL(path,awsPortalConfig.apiOrigin);
 }
 const res=await fetch(path,options);const data=await res.json();if(!res.ok){const e=new Error(messages[data.error]||'요청을 처리하지 못했습니다.');e.status=res.status;throw e;}return data;
}
function resetLogin(message=''){
 clearCleaningDetail();
 epoch++;account=null;current=null;$('#building-grid').replaceChildren();$('#metrics').replaceChildren();$('#unit-grid').replaceChildren();$('#chart').replaceChildren();$('#clean-list').replaceChildren();$('#clean-days').replaceChildren();$('#clean-summary').textContent='';$('#clean-date').textContent='';$('#clean-month').textContent='';cleanView=null;
 $('#building-list').hidden=true;$('#dashboard').hidden=true;$('#login').hidden=false;$('#header-role').textContent='';$('#header-role').hidden=true;$('#profile-open').hidden=true;$('#profile').hidden=true;$('#password-form').reset();$('#profile-user').textContent='';$('#profile-role').textContent='';$('#profile-error').textContent='';$('#login-form').reset();$('#error').textContent=message;
}
async function showBuildings(){
 clearCleaningDetail();
 const ticket=++epoch;$('#list-error').textContent='';
 try{
  const data=await request('/api/buildings');if(ticket!==epoch)return;
  for(let next=data.next;next;){
   const page=await request('/api/buildings?after='+encodeURIComponent(next));if(ticket!==epoch)return;
   data.buildings.push(...page.buildings);next=page.next;
  }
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
 try{const data=await request('/api/building?id='+encodeURIComponent(id));if(ticket!==epoch)return;$('#mode').textContent=account.roleLabel+(data.building.source==='aws'?'':data.building.source==='pc-test'?' / PC 수신 테스트':' / 가상 데이터');$('#back-buildings').hidden=false;$('#logout').textContent='로그아웃';renderBuilding(data.building);}
 catch(e){if(ticket!==epoch)return;if(e.status===401)resetLogin(e.message);else $('#list-error').textContent=e.message;}
}
$('#login-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');if(btn.disabled)return;btn.disabled=true;$('#error').textContent='';
 if(awsPortalConfig){
  try{await startAwsLogin();}catch{$('#error').textContent='AWS 로그인을 시작할 수 없습니다.';}finally{btn.disabled=false;}
  return;
 }
 const ticket=++epoch;const username=$('#user').value,password=$('#password').value;$('#password').value='';
 try{const data=await request('/api/login',{username,password});if(ticket!==epoch)return;account=data.account;await showBuildings();}
 catch(err){if(ticket===epoch)$('#error').textContent=err.message;}finally{btn.disabled=false;}
});
async function logout(){
 if(awsPortalConfig){
  awsAccessToken='';resetLogin();
  const url=new URL('/logout',awsPortalConfig.loginOrigin);
  url.search=new URLSearchParams({client_id:awsPortalConfig.clientId,logout_uri:location.origin+'/'});
  location.assign(url);return;
 }
 if(!account){resetLogin();return;}
 const ticket=++epoch;
 try{await request('/api/logout',{});if(ticket===epoch)resetLogin();}
 catch(e){if(ticket===epoch)resetLogin('서버 로그아웃 확인에 실패했습니다. 브라우저를 닫기 전 다시 로그인하여 로그아웃해 주세요.');}
}
$('#logout').addEventListener('click',logout);$('#list-logout').addEventListener('click',logout);$('#back-buildings').addEventListener('click',showBuildings);
(async()=>{
 const ticket=epoch;
 try{
  if(awsPortalConfig){
   for(const field of ['user','password']){
    const input=document.getElementById(field);input.hidden=true;input.disabled=true;
    document.querySelector('label[for='+field+']').hidden=true;
   }
   $('#password-form').hidden=true;
   if(!await completeAwsLogin())return;
  }
  const data=await request('/api/session');if(ticket!==epoch)return;account=data.account;await showBuildings();
 }catch(error){if(awsPortalConfig&&ticket===epoch)$('#error').textContent=error.message;}
})();

$('#profile-open').addEventListener('click',async()=>{
 clearCleaningDetail();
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
const cleanWeekdays=['일','월','화','수','목','금','토'];
function dateKey(y,m,d){return String(y).padStart(4,'0')+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
function dateFromKey(key){const [y,m,d]=key.split('-').map(Number);return new Date(Date.UTC(y,m-1,d));}
function keyFromDate(d){return dateKey(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());}
function shiftDay(key,delta){const d=dateFromKey(key);d.setUTCDate(d.getUTCDate()+delta);return keyFromDate(d);}
function dayRange(key,n){return Array.from({length:n},(_,i)=>shiftDay(key,i));}
function monthGrid(y,m){const first=dateKey(y,m,1),offset=dateFromKey(first).getUTCDay(),count=new Date(Date.UTC(y,m+1,0)).getUTCDate();return dayRange(shiftDay(first,-offset),Math.ceil((offset+count)/7)*7);}
function todayKey(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=k=>parts.find(p=>p.type===k)?.value;return dateKey(Number(get('year')),Number(get('month'))-1,Number(get('day')));}
function taskTime(t){return typeof t.scheduled_time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t.scheduled_time)?t.scheduled_time:'';}
function cleanTitle(t){return t.category+(t.room?' · '+t.room+'호':'');}
function orderTasks(a,b){return a.day.localeCompare(b.day)||taskTime(a).localeCompare(taskTime(b))||cleanTitle(a).localeCompare(cleanTitle(b),'ko');}
function clearCleaningDetail(){const dialog=$('#clean-dialog');if(dialog?.open)dialog.close();$('#clean-dialog-content')?.replaceChildren();}
function showTask(t){
 const dialog=$('#clean-dialog'),body=$('#clean-dialog-content');
 body.replaceChildren(make('h3','',cleanTitle(t)),make('p','muted',t.day+' · '+(taskTime(t)||'종일')),make('span','clean-state '+(cleanStatus[t.status]||''),t.status));
 if(t.completed_at)body.append(make('p','muted','완료 '+String(t.completed_at).replace('T',' ').slice(0,16)));
 if(t.memo)body.append(make('p','clean-memo',String(t.memo)));
 if(!dialog.open)dialog.showModal();
}
function initCleaning(data){
 const fallback=todayKey(),snapshot=String(data.updated_at||'').slice(0,10);
 const key=data.source==='pc-test'?fallback:/^\d{4}-\d{2}-\d{2}$/.test(snapshot)?snapshot:fallback;
 const [y,m]=key.split('-').map(Number);
 cleanView={y,m:m-1,day:key,span:4,items:Array.isArray(data.cleaning)?data.cleaning.filter(t=>typeof t.day==='string').slice().sort(orderTasks):[]};
 $('#clean-span').value='4';drawCleaning();
}
function selectCleaningDay(key,scroll=false){if(!cleanView)return;const [y,m]=key.split('-').map(Number);cleanView.y=y;cleanView.m=m-1;cleanView.day=key;drawCleaning();if(scroll)$('#clean-agenda').scrollIntoView({block:'nearest',behavior:'smooth'});}
function moveCleaning(delta){
 if(!cleanView)return;
 const t=new Date(Date.UTC(cleanView.y,cleanView.m+delta,1));selectCleaningDay(keyFromDate(t));
}
function drawCleaning(){
 if(!cleanView)return;
 const {y,m,day,span,items}=cleanView,prefix=dateKey(y,m,1).slice(0,7),today=todayKey();
 const grouped=new Map();
 for(const item of items){if(!grouped.has(item.day))grouped.set(item.day,[]);grouped.get(item.day).push(item);}
 $('#clean-month').textContent=y+'년 '+(m+1)+'월';
 const grid=$('#clean-days');grid.replaceChildren();
 for(const key of monthGrid(y,m)){
  const events=grouped.get(key)||[],d=dateFromKey(key).getUTCDate();
  const cell=make('div','clean-cell'+(key.slice(0,7)!==prefix?' outside':'')+(key===day?' selected':'')+(key===today?' today':''));
  const button=make('button','clean-day');button.type='button';button.setAttribute('aria-pressed',String(day===key));button.setAttribute('aria-label',key+' 청소 '+events.length+'건');
  if(key===today)button.setAttribute('aria-current','date');
  button.append(make('span','clean-number',String(d)));
  const dots=make('span','clean-dots');
  for(const status of Object.keys(cleanStatus))if(events.some(t=>t.status===status)){const dot=make('i','clean-dot '+cleanStatus[status]);dot.setAttribute('aria-hidden','true');dots.append(dot);}
  button.append(dots);button.addEventListener('click',()=>selectCleaningDay(key));cell.append(button);
  const desktop=make('div','clean-cell-tasks');
  for(const t of events.slice(0,events.length>3?2:3)){
   const task=make('button','clean-task '+(cleanStatus[t.status]||''),(t.status==='완료'?'✓ ':t.status==='취소'?'× ':'○ ')+(taskTime(t)?taskTime(t)+' ':'')+cleanTitle(t));
   task.type='button';task.title=[cleanTitle(t),t.day+' · '+(taskTime(t)||'종일'),t.status,t.memo].filter(Boolean).join('\n');
   task.addEventListener('click',()=>showTask(t));desktop.append(task);
  }
  if(events.length>3){const more=make('button','clean-more','+'+(events.length-2)+'개 더보기');more.type='button';more.addEventListener('click',()=>selectCleaningDay(key,true));desktop.append(more);}
  cell.append(desktop);grid.append(cell);
 }
 const dates=dayRange(day,span),shown=dates.flatMap(k=>grouped.get(k)||[]);
 $('#clean-date').textContent=span===1?day:day+' ~ '+dates[dates.length-1];
 $('#clean-summary').textContent='전체 '+shown.length+'건 · 예정 '+shown.filter(t=>t.status==='예정').length+' · 완료 '+shown.filter(t=>t.status==='완료').length+' · 취소 '+shown.filter(t=>t.status==='취소').length;
 const list=$('#clean-list');list.replaceChildren();
 for(const key of dates){
  const date=dateFromKey(key),section=make('section','clean-agenda-day'),heading=make('h4','clean-agenda-heading');
  heading.append(make('strong','',String(date.getUTCDate())),make('span','',String(date.getUTCMonth()+1)+'월 · '+cleanWeekdays[date.getUTCDay()]+'요일'));section.append(heading);
  const group=make('div','clean-agenda-items');
  for(const t of grouped.get(key)||[]){
   const row=make('button','clean-item '+(cleanStatus[t.status]||'')),left=make('span','clean-item-main');row.type='button';
   left.append(make('span','clean-item-date',taskTime(t)||'종일'),make('strong','',cleanTitle(t)));
   if(t.status==='완료'&&t.completed_at)left.append(make('span','muted','완료 '+String(t.completed_at).replace('T',' ').slice(0,16)));
   row.append(left,make('span','clean-state '+(cleanStatus[t.status]||''),t.status));row.addEventListener('click',()=>showTask(t));group.append(row);
  }
  if(!group.childElementCount)group.append(make('p','clean-empty','등록된 업무 없음'));
  section.append(group);list.append(section);
 }
}
$('#clean-prev').addEventListener('click',()=>moveCleaning(-1));
$('#clean-next').addEventListener('click',()=>moveCleaning(1));
$('#clean-all').addEventListener('click',()=>selectCleaningDay(todayKey()));
$('#clean-span').addEventListener('change',()=>{if(cleanView){cleanView.span=Number($('#clean-span').value)||4;drawCleaning();}});
$('#clean-back-days').addEventListener('click',()=>{if(cleanView)selectCleaningDay(shiftDay(cleanView.day,-cleanView.span));});
$('#clean-forward-days').addEventListener('click',()=>{if(cleanView)selectCleaningDay(shiftDay(cleanView.day,cleanView.span));});
$('#clean-dialog-close').addEventListener('click',clearCleaningDetail);
$('#clean-dialog').addEventListener('close',()=>$('#clean-dialog-content').replaceChildren());
