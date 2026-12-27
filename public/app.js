'use strict';
const awsPortalConfig = null; // deployment configuration marker
let awsAccessToken = '';

const cognitoEndpoint='https://cognito-idp.ap-southeast-2.amazonaws.com/';
// C0075/C0076: navigation intent only; every account role is still verified by the server.
const siteAdminEntry=typeof location!=='undefined'&&new URLSearchParams(location.search).get('site-admin')==='1';
const hostedAdminEntry=siteAdminEntry&&new URLSearchParams(location.search).get('hosted')==='1';
let hostedAdminIntent=false;
let directSession=null,directRefreshToken='',authMode='',authBusy=false;

let rememberedSession=false,refreshPending=null,sessionVersion=0,sessionFeatures=null,lastSessionCheck=0;
const rememberMarker='jz-session-present';
function setRememberMarker(value){try{if(value)localStorage.setItem(rememberMarker,'1');else localStorage.removeItem(rememberMarker);}catch{}}
function hasRememberMarker(){try{return localStorage.getItem(rememberMarker)==='1';}catch{return false;}}
function readToken(token){try{return JSON.parse(atob(token.split('.')[1].replaceAll('-','+').replaceAll('_','/')));}catch{return null;}}
function tokenExpiry(token){return Number(readToken(token)?.exp)*1000||0;}
function sameSession(oldToken,newToken){
 const a=readToken(oldToken),b=readToken(newToken);
 return !!a&&!!b&&a.sub===b.sub&&a.auth_time===b.auth_time&&!!a.origin_jti&&a.origin_jti===b.origin_jti;
}
async function sessionPost(action,body={},authenticated=false){
 const headers={'Content-Type':'application/json'};
 if(authenticated)headers.Authorization='Bearer '+awsAccessToken;
 const r=await fetch('/api/session/'+action,{method:'POST',headers,body:JSON.stringify(body),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 let data;try{data=await r.json();}catch{throw Error('세션 서버에 연결할 수 없습니다.');}
 if(!r.ok)throw Object.assign(Error(data.error==='SESSION_REVOKED'?'로그인 세션이 종료되었습니다. 다시 로그인해 주세요.':'로그인 세션을 확인할 수 없습니다.'),{status:r.status,code:data.error});
 return data;
}
async function rememberCurrentSession(){
 if(!sessionFeatures?.persistent||!directRefreshToken)return;
 try{
  const result=await sessionPost('persist',{refreshToken:directRefreshToken,hosted:authMode==='hosted'},true);
  if(result.remembered){rememberedSession=true;setRememberMarker(true);directRefreshToken='';}
 }catch(error){if(error.code==='SESSION_REVOKED')throw error;}
}
async function restoreRememberedSession(){
 if(!hasRememberMarker())return false;
 try{
  const data=await sessionPost('restore');
  if(typeof data.accessToken!=='string')throw Error('세션 확인 실패');
  awsAccessToken=data.accessToken;rememberedSession=true;authMode=data.hosted?'hosted':'direct';return true;
 }catch(error){
  if(error.status===401||error.status===403){setRememberMarker(false);return false;}
  throw error;
 }
}
async function refreshAccessToken(){
 if(refreshPending)return refreshPending;
 const version=sessionVersion,previous=awsAccessToken;
 refreshPending=(async()=>{
  let token;
  if(rememberedSession){const result=await sessionPost('restore');token=result.accessToken;}
  else if(directRefreshToken){
   if(authMode==='hosted'){
    const r=await fetch(new URL('/oauth2/token',awsPortalConfig.loginOrigin),{method:'POST',body:new URLSearchParams({grant_type:'refresh_token',client_id:awsPortalConfig.clientId,refresh_token:directRefreshToken}),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});
    const result=await r.json();
    if(!r.ok)throw Object.assign(Error('로그인 갱신에 실패했습니다.'),{status:result.error==='invalid_grant'?401:503});
    token=result.access_token;
   }else{
    const result=await cognitoCall('InitiateAuth',{AuthFlow:'REFRESH_TOKEN_AUTH',ClientId:awsPortalConfig.clientId,AuthParameters:{REFRESH_TOKEN:directRefreshToken}}).catch(e=>{if(e.code==='NotAuthorizedException')e.status=401;throw e;});
    token=result.AuthenticationResult?.AccessToken;
   }
  }
  if(typeof token!=='string'||version!==sessionVersion||!sameSession(previous,token))throw Object.assign(Error('로그인 계정이 변경되었거나 세션이 만료되었습니다. 다시 로그인해 주세요.'),{status:401});
  awsAccessToken=token;
 })().finally(()=>{refreshPending=null;});
 return refreshPending;
}
function forgetSession(preserveMarker=false){++sessionVersion;rememberedSession=false;sessionFeatures=null;lastSessionCheck=0;if(!preserveMarker)setRememberMarker(false);}
async function checkActiveSession(){
 if(!awsPortalConfig||!account||!awsAccessToken||document.hidden||Date.now()-lastSessionCheck<60000)return;
 lastSessionCheck=Date.now();
 try{
  const data=await request('/api/session');
  if(data.account.role!==account?.role)resetLogin('계정 권한이 변경되었습니다. 다시 로그인해 주세요.');
 }catch(error){if(error.status===401||error.status===403)resetLogin(error.message);}
}

function validNewPassword(p){return typeof p==='string'&&p.length>=8&&p.length<=256&&!/\s/.test(p)&&/[A-Za-z]/.test(p)&&/\d/.test(p)&&/[!-/:-@[-\x60{-~]/.test(p);}
function cognitoMessage(code){
 const messages={NotAuthorizedException:'아이디 또는 비밀번호를 확인해 주세요.',UserNotFoundException:'아이디 또는 비밀번호를 확인해 주세요.',PasswordResetRequiredException:'비밀번호 재설정이 필요합니다. 관리인에게 문의해 주세요.',UserNotConfirmedException:'계정 활성화가 필요합니다. 관리인에게 문의해 주세요.',InvalidPasswordException:'비밀번호는 8자 이상이며 영문, 숫자, 특수문자를 포함해야 합니다.',CodeMismatchException:'인증번호를 확인해 주세요.',EnableSoftwareTokenMFAException:'인증번호를 확인해 주세요.',ExpiredCodeException:'인증 시간이 만료되었습니다. 다시 로그인해 주세요.',TooManyRequestsException:'요청이 많습니다. 잠시 후 다시 시도해 주세요.',LimitExceededException:'요청이 많습니다. 잠시 후 다시 시도해 주세요.'};
 return messages[code]||'로그인 요청을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.';
}
async function cognitoCall(operation,body){
 let response;
 try{response=await fetch(cognitoEndpoint,{method:'POST',headers:{'Content-Type':'application/x-amz-json-1.1','X-Amz-Target':'AWSCognitoIdentityProviderService.'+operation},body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error'});}
 catch{throw Error('일반 로그인 인증 서버에 연결할 수 없습니다. 연결 설정을 확인해 주세요.');}
 let data;try{data=await response.json();}catch{throw Error('인증 서버 응답을 확인할 수 없습니다.');}
 if(!response.ok){const code=String(data.__type||'').split('#').pop();throw Object.assign(Error(cognitoMessage(code)),{code});}
 return data;
}
function clearDirectChallenge(){
 directSession=null;
 const form=$('#auth-challenge');form.reset();form.hidden=true;
 $('#auth-key').textContent='';$('#auth-key-box').hidden=true;$('#auth-error').textContent='';
 $('#login-form').hidden=false;
}
function showDirectChallenge(kind,secret=''){
 const password=kind==='NEW_PASSWORD_REQUIRED';
 $('#login-form').hidden=true;$('#auth-challenge').hidden=false;
 $('#auth-title').textContent=password?'새 비밀번호 설정':kind==='MFA_SETUP'?'OTP 최초 등록':'OTP 인증';
 $('#auth-help').textContent=password?'임시 비밀번호를 변경해 주세요.':kind==='MFA_SETUP'?'인증 앱에서 시간 기반 계정을 추가하고 아래 설정 키를 직접 입력한 뒤 6자리 코드를 입력하세요.':'인증 앱에 표시되는 6자리 코드를 입력하세요.';
 $('#auth-new-password').hidden=!password;$('#auth-new-password').disabled=!password;$('#auth-new-password').required=password;
 $('#auth-confirm-password').hidden=!password;$('#auth-confirm-password').disabled=!password;$('#auth-confirm-password').required=password;
 $('#auth-new-label').hidden=!password;$('#auth-confirm-label').hidden=!password;
 $('#auth-otp').hidden=password;$('#auth-otp').disabled=password;$('#auth-otp').required=!password;$('#auth-otp-label').hidden=password;
 $('#auth-key-box').hidden=!secret;$('#auth-key').textContent=secret;
 $('#auth-error').textContent='';
 (password?$('#auth-new-password'):$('#auth-otp')).focus();
}
async function acceptDirectResult(result,username){
 if(result.AuthenticationResult?.AccessToken){
  const token=result.AuthenticationResult.AccessToken;
  awsAccessToken=token;directRefreshToken=result.AuthenticationResult.RefreshToken||'';authMode='direct';
  clearDirectChallenge();
  // Verify account membership through the authenticated API, not user-selected role.
  try{const data=await request('/api/session');account=data.account;if(siteAdminEntry&&account.role!=='site_admin'){resetLogin('사이트 관리자 계정으로 로그인해 주세요.',true);return;}sessionFeatures=data.sessionFeatures||null;await rememberCurrentSession();if(account.role==='site_admin')await showOperations();else await showBuildings();}
  catch(error){awsAccessToken='';directRefreshToken='';authMode='';resetLogin(error.message);}
  return;
 }
 const kind=result.ChallengeName;
 if(typeof result.Session!=='string'||!['NEW_PASSWORD_REQUIRED','SOFTWARE_TOKEN_MFA','MFA_SETUP'].includes(kind))throw Error('이 계정의 인증 절차를 확인할 수 없습니다. 관리인에게 문의해 주세요.');
 const canonical=result.ChallengeParameters?.USER_ID_FOR_SRP||result.ChallengeParameters?.USERNAME||username;
 directSession={kind,username:canonical,session:result.Session};
 if(kind==='MFA_SETUP'){
  const setup=await cognitoCall('AssociateSoftwareToken',{Session:result.Session});
  if(!setup.Session||!setup.SecretCode)throw Error('OTP 설정을 시작할 수 없습니다.');
  directSession.session=setup.Session;showDirectChallenge(kind,setup.SecretCode);
 }else showDirectChallenge(kind);
}
async function beginDirectLogin(username,password){
 clearDirectChallenge();
 const result=await cognitoCall('InitiateAuth',{AuthFlow:'USER_PASSWORD_AUTH',ClientId:awsPortalConfig.clientId,AuthParameters:{USERNAME:username,PASSWORD:password}});
 await acceptDirectResult(result,username);
}
async function continueDirectLogin(){
 if(!directSession)throw Error('로그인 요청이 만료되었습니다.');
 const {kind,username,session}=directSession;
 let result;
 if(kind==='NEW_PASSWORD_REQUIRED'){
  const password=$('#auth-new-password').value,confirm=$('#auth-confirm-password').value;
  $('#auth-new-password').value='';$('#auth-confirm-password').value='';
  if(password!==confirm)throw Error('새 비밀번호 확인이 일치하지 않습니다.');
  if(!validNewPassword(password))throw Error('비밀번호는 8자 이상, 영문·숫자·특수문자를 포함하고 공백은 없어야 합니다.');
  result=await cognitoCall('RespondToAuthChallenge',{ClientId:awsPortalConfig.clientId,ChallengeName:kind,Session:session,ChallengeResponses:{USERNAME:username,NEW_PASSWORD:password}});
 }else{
  const code=$('#auth-otp').value.trim();$('#auth-otp').value='';
  if(!/^\d{6}$/.test(code))throw Error('6자리 인증번호를 입력해 주세요.');
  if(kind==='MFA_SETUP'){
   const verified=await cognitoCall('VerifySoftwareToken',{Session:session,UserCode:code});
   if(verified.Status!=='SUCCESS'||!verified.Session)throw Error('OTP 등록을 확인하지 못했습니다.');
   result=await cognitoCall('RespondToAuthChallenge',{ClientId:awsPortalConfig.clientId,ChallengeName:'MFA_SETUP',Session:verified.Session,ChallengeResponses:{USERNAME:username}});
  }else result=await cognitoCall('RespondToAuthChallenge',{ClientId:awsPortalConfig.clientId,ChallengeName:kind,Session:session,ChallengeResponses:{USERNAME:username,SOFTWARE_TOKEN_MFA_CODE:code}});
 }
 await acceptDirectResult(result,username);
}

async function startAwsLogin(adminOnly=false) {
 const bytes=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 const verifier=bytes(),state=bytes();
 const redirectUri=location.origin+'/';
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
 const challenge=btoa(String.fromCharCode(...digest)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 sessionStorage.setItem('jz-pkce',JSON.stringify({verifier,state,at:Date.now(),adminOnly}));
 const url=new URL('/oauth2/authorize',awsPortalConfig.loginOrigin);
 url.search=new URLSearchParams({response_type:'code',client_id:awsPortalConfig.clientId,redirect_uri:redirectUri,
  scope:'openid aws.cognito.signin.user.admin',state,code_challenge_method:'S256',code_challenge:challenge});
 location.assign(url);
}

async function launchHostedAdmin(){
 // Consume the launch flag before navigating so browser Back/reload cannot automatically restart OAuth.
 history.replaceState(null,'','/?site-admin=1');
 $('#auth-loading').hidden=false;$('#login').hidden=true;
 $('#auth-loading-title').textContent='사이트 관리자 로그인 연결 중';
 $('#auth-loading-message').textContent='기존 AWS 로그인 화면으로 이동하고 있습니다.';
 await startAwsLogin(true);
}

async function completeAwsLogin() {
 const params=new URLSearchParams(location.search);
 if(!params.has('code')&&!params.has('error'))return false;
 const pending=JSON.parse(sessionStorage.getItem('jz-pkce')||'null');
 sessionStorage.removeItem('jz-pkce');
 history.replaceState(null,'','/?manage=1');
 if(!pending||params.get('state')!==pending.state||Date.now()-pending.at>600000||!params.get('code'))throw Error('로그인 요청을 확인할 수 없습니다. 다시 로그인해 주세요.');
 hostedAdminIntent=pending.adminOnly===true;
 const endpoint=new URL('/oauth2/token',awsPortalConfig.loginOrigin);
 const body=new URLSearchParams({grant_type:'authorization_code',client_id:awsPortalConfig.clientId,
  code:params.get('code'),redirect_uri:location.origin+'/',code_verifier:pending.verifier});
 const response=await fetch(endpoint,{method:'POST',body,cache:'no-store'});
 if(!response.ok)throw Error('AWS 로그인에 실패했습니다. 다시 로그인해 주세요.');
 const token=await response.json();
 if(typeof token.access_token!=='string')throw Error('AWS 로그인 응답을 확인할 수 없습니다.');
 awsAccessToken=token.access_token;
 directRefreshToken=token.refresh_token||'';
 authMode='hosted';
 return true;
}
const $=s=>document.querySelector(s), won=n=>Number(n).toLocaleString('ko-KR')+'원';
let current=null,account=null,epoch=0,cleanView=null;
// Navigation entries carry opaque view identifiers only; no credentials, report bodies or personal data.
let navSession='',navBuilding='',navRestore=0;
let navMapFrame=null;
function portalHistory(view,extra={},replace=false){
 if(!account)return;
 const preview=document.body.classList.contains('jz-preview-mode');
 if(preview&&!$('#jz-login-dialog')?.open)return;
 if(!navSession){navSession=Date.now().toString(36)+Math.random().toString(36).slice(2);replace=!preview;}
 const state={jz:navSession,view,...extra};
 if(JSON.stringify(history.state)===JSON.stringify(state))return;
 ++navRestore;
 // The preview login dialog is a real history entry; convert it to the portal without removing the brochure.
 if(preview)replace=true;
 history[replace?'replaceState':'pushState'](state,'',preview?'/?manage=1':location.pathname+location.search);
}
function portalState(){const state=history.state;return account&&navSession&&state?.jz===navSession?state:null;}
function portalOverlay(extra,replace=false){
 const state=portalState();if(!state)return;
 const {jz,view,reportId,taskIndex,mapMenu,...base}=state;
 portalHistory(view,{...base,...extra},replace);
}
function receiveMapMenu(event,pins){
 const state=portalState();if(!state||!['building','list'].includes(state.view))return;
 if(event.data?.type==='JZ_MAP_MENU_CLOSE'){if(state.mapMenu)history.back();return;}
 const menu=event.data?.menu;
 if(event.data?.type!=='JZ_MAP_MENU_OPEN'||!menu||!['navigation','group'].includes(menu.kind))return;
 if(menu.id!=null&&!pins.some(p=>p.id===menu.id))return;
 if(menu.kind==='group'&&menu.id==null)return;
 portalOverlay({mapMenu:{kind:menu.kind,id:menu.id??null}},Boolean(state.mapMenu));
}
function restoreMapMenu(state){
 if(navMapFrame)navMapFrame.contentWindow?.postMessage({type:'JZ_MAP_MENU_RESTORE',menu:state?.mapMenu||null},location.origin);
}
function restoreReport(state){
 const s=facilityBoard;
 if(!s||!facilityActive(s)||s.editor)return;
 s.detail=state?.reportId?s.posts.find(p=>p.id===state.reportId)||null:null;
 drawFacilityBoard(s);
}
function restoreOverlay(state){
 restoreMapMenu(state);
 if(state?.view==='building'&&state.tab==='cleaning'){
  restoreReport(state);
  const task=Number.isSafeInteger(state.taskIndex)&&cleanView?.items[state.taskIndex];
  if(task)showTask(task,true);
 }
}
function leavePortalPreview(){
 hideConstruction(); ++epoch;++navRestore;navBuilding='';unmountBuildingMap();unmountDetailLocation();clearCleaningDetail();clearMembers();
 for(const id of ['#dashboard','#building-list','#operations','#profile'])$(id).hidden=true;
 current=null;cleanView=null;buildingRows=[];buildingPage=1;
 if(account){$('#login').hidden=true;$('#auth-loading').hidden=true;}
}
document.addEventListener('jz-leave-management',leavePortalPreview);
window.addEventListener('popstate',async event=>{
 const state=event.state,token=++navRestore;
 if(document.body.classList.contains('jz-preview-mode'))return;
 if(!account)return;
 // Never replay entries from a different login. Old entries contain no authorization.
 if(!navSession||state?.jz!==navSession){
  if(account.role==='site_admin'&&awsPortalConfig)await showOperations(true);else await showBuildings(true);
  return;
 }
 ++epoch;clearCleaningDetail();
 if(state.view!=='construction')hideConstruction();
 if(state.view==='construction'&&constructionAllowed()){await showConstruction(true,state.siteId||null);}
 else if(state.view==='list'){
  if($('#building-list').hidden)await showBuildings(true,state.page);
  else renderBuildingPage(state.page);
 }else if(state.view==='cms'&&account.role==='site_admin'&&awsPortalConfig){
  if($('#operations').hidden)await showOperations(true);
  if(token===navRestore)openCmsPrototype(true);
 }else if(state.view==='operations'&&account.role==='site_admin'&&awsPortalConfig){
  if($('#operations').hidden||$('#operations').classList.contains('cms-active'))await showOperations(true);
 }else if(state.view==='members'&&canManageMembers()){
  if($('#members-view').hidden)await showMemberDirectory(true);
 }else if(state.view==='profile'){
  if($('#profile').hidden)await showProfile(true);
 }else if(state.view==='building'){
  if(navBuilding!==state.id||$('#dashboard').hidden){if(!buildingRows.length){await showBuildings(true);if(token!==navRestore||!account)return;}await openBuilding(state.id,true);}
  if(token!==navRestore||navBuilding!==state.id||$('#dashboard').hidden)return;
  const name=['overview','units','cleaning','reports'].includes(state.tab)?state.tab:'overview';
  if($('#'+name)?.hidden!==false)tab(name,true);
 }else{
  if(account.role==='site_admin'&&awsPortalConfig)await showOperations(true);else await showBuildings(true);
 }
 if(token===navRestore)restoreOverlay(state);
});
function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
// Selected-property location, using the authorized list projection only.
function buildingShowsRent(data){
 return data?.source==='aws'?Number.isInteger(data.service_mask)&&data.service_mask>=1&&data.service_mask<=7&&Boolean(data.service_mask&6):data?.source!=='pc-test';
}
function buildingServiceLabel(mask){
 if(!Number.isInteger(mask)||mask<1||mask>7)return '관리 유형 미동기화';
 if(mask&4)return '위탁관리';
 return [(mask&1)?'청소관리':'',(mask&2)?'임대관리':''].filter(Boolean).join(' · ');
}
function pinServiceType(mask){
 if(!Number.isInteger(mask)||mask<1||mask>7)return '';
 if(mask&4)return '(위탁)';
 return '('+[(mask&1)?'청소':'',(mask&2)?'임대':''].filter(Boolean).join(',')+')';
}
function selectedPin(data,rows){
 if(data?.source!=='aws'||typeof data.id!=='string')return null;
 const row=rows.find(b=>b.id===data.id),p=row?.location;
 if(p?.source!=='juso'||!Number.isFinite(p.e)||!Number.isFinite(p.n)||p.e<500000||p.e>1500000||p.n<1200000||p.n>2400000)return null;
 return {id:data.id,e:p.e,n:p.n,name:data.building_name,kind:pinServiceType(row.service_mask??data.service_mask)};
}
// Inverse Transverse Mercator: EPSG:5179, GRS80, metres; WGS84 at map scale.
function roadviewPosition(e,n){
 if(!Number.isFinite(e)||!Number.isFinite(n))return null;
 const a=6378137,f=1/298.257222101,k=.9996,es=f*(2-f),ep=es/(1-es),rad=Math.PI/180;
 const m0=a*((1-es/4-3*es**2/64-5*es**3/256)*38*rad-(3*es/8+3*es**2/32+45*es**3/1024)*Math.sin(76*rad)+(15*es**2/256+45*es**3/1024)*Math.sin(152*rad)-35*es**3/3072*Math.sin(228*rad));
 const mu=(m0+(n-2000000)/k)/(a*(1-es/4-3*es**2/64-5*es**3/256));
 const q=(1-Math.sqrt(1-es))/(1+Math.sqrt(1-es));
 const phi=mu+(3*q/2-27*q**3/32)*Math.sin(2*mu)+(21*q*q/16-55*q**4/32)*Math.sin(4*mu)+151*q**3/96*Math.sin(6*mu)+1097*q**4/512*Math.sin(8*mu);
 const s=Math.sin(phi),c=Math.cos(phi),t=Math.tan(phi),T=t*t,C=ep*c*c,N=a/Math.sqrt(1-es*s*s),R=a*(1-es)/(1-es*s*s)**1.5,D=(e-1000000)/(N*k);
 const lat=(phi-N*t/R*(D*D/2-(5+3*T+10*C-4*C*C-9*ep)*D**4/24+(61+90*T+298*C+45*T*T-252*ep-3*C*C)*D**6/720))/rad;
 const lon=127.5+(D-(1+2*T+C)*D**3/6+(5-2*C+28*T-3*C*C+8*ep+24*T*T)*D**5/120)/c/rad;
 return Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=32&&lat<=39.5&&lon>=124&&lon<=132?{lat,lon}:null;
}
let detailLocationCleanup=null,detailLocationId=null,workCalendar=null,facilityBoard=null;
function unmountDetailLocation(){
 unmountWorkCalendar();unmountFacilityBoard();
 if(detailLocationCleanup)detailLocationCleanup();
 detailLocationCleanup=null;detailLocationId=null;
 $('#detail-location-map')?.replaceChildren();$('#detail-location-roadview')?.replaceChildren();
}
function mountDetailLocation(data){
 if(detailLocationId===data?.id)return;
 unmountDetailLocation();
 if(!data)return;
 detailLocationId=data.id;
 const mapHost=$('#detail-location-map'),roadHost=$('#detail-location-roadview');
 const pin=selectedPin(data,buildingRows),position=pin&&roadviewPosition(pin.e,pin.n);
 const message='등록 주소의 공식 좌표 확인 후 표시됩니다.';
 if(!pin||!position){mapHost.append(make('p','detail-location-message',message));roadHost.append(make('p','detail-location-message',message));return;}
 const map=make('iframe','building-map-frame'),road=make('iframe','detail-roadview-frame');
 map.title='해당 물건 지도';map.referrerPolicy='strict-origin-when-cross-origin';map.allow='geolocation';
 road.title='해당 물건 로드뷰';road.referrerPolicy='strict-origin-when-cross-origin';
 // The third-party SDK must not access the authenticated parent or its storage.
 road.setAttribute('sandbox','allow-scripts');
 const mapStatus=make('p','building-map-status','지도 연결 중…');
 const roadStatus=make('div','detail-location-fallback');roadStatus.append(make('p','','로드뷰 연결 중…'));
 const url='/roadview.html#'+new URLSearchParams({lat:position.lat.toFixed(7),lon:position.lon.toFixed(7)});
 const fallback=make('a','','로드뷰 새 창에서 보기');fallback.href=url;fallback.target='_blank';fallback.rel='noopener noreferrer';
 function roadFailure(){roadStatus.replaceChildren(make('p','','내장 로드뷰를 확인할 수 없습니다.'),fallback);roadStatus.hidden=false;}
 let mt,rt;
 const receive=event=>{
  if(event.source===map.contentWindow&&event.origin===location.origin&&['JZ_MAP_MENU_OPEN','JZ_MAP_MENU_CLOSE'].includes(event.data?.type)){receiveMapMenu(event,[pin]);return;}
  if(event.source===map.contentWindow&&event.origin===location.origin&&event.data?.type==='JZ_MAP_STATUS'){
   const state=event.data.state;
   if(state==='ready'){map.contentWindow.postMessage({type:'JZ_MAP_PINS',pins:[pin]},location.origin);restoreMapMenu(portalState());}
   const messages={ready:'지도 타일 연결 중…',ok:'',missing:'지도 인증 설정 확인 필요',failed:'지도 타일 수신 실패'};
   if(!Object.hasOwn(messages,state))return;
   if(state!=='ready')clearTimeout(mt);map.classList.add('is-ready');mapStatus.textContent=messages[state];
  }
  if(event.source===road.contentWindow&&event.origin==='null'&&event.data?.type==='JZ_ROADVIEW_STATUS'){
   if(event.data.state==='ready'){clearTimeout(rt);roadStatus.hidden=true;}
   else if(event.data.state==='failed'){clearTimeout(rt);roadFailure();}
  }
 };
 window.addEventListener('message',receive);
 detailLocationCleanup=()=>{window.removeEventListener('message',receive);clearTimeout(mt);clearTimeout(rt);if(navMapFrame===map)navMapFrame=null;map.remove();road.remove();};
 navMapFrame=map;map.src='/map.html';road.src=url;
 mapHost.append(map,mapStatus);roadHost.append(road,roadStatus);
 mt=setTimeout(()=>{mapStatus.textContent='지도 연결 실패';},12000);
 rt=setTimeout(roadFailure,22000);
}
function tab(name,restore=false){if((name==='units'||name==='reports')&&!buildingShowsRent(current))name='overview';if(!restore&&navBuilding&&!$('#dashboard').hidden)portalHistory('building',{id:navBuilding,tab:name});if(name!=='cleaning')clearCleaningDetail();for(const el of document.querySelectorAll('[data-tab]'))el.setAttribute('aria-pressed',String(el.dataset.tab===name));for(const id of ['overview','units','cleaning','reports'])$('#'+id).hidden=id!==name;if(name==='overview'&&!$('#dashboard').hidden){mountDetailLocation(current);mountWorkCalendar(current);}else{unmountDetailLocation();if(name==='cleaning'){if(workAllowed(current))mountWorkCalendar(current,'facility');if(facilityAllowed(current))mountFacilityBoard(current);}}}
function unitCaption(u){return typeof u.label==='string'?u.label:(String(u.number||'').match(/^\d+$/)?u.number+'호':String(u.number||''));}
function drawUnits(){const grid=$('#unit-grid');grid.replaceChildren();if(!current)return;const filter=$('#unit-filter').value;for(const u of current.units){if(filter!=='all'&&u.status!==filter)continue;const el=make('div','unit '+(u.status==='미납'?'bad':u.status==='공실'?'empty':''));el.append(make('strong','',unitCaption(u)),make('p','',u.status));if(u.status==='미납')el.append(make('p','','차임 '+won(u.rent_unpaid)),make('p','','관리비 '+won(u.fee_unpaid)));grid.append(el);}}
function renderBuilding(data){unmountBuildingMap();unmountDetailLocation();current=data;const facility=workAllowed(data);document.querySelector('[data-tab="cleaning"]').textContent=facility?'시설 관리':'청소 관리';$('#legacy-cleaning').hidden=facility;$('#building-list').hidden=true;$('#profile').hidden=true;$('#login').hidden=true;$('#dashboard').hidden=false;$('#building-title').textContent=data.building_name;$('#building-service').textContent=data.source==='aws'?buildingServiceLabel(data.service_mask):'';$('#building-service').hidden=data.source!=='aws';$('#stamp').textContent=(data.source==='aws'?'AWS 마지막 갱신 ':data.source==='pc-test'?'PC 마지막 수신 ':'예시 기준일 ')+new Date(data.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});const rent=buildingShowsRent(data),grid=$('#metrics');grid.hidden=!rent;$('#rent-chart-panel').hidden=!rent;grid.replaceChildren();if(rent)for(const [label,v,cls] of [['전체 호실',data.units.length+'호실'],['공실',data.units.filter(u=>u.status==='공실').length+'호실'],['차임 수납',won(data.rent_received)],['관리비 수납',won(data.fee_received)],['차임 미납',won(data.rent_unpaid),'alert'],['관리비 미납',won(data.fee_unpaid),'alert']]){const x=make('div','metric '+(cls||''));x.append(make('span','',label),make('strong','',v));grid.append(x);}const chart=$('#chart');chart.replaceChildren();const max=Math.max(1,...data.monthly);if(rent)data.monthly.forEach((n,i)=>{const g=make('div','bar-group'),b=make('i');b.style.height=(n/max*130)+'px';b.title=(i+1)+'월 '+n+'만원';g.append(b,make('span','',i+1+'월'));chart.append(g);});$('#unit-filter').value='all';drawUnits();initCleaning(data);const pc=data.source==='pc-test';for(const el of document.querySelectorAll('[data-tab]'))el.hidden=pc?el.dataset.tab!=='cleaning':!rent&&['units','reports'].includes(el.dataset.tab);$('#clean-source').textContent=data.source==='aws'?'AWS에 저장된 일정입니다.':pc?'PC에서 수신한 테스트 일정 · 실제 고객 자료 아님':'가상 일정입니다. 실제 PC 일정 동기화 및 관리자 완료 처리는 아직 연결되지 않았습니다.';$('#dashboard-note').textContent=data.source==='aws'?'AWS에서 조회한 관리 현황입니다.':pc?'PC 연동 테스트 전용 · 수신 자료는 7일 후 만료됩니다.':'이 화면은 가상 데이터로 구성된 개발용 샘플입니다.';tab(pc?'cleaning':'overview',true);}
$('#unit-filter').addEventListener('change',drawUnits);document.querySelectorAll('[data-tab]').forEach(el=>el.addEventListener('click',()=>tab(el.dataset.tab)));

const messages={SESSION_REVOKED:'로그인 세션이 종료되었습니다. 다시 로그인해 주세요.',AUTH_STORAGE_NOT_CONFIGURED:'관리자 인증 설정이 아직 완료되지 않았습니다.',AUTH_STORAGE_UNAVAILABLE:'인증 서버에 연결할 수 없습니다.',INVALID_CREDENTIALS:'아이디 또는 비밀번호를 확인해 주세요.',TOO_MANY_ATTEMPTS:'로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.',LOGIN_REQUIRED:'로그인 시간이 만료되었습니다. 다시 로그인해 주세요.',ORIGIN_DENIED:'정식 접속 주소에서 로그인해 주세요.',INVALID_CURRENT_PASSWORD:'현재 비밀번호가 일치하지 않습니다.',PASSWORD_LENGTH:'새 비밀번호는 8~256자로 설정해 주세요.',PASSWORD_UNCHANGED:'기존 비밀번호와 다른 비밀번호를 입력하세요.',PASSWORD_CHANGE_CONFLICT:'계정 상태가 변경되었습니다. 다시 로그인해 주세요.'};
async function request(path,body,method='POST'){
 const options={credentials:'same-origin',cache:'no-store'};
 if(body!==undefined){options.method=method;options.headers={'Content-Type':'application/json'};options.body=JSON.stringify(body);}
 if(awsPortalConfig){
  if(!awsAccessToken)throw Object.assign(new Error(messages.LOGIN_REQUIRED),{status:401});
  const expires=tokenExpiry(awsAccessToken);
  if(expires&&expires-Date.now()<60000&&(rememberedSession||directRefreshToken))await refreshAccessToken();
  options.credentials='omit';
  options.headers={...options.headers,Authorization:'Bearer '+awsAccessToken};
  path=new URL(path,awsPortalConfig.apiOrigin);
 }
 const res=await fetch(path,options);const data=await res.json();if(!res.ok){const e=new Error(messages[data.error]||'요청을 처리하지 못했습니다.');e.status=res.status;e.code=data.error;throw e;}return data;
}


// C0103: main administrator's inline work calendar. Separate record, never
// overwrite the PC-managed summary or expose new events in the owner view.
const facilityKinds=['청소','시설·수리','시설 점검','시설 기타'];
const workKinds=['기타 업무','청소','계약','시설·수리','방문·미팅','보고서','시설 점검','시설 기타'];
function workVisible(rows,scope){return scope==='facility'?rows.filter(r=>facilityKinds.includes(r.kind)):rows;}
const workStates=['예정','완료','취소'];
function workDayValid(day){
 return typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(dateFromKey(day).getTime())&&keyFromDate(dateFromKey(day))===day;
}
function workDays(day,mode){
 const d=dateFromKey(day);
 return mode==='month'?monthGrid(d.getUTCFullYear(),d.getUTCMonth()):dayRange(shiftDay(day,-d.getUTCDay()),7);
}
function workShift(day,mode,delta){
 if(mode==='week')return shiftDay(day,7*delta);
 const d=dateFromKey(day),target=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+delta,1));
 return keyFromDate(target);
}
function workRow(row){
 if(!row||typeof row.id!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(row.id)||!workDayValid(row.day)||
 typeof row.title!=='string'||!row.title.trim()||row.title.length>100||!workKinds.includes(row.kind)||!workStates.includes(row.status)||
 typeof row.memo!=='string'||row.memo.length>1000||typeof row.time!=='string'||(row.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time)))return null;
 return {id:row.id,day:row.day,title:row.title.trim(),kind:row.kind,status:row.status,time:row.time,memo:row.memo};
}
function workRecord(record){
 if(!record||record.schemaVersion!==1||!Number.isSafeInteger(record.revision)||record.revision<1||!Array.isArray(record.payload?.events)||record.payload.events.length>300)throw Error('저장된 일정 형식을 확인해야 합니다.');
 const rows=record.payload.events.map(workRow);
 if(rows.some(r=>!r)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('저장된 일정 형식을 확인해야 합니다.');
 return {revision:record.revision,rows};
}
function facilityTaskKind(category){return category==='호실 수선'||category==='공용 수선'?'시설·수리':category==='기타 업무'?'시설 기타':'청소';}
function workCleaning(data){
 return (Array.isArray(data.cleaning)?data.cleaning:[]).filter(t=>workDayValid(t.day)).map(t=>({day:t.day,title:cleanTitle(t),kind:facilityTaskKind(t.category),status:t.status,time:taskTime(t),end:taskEnd(t),memo:String(t.memo||''),source:'cleaning'}));
}
function workPath(id){return '/api/v1/buildings/'+encodeURIComponent(id)+'/records/schedule-window';}
const scheduleCaches=new WeakMap();
function workCache(s){
 let c=scheduleCaches.get(s.account);
 if(!c){c=new Map();scheduleCaches.set(s.account,c);}
 if(!c.has(s.id))c.set(s.id,new Map());
 while(c.size>8)c.delete(c.keys().next().value);
 return c.get(s.id);
}
function workMonths(day,mode){return [...new Set(workDays(day,mode).map(d=>d.slice(0,7)))];}
function workPatternDates(start,mode,end,months,weekdays){
 if(!workDayValid(start))return [];
 if(mode==='single')return [start];
 const first=dateFromKey(start);let until;
 if(mode==='range'){if(!workDayValid(end))return [];until=dateFromKey(shiftDay(end,1));}
 else{
  if(!Number.isInteger(months)||months<1||months>12||!weekdays.length)return [];
  until=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+months,1));
  until.setUTCDate(Math.min(first.getUTCDate(),new Date(Date.UTC(until.getUTCFullYear(),until.getUTCMonth()+1,0)).getUTCDate()));
 }
 const n=(until-first)/86400000;if(n<1||n>366)return [];
 return dayRange(start,n).filter(d=>mode!=='repeat'||weekdays.includes(dateFromKey(d).getUTCDay()));
}
function workWindowRecord(data,cache,months){
 if(!Array.isArray(data?.buckets)||data.buckets.length!==months.length||new Set(data.buckets.map(b=>b.month)).size!==months.length)throw Error('schedule format');
 const fresh=[];
 for(const b of data.buckets){
  if(!months.includes(b.month)||!Number.isSafeInteger(b.revision)||b.revision<0)throw Error('schedule format');
  if(b.unchanged){const old=cache.get(b.month);if(!old||old.revision!==b.revision)throw Error('schedule cache');continue;}
  if(!Array.isArray(b.events)||b.events.some(p=>!workRow(p)||p.day.slice(0,7)!==b.month||!Number.isSafeInteger(p.version)||p.version<0))throw Error('schedule format');
  fresh.push(b);
 }
 for(const b of fresh)cache.set(b.month,{revision:b.revision,events:b.events});
 return months.flatMap(m=>cache.get(m).events);
}
function workAllowed(data){return Boolean(awsPortalConfig&&account?.role==='company_admin'&&data?.source==='aws'&&buildingRows.some(b=>b.id===data.id));}
function workActive(s){return workCalendar===s&&account===s.account&&current?.id===s.id&&!$('#dashboard').hidden&&!$(s.scope==='facility'?'#cleaning':'#overview').hidden;}
function unmountWorkCalendar(){
 workCalendar=null;
 for(const id of ['#work-calendar','#facility-calendar']){const host=$(id);if(host){host.hidden=true;host.replaceChildren();}}
}
function workButton(text,action,cls='secondary small'){
 const b=make('button',cls,text);b.type='button';b.addEventListener('click',action);return b;
}
// Explicit SVG is visible even if a previous stylesheet is cached.
function workNavButton(delta,action,mode){
 const b=workButton('',action,'calendar-nav-arrow '+(delta<0?'calendar-nav-prev':'calendar-nav-next'));
 b.setAttribute('aria-label',(delta<0?'이전 ':'다음 ')+(mode==='month'?'달':'주'));
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 for(const [k,v] of Object.entries({width:'18',height:'18',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.5','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);
 path.setAttribute('d',delta<0?'M15 5 L8 12 L15 19':'M9 5 L16 12 L9 19');
 svg.append(path);b.append(svg);
 return b;
}
function mountWorkCalendar(data,scope='all'){
 if(!workAllowed(data)){unmountWorkCalendar();return;}
 if(workCalendar?.id===data.id&&workCalendar.scope===scope)return;
 unmountWorkCalendar();
 const s={id:data.id,account,scope,day:todayKey(),mode:'week',rows:[],cleaning:workCleaning(data),loaded:false,busy:false,message:'일정을 불러오는 중…',editor:null};
 workCalendar=s;$(scope==='facility'?'#facility-calendar':'#work-calendar').hidden=false;drawWorkCalendar(s);void loadWorkCalendar(s);
}
async function loadWorkCalendar(s,force=false){
 if(!workActive(s)||s.busy)return;
 const months=workMonths(s.day,s.mode),cache=workCache(s);
 if(months.every(m=>cache.has(m))){
  s.rows=months.flatMap(m=>cache.get(m).events);s.loaded=true;
  if(!force&&months.every(m=>Date.now()-cache.get(m).at<30000)){s.message='';drawWorkCalendar(s);return;}
 }else{s.rows=months.flatMap(m=>cache.get(m)?.events||[]);s.loaded=false;}
 s.busy=true;s.message='일정을 불러오는 중…';drawWorkCalendar(s);
 try{
  const known=months.filter(m=>cache.has(m)).map(m=>m+':'+cache.get(m).revision).join(',');
  const data=await request(workPath(s.id)+'?months='+encodeURIComponent(months.join(','))+'&known='+encodeURIComponent(known));
  if(!workActive(s))return;
  s.rows=workWindowRecord(data,cache,months);for(const m of months)cache.get(m).at=Date.now();
  while(cache.size>18)cache.delete(cache.keys().next().value);
  s.loaded=true;s.message='';
 }catch(e){if(!workActive(s))return;s.loaded=false;s.message='일정 조회 실패 · 이전 자료일 수 있습니다. 다시 불러오기를 눌러 주세요.';if(e.status===401||e.status===403||e.status===404){cache.clear();s.rows=[];}}
 finally{if(workActive(s)){s.busy=false;drawWorkCalendar(s);}}
}
function openWorkEditor(s,day,row=null){
 if(!workActive(s)||s.busy||(!row&&!s.loaded))return;
 s.day=day;s.editor={day,row};drawWorkCalendar(s);
}
function drawWorkCalendar(s){
 if(!workActive(s))return;
 const host=$(s.scope==='facility'?'#facility-calendar':'#work-calendar'),head=make('div','work-head'),heading=make('h2','',s.scope==='facility'?'시설 관리 일정':'통합 일정'),tools=make('div','work-tools');
 const d=dateFromKey(s.day),days=workDays(s.day,s.mode);
 const caption=s.mode==='month'?s.day.slice(0,7):days[0].slice(5).replace('-','.')+' – '+days.at(-1).slice(5).replace('-','.');
 const nav=delta=>{if(s.busy||s.editor)return;s.day=workShift(s.day,s.mode,delta);void loadWorkCalendar(s);};
 const mode=workButton(s.mode==='week'?'전체 보기 ▾':'주간 보기 ▴',()=>{if(s.busy||s.editor)return;s.mode=s.mode==='week'?'month':'week';void loadWorkCalendar(s);});
 mode.setAttribute('aria-expanded',String(s.mode==='month'));
 tools.append(workButton('오늘',()=>{if(!s.busy&&!s.editor){s.day=todayKey();void loadWorkCalendar(s);}}),workNavButton(-1,()=>nav(-1),s.mode),make('strong','work-period',caption),workNavButton(1,()=>nav(1),s.mode),mode,workButton('+ 일정',()=>openWorkEditor(s,s.day)));
 head.append(heading,tools);
 const grid=make('div','work-grid'),all=workVisible([...s.cleaning,...s.rows.map(r=>({...r,source:'manual'}))],s.scope);
 for(const [i,name] of ['일','월','화','수','목','금','토'].entries())grid.append(make('div','work-weekday '+(i===0?'sun':i===6?'sat':''),name));
 for(const day of days){
  const cell=make('div','work-cell'+(day===todayKey()?' work-today':'')+(s.mode==='month'&&day.slice(0,7)!==s.day.slice(0,7)?' work-outside':''));
  const dateButton=workButton(String(Number(day.slice(-2)))+' +',()=>openWorkEditor(s,day),'work-date');
  dateButton.setAttribute('aria-label',day+' 일정 추가');dateButton.disabled=s.busy||!s.loaded;
  cell.append(dateButton);
  cell.addEventListener('click',event=>{if(event.target===cell)openWorkEditor(s,day);});
  const rows=all.filter(r=>r.day===day).sort((a,b)=>a.time.localeCompare(b.time)||a.title.localeCompare(b.title,'ko'));
  for(const r of rows.slice(0,2)){
   const b=workButton((r.time?workTimeLabel(r)+' ':'')+r.title,()=>openWorkEditor(s,day,r),'work-event '+(r.source==='cleaning'?'work-clean':'work-manual')+(r.status==='완료'?' work-done':r.status==='취소'?' work-cancel':''));
   b.title=r.title+' · '+r.status;b.disabled=s.busy;cell.append(b);
  }
  if(rows.length>2)cell.append(workButton('+'+(rows.length-2)+'개 더보기',()=>openWorkEditor(s,day,{source:'list',rows}),'work-more'));
  grid.append(cell);
 }
 const status=make('p','muted work-status',s.message||'시설 일정은 기존 자료와 연동됩니다. 직접 등록 일정은 AWS에 저장됩니다.');
 status.setAttribute('role','status');
 host.replaceChildren(head,grid,status);
 if(!s.busy)host.append(workButton('새로고침',()=>{if(!s.editor)void loadWorkCalendar(s,true);}));
 if(s.editor)drawWorkEditor(s,host);
}
function drawWorkEditor(s,host){
 const {day,row}=s.editor,box=make('div','work-editor'),top=make('div','work-head');
 top.append(make('h3','',day+' · '+(row?.source==='list'?'일정 목록':row?'일정 상세':'일정 추가')),workButton('닫기',()=>{if(!s.busy){s.editor=null;drawWorkCalendar(s);}}));
 box.append(top);host.append(box);
 if(row?.source==='list'){
  for(const r of row.rows)box.append(workButton(workTimeLabel(r)+' · '+r.title+' · '+r.status,()=>openWorkEditor(s,day,r)));
  box.append(workButton('+ 일정 추가',()=>openWorkEditor(s,day)));return;
 }
 if(row?.source==='cleaning'){
  box.append(make('p','',row.title+' · '+workTimeLabel(row)+' · '+row.status),make('p','work-memo',row.memo),make('p','muted','PC에서 연동된 시설 일정 · 원본 수정은 로컬 프로그램에서 가능합니다.'));return;
 }
 const form=make('form','work-form');
 const field=(label,tag,type,value,opts)=>{const wrap=make('label','work-field',label),el=make(tag);if(type)el.type=type;if(opts)for(const v of opts){const o=make('option','',v);o.value=v;el.append(o);}el.value=value||'';wrap.append(el);form.append(wrap);return el;};
 const title=field('제목','input','text',row?.title);title.required=true;title.maxLength=100;
 const date=field('날짜','input','date',day);date.required=true;
 const kinds=s.scope==='facility'?facilityKinds:workKinds;
 const kind=field('업무 종류','select',null,row?.kind||kinds[0],kinds);
 const time=field('시간 (공란 = 종일)','input','time',row?.time);
 const endTime=field('종료 시간','input','time',row?.end);
 const state=field('상태','select',null,row?.status||'예정',workStates);
 const memo=field('메모','textarea',null,row?.memo);memo.maxLength=1000;memo.rows=2;
 const category=field('세부 업무','select',null,row?.category||'',['','계단','호실 예약','주차장','옥상','기타','호실 수선','공용 수선','기타 업무']);
 const roomOptions=['',...(current.units||[]).map(u=>String(u.number))];if(row?.room&&!roomOptions.includes(row.room))roomOptions.push(row.room);
 const room=field('호실','select',null,row?.room||'',roomOptions);
 let pattern=null,until=null,months=null,weekdays=[];
 if(!row){
  pattern=field('등록 방식','select',null,'단일',['단일','연속 날짜','정기 반복']);
  until=field('종료일','input','date',day);
  months=field('반복 기간(개월)','select',null,'1',Array.from({length:12},(_,i)=>String(i+1)));
  const wrap=make('div','work-repeat-days');form.append(wrap);
  for(const [i,name] of ['일','월','화','수','목','금','토'].entries()){
   const label=make('label','',name),check=make('input');check.type='checkbox';check.checked=i===dateFromKey(day).getUTCDay();label.prepend(check);wrap.append(label);weekdays.push(check);
  }
  const preview=make('p','muted');form.append(preview);
  const update=()=>{
   until.parentElement.hidden=pattern.value!=='연속 날짜';months.parentElement.hidden=wrap.hidden=pattern.value!=='정기 반복';
   const mode=pattern.value==='연속 날짜'?'range':pattern.value==='정기 반복'?'repeat':'single';
   preview.textContent='생성 예정 '+workPatternDates(date.value,mode,until.value,Number(months.value),weekdays.flatMap((c,i)=>c.checked?[i]:[])).length+'건';
  };
  for(const el of [pattern,until,months,date,...weekdays])el.addEventListener('change',update);update();
 }
 const actions=make('div','work-actions'),save=make('button','','저장');save.type='submit';save.disabled=s.busy||!s.loaded;
 actions.append(workButton('취소',()=>{if(!s.busy){s.editor=null;drawWorkCalendar(s);}}),save);form.append(actions);box.append(form);
 for(const el of [title,date,kind,time,endTime,state,memo,category,room,pattern,until,months,...weekdays].filter(Boolean))el.disabled=s.busy||!s.loaded;
 form.addEventListener('submit',e=>{
  e.preventDefault();if(!workActive(s)||s.busy||!s.loaded)return;
  const value={day:date.value,title:title.value,kind:kind.value,time:time.value,end:endTime.value,status:state.value,memo:memo.value,category:category.value,room:room.value};
  if(!workDayValid(value.day)||!value.title.trim()||value.end&&(!value.time||value.end<=value.time)){host.querySelector('.work-status').textContent='제목, 날짜 및 시간을 확인해 주세요.';return;}
  const mode=pattern?.value==='연속 날짜'?'range':pattern?.value==='정기 반복'?'repeat':'single';
  const rule={mode,end:until?.value||'',months:Number(months?.value||1),weekdays:weekdays.flatMap((c,i)=>c.checked?[i]:[])};
  const count=workPatternDates(value.day,mode,rule.end,rule.months,rule.weekdays).length;
  if(!row&&!count){host.querySelector('.work-status').textContent='생성할 일정을 확인해 주세요.';return;}
  if(!row&&count>1&&!confirm(count+'개 일정을 등록할까요?'))return;
  const payload=row?{op:'edit',id:row.id,fromDay:row.day,expected:row.version,event:value}:{op:'create',event:value,pattern:rule};
  void saveWorkCalendar(s,payload,value.day);
 });
 if(row){const del=workButton('삭제',()=>{if(confirm('이 일정을 삭제할까요?'))void saveWorkCalendar(s,{op:'delete',id:row.id,fromDay:row.day,expected:row.version},row.day);});del.disabled=s.busy||!s.loaded;actions.prepend(del);}
}
async function saveWorkCalendar(s,payload,day){
 if(!workActive(s)||s.busy||!s.loaded)return;
 s.busy=true;const host=$(s.scope==='facility'?'#facility-calendar':'#work-calendar'),status=host.querySelector('.work-status');
 status.textContent='AWS에 저장 중…';const controls=[...host.querySelectorAll('button,input,select,textarea')],disabled=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);
 const key=JSON.stringify(payload);if(s.pendingKey!==key){s.pendingKey=key;s.pendingId=crypto.randomUUID();}
 try{
  const result=await request(workPath(s.id),{requestId:s.pendingId,baseRevision:0,schemaVersion:1,payload},'PUT');
  if(!workActive(s))return;
  if(!Array.isArray(result.months))throw Error('schedule result');
  const cache=workCache(s);for(const m of result.months)if(cache.has(m))cache.get(m).at=0;
  s.pendingKey=null;s.pendingId=null;s.day=day;s.editor=null;s.busy=false;await loadWorkCalendar(s,true);
 }catch(e){
  if(!workActive(s))return;
  status.textContent=e.status===409?'일정이 변경되었습니다. 입력을 확인한 뒤 닫고 새로고침하세요.':'저장 결과 미확인 · 동일 입력으로 재시도할 수 있습니다.';
  if(e.status===409){for(const m of workMonths(s.day,s.mode))if(workCache(s).has(m))workCache(s).get(m).at=0;}
 }finally{if(workActive(s)){s.busy=false;controls.forEach((el,i)=>el.disabled=disabled[i]);}}
}


/* C0104: facility report board. Existing per-building revision-checked API;
   deliberately separate from schedule data and financial reports. */
function facilityVideo(value){
 if(!value)return '';
 try{
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const id=u.hostname==='youtu.be'?u.pathname.slice(1):['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname)&&u.pathname==='/watch'?u.searchParams.get('v'):null;
  return /^[A-Za-z0-9_-]{11}$/.test(id||'')?'https://www.youtube.com/watch?v='+id:null;
 }catch{return null;}
}
const facilityPlaces=['계단','복도','옥상','주차장','외부','공용부','호실','기타'];
const facilityKindLabel=k=>({'시설·수리':'수리','시설 점검':'점검','시설 기타':'기타'}[k]||k);
const facilityShortDate=day=>day.slice(2).replace(/-/g,'.');
function facilityWorkDate(day){
 if(!workDayValid(day))return day||'';
 const weekday=['일','월','화','수','목','금','토'][new Date(day+'T00:00:00Z').getUTCDay()];
 return day+'('+weekday+')';
}
function facilityWriterDate(post){
 const writer=post.writer||'작성자 미기록',stamp=new Date(post.created);
 if(!post.created||!Number.isFinite(stamp.getTime()))return writer;
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(stamp);
 const get=k=>parts.find(p=>p.type===k)?.value;
 return writer+' ('+get('year')+'-'+get('month')+'-'+get('day')+')';
}
function facilityTitle(day,title,building,place,kind,status){
 const subject=String(title||'').trim().replace(/^\d{2}\.\d{2}\.\d{2}(?:\s+|$)/,'').trim();
 return facilityShortDate(day)+' '+(subject||[building,place,facilityKindLabel(kind),status].filter(Boolean).join(' '));
}
function facilityPlace(p){return p.location?p.location:p.room?(p.room.endsWith('호')?p.room:p.room+'호'):(p.location||'');}
function facilityDisplayTitle(p){return /^\d{2}\.\d{2}\.\d{2}\s/.test(p.title)?p.title:facilityShortDate(p.day)+' '+p.title;}

function facilityPhotoList(v){return Array.isArray(v)&&v.length<=20&&v.every(id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id))&&new Set(v).size===v.length;}
function mediaPath(id){return '/api/v1/buildings/'+encodeURIComponent(id)+'/records/facility-media';}
function clearDraftPhotos(draft){if(draft?.localPhotos)for(const p of draft.localPhotos.values())URL.revokeObjectURL(p.preview);}
function canvasWebP(canvas,q){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?.type==='image/webp'?resolve(b):reject(Error('이 브라우저는 WebP 저장을 지원하지 않습니다.')), 'image/webp',q));}
async function compressPhoto(file,profile){
 if(file.size>35*1024*1024)throw Error('35MB를 넘는 사진은 기기에서 크기를 줄인 뒤 선택해 주세요.');
 const source=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=source;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>70000000)throw Error('지원하지 않는 사진 크기입니다.');
  const canvas=document.createElement('canvas');
  async function make(edge,target,limit,startQ){
   const ratio=Math.min(1,edge/Math.max(img.naturalWidth,img.naturalHeight));
   canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   let blob;for(const q of [startQ,.72,.64,.56,.48]){blob=await canvasWebP(canvas,q);if(blob.size<=target)break;}
   if(blob.size>limit&&edge<=720&&edge>480&&target===80000)return make(Math.max(480,Math.floor(edge*.8)),target,limit,startQ);
   if(blob.size>limit)throw Error('압축 후에도 사진이 너무 큽니다.');
   return blob;
  }
  const full=profile?await make(...profile,.8):await make(2048,420000,768000,.8),thumb=await make(480,45000,61440,.76);
  return {full,thumb,preview:URL.createObjectURL(thumb)};
 }catch(e){if(e.name==='EncodingError')throw Error('사진 형식을 읽을 수 없습니다. HEIC는 JPEG로 변환 후 선택해 주세요.');throw e;}
 finally{URL.revokeObjectURL(source);}
}
async function photoLinks(s,post){
 if(!post.photos?.length)return [];
 if(!s.photoLinks)s.photoLinks=new Map();
 const old=s.photoLinks.get(post.id),key=post.photos.join(',');
 if(old&&old.key===key&&Date.now()-old.at<240000)return old.photos;
 const data=await request(mediaPath(s.id)+'?postId='+encodeURIComponent(post.id));
 if(!Array.isArray(data.photos))throw Error('사진 조회 실패');
 s.photoLinks.set(post.id,{key,at:Date.now(),photos:data.photos});return data.photos;
}
function appendReportPhotos(s,post,box){
 if(!post.photos?.length)return;
 const gallery=make('div','report-photo-grid'),note=make('p','muted','사진을 불러오는 중…');box.append(note,gallery);
 const load=async()=>{
  try{
   const links=await photoLinks(s,post);if(!facilityActive(s)||!gallery.isConnected)return;
   note.textContent='첨부 사진 '+links.length+'장';gallery.replaceChildren();
   for(const p of links){
    const button=workButton('',async()=>{try{const fresh=(await photoLinks(s,post)).find(x=>x.id===p.id);if(!fresh||!facilityActive(s)||!box.isConnected)return;const large=make('div','report-photo-large'),img=make('img');img.alt='보고서 확대 사진';img.src=fresh.full;img.referrerPolicy='no-referrer';large.append(img,workButton('닫기',()=>large.remove()));box.querySelector('.report-photo-large')?.remove();box.append(large);}catch{note.textContent='사진 조회 실패 · 다시 열어 주세요.';}},'report-photo-button');
    button.setAttribute('aria-label','사진 확대');const img=make('img');img.alt='첨부 사진';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.src=p.thumb;button.append(img);gallery.append(button);
   }
  }catch{if(gallery.isConnected){note.textContent='사진 조회 실패';gallery.replaceChildren(workButton('다시 불러오기',()=>{s.photoLinks?.delete(post.id);void load();}));}}
 };void load();
}
async function uploadReportPhotos(s,draft){
 const pending=[...(draft.localPhotos||new Map())].filter(([id,p])=>!p.uploaded&&draft.photos.includes(id));
 if(!pending.length)return;
 // Small batches renew signed upload policies on slower mobile connections.
 for(let i=0;i<pending.length;i+=4){
  if(!facilityActive(s)||s.editor!==draft)throw Error('화면이 변경되었습니다.');
  const batch=pending.slice(i,i+4),data=await request(mediaPath(s.id),{postId:draft.id,ids:batch.map(([id])=>id)},'PUT');
  if(!Array.isArray(data.uploads)||data.uploads.length!==batch.length)throw Error('업로드 준비 실패');
  const byId=new Map(data.uploads.map(p=>[p.id,p]));
  for(const [id,p] of batch){
   const ticket=byId.get(id);if(!ticket)throw Error('사진 업로드 준비 실패');
   for(const variant of ['full','thumb']){
    if(!facilityActive(s)||s.editor!==draft)throw Error('화면이 변경되었습니다.');
    const part=ticket[variant],form=new FormData();for(const [k,v] of Object.entries(part.fields))form.append(k,v);
    form.append('file',p[variant],variant+'.webp');
    const response=await fetch(part.url,{method:'POST',body:form,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('사진 업로드 실패');
   }
   p.uploaded=true;
  }
 }
}

function facilityPost(row){
 if(!row||typeof row.id!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(row.id)||!workDayValid(row.day)||
 !facilityKinds.includes(row.kind)||!workStates.includes(row.status)||
 typeof row.title!=='string'||!row.title.trim()||row.title.length>160||
 typeof row.body!=='string'||!row.body.trim()||row.body.length>10000||
 typeof row.room!=='string'||row.room.length>40||typeof row.writer!=='string'||row.writer.length>160||
 typeof row.created!=='string'||!Number.isFinite(Date.parse(row.created))||
 typeof row.video!=='string'||(row.location!==undefined&&(typeof row.location!=='string'||row.location.length>80)))return null;
 const video=facilityVideo(row.video);if(video===null||row.photos!==undefined&&!facilityPhotoList(row.photos))return null;
 return {id:row.id,day:row.day,kind:row.kind,status:row.status,title:row.title.trim(),body:row.body.trim(),room:row.room.trim(),writer:row.writer,created:row.created,video,...(row.photos!==undefined?{photos:[...row.photos]}:{}),...(typeof row.edited_at==='string'?{edited_at:row.edited_at}:{}),...(row.location!==undefined?{location:row.location.trim()}: {})};
}
function facilityRecord(record){
 if(record?.schemaVersion!==1||!Number.isSafeInteger(record.revision)||record.revision<1||!Array.isArray(record.payload?.posts))throw Error('format');
 const posts=record.payload.posts.map(facilityPost);
 if(posts.some(p=>!p)||new Set(posts.map(p=>p.id)).size!==posts.length)throw Error('format');
 return {revision:record.revision,posts,editableIds:Array.isArray(record.editableIds)?record.editableIds.filter(id=>posts.some(p=>p.id===id)):[]};
}
function facilityAllowed(data){return Boolean(awsPortalConfig&&['company_admin','sub_admin','owner','site_admin'].includes(account?.role)&&data?.source==='aws'&&buildingRows.some(b=>b.id===data.id));}
function facilityWritable(){return ['company_admin','sub_admin'].includes(account?.role);}
function facilityPath(id){return '/api/v1/buildings/'+encodeURIComponent(id)+'/records/facility-reports';}
function facilityActive(s){return facilityBoard===s&&s.account===account&&current?.id===s.id&&!$('#dashboard').hidden&&!$('#cleaning').hidden;}
function unmountFacilityBoard(){
 clearDraftPhotos(facilityBoard?.editor);facilityBoard=null;$('#dashboard')?.classList.remove('report-composing');const host=$('#facility-board');if(host){host.hidden=true;host.replaceChildren();}
}
const facilityCaches=new WeakMap();
function facilityCache(s){
 let cache=facilityCaches.get(s.account);
 if(!cache){cache=new Map();facilityCaches.set(s.account,cache);}
 return cache;
}
function rememberFacility(s){
 const cache=facilityCache(s);
 cache.set(s.id,{posts:s.posts,revision:s.revision,editableIds:s.editableIds,at:Date.now()});
 while(cache.size>8)cache.delete(cache.keys().next().value);
}
function mountFacilityBoard(data){
 if(!facilityAllowed(data))return;
 if(facilityBoard?.id===data.id&&facilityBoard.account===account)return;
 const s={id:data.id,account,posts:[],revision:0,editableIds:[],loaded:false,busy:false,filter:'전체',search:'',page:1,editor:null,detail:null,message:''};
 facilityBoard=s;$('#facility-board').hidden=false;
 const cached=facilityCache(s).get(s.id);
 if(cached&&Date.now()-cached.at<15000){Object.assign(s,cached,{loaded:true});const state=portalState();if(state?.reportId)s.detail=s.posts.find(p=>p.id===state.reportId)||null;drawFacilityBoard(s);return;}
 void loadFacilityBoard(s);
}
async function loadFacilityBoard(s){
 if(!facilityActive(s)||s.busy)return;
 s.busy=true;s.loaded=false;s.message='보고서를 불러오는 중…';drawFacilityBoard(s);
 try{
  let record;
  try{record=facilityRecord(await request(facilityPath(s.id)));}catch(e){if(e.status===404&&e.code==='RECORD_NOT_FOUND')record={revision:0,posts:[],editableIds:[]};else throw e;}
  if(!facilityActive(s))return;
  s.posts=record.posts;s.revision=record.revision;s.editableIds=record.editableIds;s.loaded=true;s.message='';const state=portalState();if(state?.reportId)s.detail=s.posts.find(p=>p.id===state.reportId)||null;rememberFacility(s);
 }catch{if(facilityActive(s)){facilityCache(s).delete(s.id);s.posts=[];s.editableIds=[];s.detail=null;s.message='보고서 조회 실패 · 다시 불러와 주세요.';}}
 finally{if(facilityActive(s)){s.busy=false;drawFacilityBoard(s);}}
}
function facilityFiltered(s){
 const q=s.search.trim().toLocaleLowerCase('ko');
 return s.posts.filter(p=>(s.filter==='전체'||p.kind===s.filter)&&(!q||[p.title,p.body,p.room,p.location,p.writer].join(' ').toLocaleLowerCase('ko').includes(q))).sort((a,b)=>b.day.localeCompare(a.day)||b.created.localeCompare(a.created));
}
function drawFacilityBoard(s){
 if(!facilityActive(s))return;
 const host=$('#facility-board');$('#dashboard').classList.toggle('report-composing',Boolean(s.editor));
 if(s.editor){host.replaceChildren();drawFacilityEditor(s,host);return;}
 const head=make('div','work-head');
 head.append(make('h2','','시설 관리 보고'));const headActions=make('div','work-tools');headActions.append(workButton('새로고침',()=>loadFacilityBoard(s)));if(facilityWritable())headActions.append(workButton('+ 글 작성',()=>{if(s.loaded&&!s.busy){s.editor={};s.detail=null;drawFacilityBoard(s);host.scrollIntoView({block:'start'});}}));head.append(headActions);
 const tools=make('div','work-tools'),filter=make('select'),search=make('input');
 filter.setAttribute('aria-label','업무 종류');for(const name of ['전체',...facilityKinds]){const opt=make('option','',name);opt.value=name;filter.append(opt);}filter.value=s.filter;
 search.type='search';search.placeholder='제목·내용·호실 검색';search.value=s.search;search.setAttribute('aria-label','보고서 검색');
 filter.addEventListener('change',()=>{s.filter=filter.value;s.page=1;s.search=search.value;drawFacilityBoard(s);});
 const find=()=>{s.search=search.value;s.page=1;drawFacilityBoard(s);};search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();find();}});
 tools.append(filter,search,workButton('검색',find));
 const status=make('p','muted facility-status',s.message);status.setAttribute('role','status');
 host.replaceChildren(head,tools,status);
 if(!s.loaded&&!s.busy)host.append(workButton('다시 불러오기',()=>loadFacilityBoard(s)));
 const rows=facilityFiltered(s),pages=Math.max(1,Math.ceil(rows.length/10));s.page=Math.min(s.page,pages);
 const list=make('div','facility-list');
 for(const post of rows.slice((s.page-1)*10,s.page*10)){
  const item=make('button','facility-post');item.type='button';
  const meta=make('div','facility-meta');meta.append(make('span','',facilityWorkDate(post.day)+' · '+post.kind+(facilityPlace(post)?' · '+facilityPlace(post):'')),make('span','facility-state',post.status));
  item.append(meta,make('strong','',facilityDisplayTitle(post)),make('small','muted',facilityWriterDate(post)+(post.photos?.length?' · 사진 '+post.photos.length+'장':'')));
  item.disabled=s.busy;item.addEventListener('click',()=>{portalOverlay({reportId:post.id});s.detail=post;s.editor=null;drawFacilityBoard(s);});
  list.append(item);
 }
 if(s.loaded&&!rows.length)list.append(make('p','muted','등록된 보고서가 없습니다.'));
 host.append(list);
 if(pages>1){const nav=make('div','work-tools');nav.append(workButton('이전',()=>{s.page=Math.max(1,s.page-1);drawFacilityBoard(s);}),make('span','',s.page+' / '+pages),workButton('다음',()=>{s.page=Math.min(pages,s.page+1);drawFacilityBoard(s);}));host.append(nav);}
 if(s.detail){
  const p=s.detail,box=make('article','work-editor');
  box.append(make('h3','',facilityDisplayTitle(p)),make('p','muted',facilityWorkDate(p.day)+' · '+p.kind+' · '+p.status+(facilityPlace(p)?' · '+facilityPlace(p):'')),make('p','muted',facilityWriterDate(p)),make('p','work-memo',p.body));
  appendReportPhotos(s,p,box);
  if(p.video){const a=make('a','','YouTube 영상 보기');a.href=p.video;a.target='_blank';a.rel='noopener noreferrer';box.append(a);}
  if(p.edited_at)box.append(make('p','muted','수정 '+new Date(p.edited_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})));
  if(s.loaded&&!s.busy&&facilityWritable()&&s.editableIds.includes(p.id))box.append(workButton('수정',()=>{s.editor={...p,photos:[...(p.photos||[])],edit:true,original:JSON.stringify(p),place:p.room?'호실':facilityPlaces.includes(p.location)?p.location:'기타',other:p.room?'':p.location||'',autoTitle:false};s.detail=null;drawFacilityBoard(s);host.scrollIntoView({block:'start'});}));
  box.append(workButton('닫기',()=>{if(portalState()?.reportId)history.back();else{s.detail=null;drawFacilityBoard(s);}}));host.append(box);
 }
 if(s.editor)drawFacilityEditor(s,host);
}
function toggleFacilityVideo(isOpen,value,confirmRemove){
 if(!isOpen)return {open:true,value};
 if(value.trim()&&!confirmRemove())return {open:true,value};
 return {open:false,value:''};
}
function drawFacilityEditor(s,host){
 const draft=s.editor,box=make('div','facility-compose'),form=make('form','facility-compose-form');
 draft.photos??=[];draft.localPhotos??=new Map();
 const close=()=>{if(s.busy)return;if((draft.title||draft.body||draft.video||draft.photos.length)&&!confirm('작성 중인 내용을 취소할까요?'))return;clearDraftPhotos(draft);s.editor=null;drawFacilityBoard(s);};
 const head=make('div','work-head');head.append(make('h2','',draft.edit?'시설 관리 보고 수정':'시설 관리 보고 작성'),workButton('목록으로',close));box.append(head,make('p','muted',current.building_name));host.append(box);box.append(form);
 const notice=make('p','facility-status muted',s.message);notice.setAttribute('role','status');form.append(notice);
 if(!s.loaded&&!s.busy)form.append(workButton('다시 불러오기',()=>loadFacilityBoard(s)));
 const field=(parent,label,tag,type,initial,opts,cls='')=>{
  const wrap=make('label','compose-field '+cls,label),el=make(tag);if(type)el.type=type;
  if(opts)for(const value of opts){const opt=make('option','',value.label??value);opt.value=value.value??value;el.append(opt);}
  el.value=initial;el.disabled=s.busy||!s.loaded;wrap.append(el);parent.append(wrap);return [el,wrap];
 };
 const meta=make('div','compose-meta');form.append(meta);
 const [day]=field(meta,'날짜','input','date',draft.day||todayKey(),null,'compose-date');day.required=true;
 const [kind]=field(meta,'종류','select',null,draft.kind||facilityKinds[0],facilityKinds.map(k=>({label:facilityKindLabel(k),value:k})),'compose-kind');
 const [state]=field(meta,'상태','select',null,draft.status||'완료',workStates,'compose-state');
 const loc=make('div','compose-meta');form.append(loc);
 const [place]=field(loc,'위치','select',null,draft.place||'계단',facilityPlaces,'compose-place');
 const rooms=(current.units||[]).filter(u=>u.number).map(u=>({value:String(u.number),label:unitCaption(u)}));if(draft.room&&!rooms.some(u=>u.value===draft.room))rooms.push({value:draft.room,label:draft.room});
 const [room,rwrap]=field(loc,'호실','select',null,draft.room||'',[{label:'호실 선택',value:''},...rooms],'compose-place');
 const [other,owrap]=field(loc,'기타 위치','input','text',draft.other||'',null,'compose-other');other.maxLength=80;
 const [title]=field(form,'제목','input','text',draft.title||'');title.maxLength=160;title.placeholder='비워두면 자동 생성';
 const editor=make('div','compose-body'),bar=make('div','compose-toolbar');editor.append(bar);form.append(editor);
 const mediaButton=(label,paths,action,disabled=false)=>{
  const btn=workButton('',action,'compose-media-button');btn.disabled=disabled||s.busy||!s.loaded;btn.setAttribute('aria-label',label);
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'22',height:'22',fill:'none',stroke:'currentColor','stroke-width':'1.7','aria-hidden':'true'}))svg.setAttribute(k,v);
  for(const d of paths){const path=document.createElementNS(ns,'path');path.setAttribute('d',d);svg.append(path);}
  btn.append(svg,make('span','',label));bar.append(btn);return btn;
 };
 const resolved=()=>place.value==='호실'?(room.value?(rooms.find(u=>u.value===room.value)?.label||room.value):'호실'):place.value==='기타'?(other.value.trim()||'기타'):place.value;
 function fillTitle(force=false){
  if(workDayValid(day.value)&&(force||!title.value.trim()||draft.autoTitle)){title.value=facilityTitle(day.value,'',current.building_name,resolved(),kind.value,state.value);draft.autoTitle=true;draft.title=title.value;}
 }
 function capture(){Object.assign(draft,{day:day.value,kind:kind.value,status:state.value,place:place.value,room:room.value,other:other.value,title:title.value,video:video.value,body:body.value});}
 function changeMeta(){rwrap.hidden=place.value!=='호실';owrap.hidden=place.value!=='기타';room.required=place.value==='호실';if(draft.autoTitle)fillTitle();capture();}
 const picker=make('input'),camera=make('input'),preview=make('div','report-photo-grid');
 for(const input of [picker,camera]){input.type='file';input.accept='image/*';input.hidden=true;bar.append(input);}
 picker.multiple=true;camera.setAttribute('capture','environment');
 const choose=async input=>{
  const files=Array.from(input.files||[]);input.value='';if(!files.length||s.busy||!s.loaded)return;
  if(draft.photos.length+files.length>20){notice.textContent='한 보고서에 사진은 최대 20장까지 첨부할 수 있습니다.';return;}
  capture();s.busy=true;notice.textContent='사진 압축 중…';const controls=[...form.querySelectorAll('button,input,textarea,select')];const states=controls.map(x=>x.disabled);controls.forEach(x=>x.disabled=true);
  try{for(const file of files){const p=await compressPhoto(file);if(!facilityActive(s)||s.editor!==draft){URL.revokeObjectURL(p.preview);return;}const id=crypto.randomUUID().replace(/-/g,'');draft.localPhotos.set(id,p);draft.photos.push(id);}notice.textContent='사진 첨부 '+draft.photos.length+'장 · 등록 시 전송합니다.';}
  catch(e){notice.textContent=e.message||'사진을 읽을 수 없습니다.';}
  finally{if(facilityActive(s)&&s.editor===draft){s.busy=false;controls.forEach((x,i)=>x.disabled=states[i]);void paintPhotos();}}
 };
 picker.addEventListener('change',()=>void choose(picker));camera.addEventListener('change',()=>void choose(camera));
 mediaButton('카메라',['M3 6h4l2-2h6l2 2h4v14H3z','M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0'],()=>camera.click());
 mediaButton('갤러리',['M3 4h18v16H3z','M3 17l6-6 4 4 3-3 5 5','M15 8h.01'],()=>picker.click());
 async function paintPhotos(){
  const ids=[...draft.photos];preview.replaceChildren();const original=s.posts.find(p=>p.id===draft.id);let links=[];
  if(ids.some(id=>!draft.localPhotos.has(id))&&original)try{links=await photoLinks(s,original);}catch{}
  if(!preview.isConnected||s.editor!==draft||ids.join(',')!==draft.photos.join(','))return;
  for(const id of ids){
   const tile=make('div','report-photo-tile'),img=make('img');img.alt='첨부 사진';img.loading='lazy';const url=draft.localPhotos.get(id)?.preview||links.find(x=>x.id===id)?.thumb;if(url)img.src=url;tile.append(img,workButton('×',()=>{if(s.busy)return;const p=draft.localPhotos.get(id);if(p)URL.revokeObjectURL(p.preview);draft.localPhotos.delete(id);draft.photos=draft.photos.filter(x=>x!==id);void paintPhotos();}));tile.lastChild.setAttribute('aria-label','이 사진 제거');preview.append(tile);
  }
 }
 const youtube=mediaButton('YouTube',['M3 5h18v14H3z','M10 9l5 3-5 3z'],()=>{
  const next=toggleFacilityVideo(!vwrap.hidden,video.value,()=>confirm('첨부한 YouTube 주소를 삭제할까요?'));
  vwrap.hidden=!next.open;draft.videoOpen=next.open;video.value=next.value;
  youtube.setAttribute('aria-pressed',String(next.open));
  if(next.open){fillTitle();video.focus();}else youtube.focus();
  capture();
 });
 bar.append(make('small','muted','사진 자동 압축 · 최대 2048px WebP'));editor.append(preview);
 const [video,vwrap]=field(editor,'YouTube URL','input','url',draft.video||'');video.maxLength=500;vwrap.hidden=!draft.video&&!draft.videoOpen;youtube.setAttribute('aria-pressed',String(!vwrap.hidden));
 const [body]=field(editor,'보고 내용','textarea',null,draft.body||'');body.rows=12;body.maxLength=10000;body.required=true;body.placeholder='보고 내용을 작성하세요.';
 for(const el of [day,kind,state,place,room,other])el.addEventListener('change',changeMeta);
 title.addEventListener('input',()=>{draft.autoTitle=false;capture();});
 body.addEventListener('focus',()=>fillTitle());body.addEventListener('input',capture);video.addEventListener('input',capture);
 changeMeta();void paintPhotos();
 const actions=make('div','work-actions'),save=make('button','primary',draft.edit?'저장':'등록');save.type='submit';save.disabled=s.busy||!s.loaded;
 actions.append(workButton('취소',close),save);form.append(actions);
 form.addEventListener('submit',e=>{
  e.preventDefault();if(!facilityActive(s)||s.busy||!s.loaded)return;
  fillTitle();capture();
  const post=facilityPost({id:draft.id||(draft.id=crypto.randomUUID()),day:day.value,kind:kind.value,room:place.value==='호실'?room.value:'',location:resolved(),status:state.value,title:facilityTitle(day.value,title.value,current.building_name,resolved(),kind.value,state.value),video:video.value,body:body.value,writer:draft.edit?draft.writer:String(account.username||''),created:draft.edit?draft.created:new Date().toISOString(),photos:draft.photos});
  if(!post){notice.textContent='날짜·제목·본문·YouTube URL을 확인해 주세요.';return;}
  let posts;
  if(draft.edit){
   const original=s.posts.find(p=>p.id===post.id);
   if(!s.editableIds.includes(post.id)||!original||JSON.stringify(original)!==draft.original){notice.textContent='기존 글이 변경되었습니다. 목록에서 원문을 다시 확인하세요. 입력 내용은 유지됩니다.';return;}
   posts=s.posts.map(p=>p.id===post.id?post:p);
  }else{
   if(s.posts.some(p=>p.id===post.id)){s.editor=null;s.message='이미 등록된 보고서입니다.';drawFacilityBoard(s);return;}
   posts=[...s.posts,post];
  }if(new TextEncoder().encode(JSON.stringify({posts})).length>350000){notice.textContent='현재 저장 용량을 초과했습니다. 추가 저장 구조가 필요합니다.';return;}
  void saveFacilityBoard(s,posts);
 });
}
async function saveFacilityBoard(s,posts){
 if(!facilityActive(s)||s.busy||!s.loaded)return;
 s.busy=true;s.message='AWS에 보고서를 저장 중…';drawFacilityBoard(s);
 try{
  await uploadReportPhotos(s,s.editor);
  if(!facilityActive(s)||!s.editor)return;
  const result=await request(facilityPath(s.id),{requestId:crypto.randomUUID(),baseRevision:s.revision,schemaVersion:1,payload:{posts}},'PUT');
  if(!facilityActive(s))return;if(result.revision!==s.revision+1)throw Error('revision');
  const editing=Boolean(s.editor?.edit);clearDraftPhotos(s.editor);s.photoLinks?.clear();facilityCache(s).delete(s.id);s.revision=result.revision;s.editor=null;s.detail=null;s.filter='전체';s.search='';s.page=1;s.message=editing?'수정 완료':'등록 완료';s.busy=false;await loadFacilityBoard(s);
 }catch(e){if(facilityActive(s)){facilityCache(s).delete(s.id);s.loaded=e.status!==409;s.message=e.status===409?'다른 곳에서 보고서가 변경되었습니다. 다시 불러온 뒤 확인해 주세요.':'사진 또는 보고서 저장 실패 · 입력을 유지했습니다. 다시 시도해 주세요.';if(e.status===400&&s.editor?.localPhotos)for(const p of s.editor.localPhotos.values())p.uploaded=false;}}
 finally{if(facilityActive(s)){s.busy=false;drawFacilityBoard(s);}}
}

function updateFooterAccount(){
 const button=$('#admin-login');
 const administrator=Boolean(awsPortalConfig&&awsAccessToken&&account?.role==='site_admin');
 button.textContent=administrator?'관리자페이지':'관리자 로그인';
 button.hidden=!awsPortalConfig||(siteAdminEntry&&!account)||Boolean(account&&!administrator)||(administrator&&!$('#operations').hidden);
}
function navigateAccountHome(){
 if(!account||(awsPortalConfig&&!awsAccessToken))return false;
 if(awsPortalConfig&&account.role==='site_admin'){
  if($('#operations').hidden||$('#operations').classList.contains('cms-active'))void showOperations();
 }else if($('#building-list').hidden)void showBuildings();
 return true;
}
function restoreSignedOutHome(){
 $('#login-form').hidden=false;
 if(siteAdminEntry){$('#login-title').textContent='사이트 관리자 로그인';$('#login-description').textContent='사이트 관리자 계정으로 접속하세요.';}
 updateFooterAccount();
}

function resetLogin(message='',preserveMarker=false){
 navSession='';navBuilding='';navRestore++;if(!document.body.classList.contains('jz-preview-mode'))history.replaceState(null,'',location.pathname+location.search);document.dispatchEvent(new Event('jz-session-ended'));
 clearMembers();
 $('#myinfo-form').reset();$('#myinfo-panel').hidden=true;$('#myinfo-message').textContent='';
 $('#auth-loading').hidden=true;
 $('#operations').hidden=true;$('#operations-open').hidden=true;clearOps();
 if(awsPortalConfig){forgetSession(preserveMarker);awsAccessToken='';directRefreshToken='';authMode='';clearDirectChallenge();}
 clearCleaningDetail();
 epoch++;unmountDetailLocation();if(account){facilityCaches.delete(account);scheduleCaches.delete(account);}account=null;updateConstructionEntry();current=null;buildingRows=[];buildingPage=1;unmountBuildingMap();$('#building-pagination')?.replaceChildren();$('#building-grid').replaceChildren();$('#metrics').replaceChildren();$('#unit-grid').replaceChildren();$('#chart').replaceChildren();$('#clean-list').replaceChildren();$('#clean-days').replaceChildren();$('#clean-summary').textContent='';$('#clean-date').textContent='';$('#clean-month').textContent='';cleanView=null;
 $('#building-list').hidden=true;$('#dashboard').hidden=true;$('#login').hidden=false;$('#admin-login').hidden=!awsPortalConfig;$('#header-role').textContent='';$('#header-role').hidden=true;$('#profile-open').hidden=true;$('#members-open').hidden=true;$('#profile').hidden=true;$('#password-form').reset();$('#profile-user').textContent='';$('#profile-role').textContent='';$('#profile-error').textContent='';$('#login-form').reset();restoreSignedOutHome();$('#error').textContent=message;
}

function moneyOps(value){return value&&Number.isFinite(value.amount)?Number(value.amount).toLocaleString('ko-KR',{maximumFractionDigits:4})+' '+(value.unit||'USD'):'—';}
function opsValue(id,value){$(id).textContent=value==null?'—':String(value);}
function opsStatus(section){return section?.status==='ok'?'조회 완료':section?.status==='pending'?'조회 대기':'조회 불가 · AWS 설정 확인';}
function fillOpsRows(id,rows){
 const el=$(id);el.replaceChildren();
 for(const cells of rows){const tr=make('tr');for(const val of cells)tr.append(make('td','',val==null?'—':String(val)));el.append(tr);}
}
function clearOps(){
 for(const id of ['#ops-credit','#ops-plan','#ops-expiry','#ops-budget','#ops-spend','#ops-forecast','#ops-active','#ops-requests','#ops-bytes','#ops-stamp'])opsValue(id,'—');
 for(const id of ['#ops-budget-state','#ops-credit-state','#ops-traffic-state','#ops-active-state','#ops-cost-state'])opsValue(id,'조회 대기');
 for(const id of ['#ops-traffic-rows','#ops-cost-rows','#ops-asset-rows','#ops-activity-rows','#ops-budget-rows'])$(id).replaceChildren();
 $('#ops-error').textContent='';
}

let memberPage=[],memberCatalog=[],memberCursor=null,memberSelected=null,memberBusy=false;
const memberRolesText={company_admin:'메인관리자',sub_admin:'부관리자',owner:'건물주'};
const allowedMemberRoles=()=>account?.role==='site_admin'?['company_admin']:['sub_admin','owner'];
const canManageMembers=()=>['site_admin','company_admin'].includes(account?.role)&&sessionFeatures?.members;
function clearMembers(){
 memberPage=[];memberCatalog=[];memberCursor=null;memberSelected=null;
 $('#member-rows').replaceChildren();$('#member-form').hidden=true;$('#member-panel').hidden=true;$('#members-view').hidden=true;$('#member-message').textContent='';$('#member-password').value='';$('#member-contact').value='';$('#member-user').value='';$('#member-search').value='';$('#member-scope').replaceChildren();
}
function memberError(error){
 const map={PASSWORD_NOT_PENDING:'이미 정식 비밀번호가 설정된 계정입니다. 내 정보에서 변경하세요.',MEMBER_EXISTS:'이미 등록된 아이디입니다. 목록에서 찾아 관리하세요.',MEMBER_PROTECTED:'현재 계정의 관리 범위에 속하지 않는 회원입니다.',INVALID_MEMBER:'아이디·연락처·권한을 확인하세요.',INVALID_INITIAL_PASSWORD:'비밀번호는 8자 이상, 영문·숫자·특수문자를 포함하고 공백은 없어야 합니다.',INVALID_MEMBER_SCOPE:'담당 건물 또는 회사 범위를 확인하세요.',MEMBER_MAPPING_REQUIRED:'Cognito와 업무 계정의 연결 상태를 확인해야 합니다.'};
 $('#member-message').textContent=map[error.code]||error.message||'회원 정보를 처리하지 못했습니다.';
}
function renderMemberScope(selected=[]){
 const role=$('#member-role').value,values=new Map();
 for(const x of memberCatalog){
  const id=role==='company_admin'?x.companyId:x.id;
  if(id)values.set(id,values.has(id)?values.get(id)+' / '+x.name:x.name);
 }
 const select=$('#member-scope');select.replaceChildren();
 if(role==='company_admin')for(const id of selected)if(!values.has(id))values.set(id,'기존 회사');
 for(const [id,name] of values){const option=make('option','',name+' ('+id+')');option.value=id;option.selected=selected.includes(id);select.append(option);}
 $('#member-scope-note').textContent=role==='company_admin'?'선택한 회사 전체 건물에 접근합니다. 신규 계정에서 미선택하면 독립 회사 ID를 발급합니다.':'선택한 건물에만 접근합니다.';
}
function editMember(member=null){
 memberSelected=member;
 $('#member-form').hidden=false;$('#member-user').value=member?.username||'';$('#member-user').readOnly=!!member;
 const canSetPassword=!member||member.status==='FORCE_CHANGE_PASSWORD';
 $('#member-password').value='';$('#member-password').required=!member;$('#member-password').disabled=!canSetPassword;$('#member-password-row').hidden=!canSetPassword;
 $('#member-contact').value=member?.contact||'';$('#member-contact').required=!member;$('#member-contact').readOnly=!!member;$('#member-initial-note').hidden=!canSetPassword;$('#member-initial-note').textContent=member?'기존 임시 비밀번호를 정식 비밀번호로 변경하려면 입력하세요. 8자 이상, 영문·숫자·특수문자 포함.':'발급한 비밀번호로 바로 로그인합니다. 8자 이상, 영문·숫자·특수문자 포함.';
 const options=$('#member-role');options.replaceChildren();for(const role of allowedMemberRoles()){const option=make('option','',memberRolesText[role]);option.value=role;options.append(option);}
 options.value=allowedMemberRoles().includes(member?.role)?member.role:allowedMemberRoles()[0];
 renderMemberScope(member?.role==='company_admin'?member.companyIds:member?.buildingIds);
 $('#member-form-title').textContent=member?'회원 권한 수정':'회원 발급';
 $('#member-save').textContent='확인';
}
function renderMembers(){
 const tbody=$('#member-rows');tbody.replaceChildren();
 const root=account?.role==='site_admin';
 function title(label,level='parent'){
  const tr=make('tr','member-group '+level),td=make('td','',label);td.colSpan=7;tr.append(td);tbody.append(tr);
 }
 function row(m,depth=0){
  const tr=make('tr',depth?'member-child':'');
  const locked=root?!(m.role==='company_admin'||!m.role):!['sub_admin','owner'].includes(m.role);
  for(const value of [m.username,m.contact,m.roleLabel,m.buildingCount==null?'—':m.buildingCount+'개',m.active&&m.enabled?'사용 중':m.role?'중지':'권한 미등록',m.status==='FORCE_CHANGE_PASSWORD'?'기존 임시 비밀번호 상태':m.status==='CONFIRMED'?'확인 완료':m.status])tr.append(make('td','',value||'—'));
  const actions=make('td');
  const add=(label,fn)=>{const el=make('button','secondary small',label);el.type='button';el.addEventListener('click',fn);actions.append(el);};
  if(!locked){
   add('권한 수정',()=>editMember(m));
   if(m.role)add(m.active&&m.enabled?'사용 중지':'활성화',()=>changeMember({action:m.active&&m.enabled?'disable':'enable',username:m.username},true));
  }else actions.textContent='조회 전용';
  tr.append(actions);tbody.append(tr);
 }
 const groups=new Map();
 if(root){
  const admins=memberPage.filter(m=>m.role==='site_admin');
  if(admins.length){title('사이트 관리자');admins.forEach(m=>row(m));}
  for(const m of memberPage.filter(m=>m.role==='company_admin'))groups.set(m.sub,{name:m.username,main:m,children:[]});
  for(const m of memberPage.filter(m=>m.parentSub&&['sub_admin','owner'].includes(m.role))){
   if(!groups.has(m.parentSub))groups.set(m.parentSub,{name:m.parentUsername||'상위 계정',children:[]});
   groups.get(m.parentSub).children.push(m);
  }
 }else groups.set('self',{name:account.username,children:memberPage});
 for(const group of groups.values()){
  title('메인관리자 · '+group.name);
  if(group.main)row(group.main);
  for(const role of ['sub_admin','owner']){
   const children=group.children.filter(m=>m.role===role);
   title('└ '+memberRolesText[role]+' ('+children.length+'명)','branch');
   children.forEach(m=>row(m,1));
  }
 }
 if(root){
  const unassigned=memberPage.filter(m=>!m.role||(['sub_admin','owner'].includes(m.role)&&!m.parentSub));
  if(unassigned.length){title('소속 미지정 / 기존 계정');unassigned.forEach(m=>row(m));}
 }
 if(!memberPage.length&&!groups.size)title('현재 조회 결과에 회원이 없습니다.');
 $('#member-next').hidden=!memberCursor;
}
async function showMemberDirectory(restore=false){
 hideConstruction();
 if(!awsPortalConfig||!canManageMembers())return;
 if(restore!==true)portalHistory('members');
 ++epoch;unmountBuildingMap();unmountDetailLocation();clearCleaningDetail();clearMembers();
 for(const id of ['#login','#dashboard','#profile','#building-list','#operations','#auth-loading'])$(id).hidden=true;
 $('#members-view').hidden=false;$('#member-panel').hidden=false;updateFooterAccount();
 $('#member-add').textContent=account.role==='site_admin'?'+ 메인관리자 발급':'+ 부관리자 / 건물주 발급';
 await loadMembers();
}
async function loadMembers(append=false){
 if(memberBusy||!canManageMembers())return;
 memberBusy=true;const ticket=epoch;$('#member-panel').hidden=false;$('#member-message').textContent='회원 조회 중…';
 try{
  const query=new URLSearchParams({view:'members',prefix:$('#member-search').value.trim()});
  if(append&&memberCursor)query.set('cursor',memberCursor);
  const data=await request('/api/session?'+query);if(ticket!==epoch)return;
  memberPage=append?[...memberPage,...data.users]:data.users;memberCursor=data.next;memberCatalog=data.buildings||[];
  renderMembers();$('#member-message').textContent='조회 '+memberPage.length+'명'+(data.partial?' · 일부 건물만 표시':'');
 }catch(error){if(ticket===epoch){if(error.status===401||error.status===403)resetLogin(error.message);else memberError(error);}}
 finally{memberBusy=false;}
}
async function changeMember(body,ask=false){
 if(memberBusy||!canManageMembers())return;
 if(ask&&!confirm(body.username+' 계정의 '+({disable:'사용 중지',enable:'활성화'}[body.action])+'를 실행할까요?'))return;
 memberBusy=true;const ticket=epoch;$('#member-save').disabled=true;
 let done=false;
 try{
  const expires=tokenExpiry(awsAccessToken);
  if(expires&&expires-Date.now()<60000)await refreshAccessToken();
  await sessionPost('members',body,true);
  if(ticket!==epoch)return;
  $('#member-form').hidden=true;$('#member-password').value='';$('#member-contact').value='';$('#member-user').value='';memberSelected=null;done=true;
 }catch(error){if(ticket===epoch)memberError(error);}
 finally{memberBusy=false;$('#member-save').disabled=false;}
 if(done&&ticket===epoch){await loadMembers();$('#member-message').textContent=body.action==='create'?'회원 발급 완료. 등록한 비밀번호로 로그인하세요.':'회원 정보 처리 완료.';}
}

async function showOperations(restore=false){
 hideConstruction();
 $('#operations').classList.remove('cms-active');
 if(!awsPortalConfig||account?.role!=='site_admin')return showBuildings(restore);
 updateConstructionEntry();
 if(restore!==true)portalHistory('operations');
 unmountBuildingMap();
 const ticket=++epoch;
 unmountDetailLocation();clearCleaningDetail();
 for(const id of ['#login','#dashboard','#profile','#building-list'])$(id).hidden=true;
 $('#auth-loading').hidden=true;$('#operations').hidden=false;updateFooterAccount();$('#header-role').textContent=account.roleLabel;$('#header-role').hidden=false;$('#profile-open').hidden=false;$('#operations-open').hidden=false;
 clearOps();clearMembers();$('#members-open').hidden=true;$('#ops-refresh').disabled=true;$('#ops-logout-all').hidden=!sessionFeatures?.globalLogout;$('#ops-members').hidden=!sessionFeatures?.members;
 try{
  const data=await request('/api/session?view=operations');if(ticket!==epoch)return;
  const p=data.credit?.value,b=data.budget?.value,traffic=data.traffic?.value?.days||[],active=data.activity?.value?.days||[],cost=data.cost?.value;
  opsValue('#ops-stamp','최근 조회 '+new Date(data.asOf).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}));
  opsValue('#ops-credit',moneyOps(p?.credits));opsValue('#ops-plan',[p?.type,p?.state].filter(Boolean).join(' / ')||'—');
  opsValue('#ops-expiry',p?.expires?new Date(p.expires).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'—');opsValue('#ops-credit-state',opsStatus(data.credit));
  const selected=b?.items?.find(x=>x.period==='MONTHLY'&&x.limit?.unit==='USD'&&x.limit.amount===10)||b?.items?.find(x=>x.period==='MONTHLY');
  opsValue('#ops-budget',moneyOps(selected?.limit));opsValue('#ops-spend',moneyOps(selected?.actual));opsValue('#ops-forecast',moneyOps(selected?.forecast));opsValue('#ops-budget-state',opsStatus(data.budget));
  fillOpsRows('#ops-budget-rows',(b?.items||[]).map(x=>[x.name,x.period,moneyOps(x.limit),moneyOps(x.actual),moneyOps(x.forecast)]));
  opsValue('#ops-active',active.at(-1)?.count??null);opsValue('#ops-active-state',opsStatus(data.activity));
  const latest=traffic.at(-1);opsValue('#ops-requests',latest?.requests?.toLocaleString('ko-KR')??null);opsValue('#ops-bytes',latest?.bytes==null?null:(latest.bytes/1048576).toFixed(2)+' MiB');opsValue('#ops-traffic-state',opsStatus(data.traffic));
  fillOpsRows('#ops-traffic-rows',traffic.map(x=>[x.date,x.requests?.toLocaleString('ko-KR'),x.bytes==null?null:(x.bytes/1048576).toFixed(2),x.errorRate==null?null:x.errorRate.toFixed(2)+'%']));
  fillOpsRows('#ops-activity-rows',active.map(x=>[x.date,x.count]));
  opsValue('#ops-cost-state',opsStatus(data.cost)+(cost?.estimated?' · 추정치':'')+(cost?.partial?' · 일부 결과':''));
  fillOpsRows('#ops-cost-rows',(cost?.items||[]).slice().sort((a,b)=>(b.cost?.amount||0)-(a.cost?.amount||0)).map(x=>[x.service,moneyOps(x.cost)]));
  fillOpsRows('#ops-asset-rows',(data.assets||[]).map(x=>[x.domain,x.registrar,x.dns,x.purchased||'미등록',x.expires||'미등록',x.purchaseCost??'미등록',x.renewalCost??'미등록',x.autoRenew==null?'미등록':x.autoRenew?'사용':'미사용']));
 }catch(error){if(ticket===epoch){if(error.status===401||error.status===403)resetLogin(error.message);else $('#ops-error').textContent='운영 정보를 조회하지 못했습니다. 기존 배포 및 AWS 권한을 확인해 주세요.';}}
 finally{if(ticket===epoch)$('#ops-refresh').disabled=false;}
}

// Page navigation changes only the list; the common map is not recreated.
const buildingPageSize=5;
let buildingRows=[],buildingPage=1,buildingMapCleanup=null;
function buildingPageInfo(rows,requested){
 const total=Math.max(1,Math.ceil(rows.length/buildingPageSize));
 const page=Math.max(1,Math.min(total,Number.isSafeInteger(requested)?requested:1));
 const numbers=[...new Set([1,page-1,page,page+1,total].filter(n=>n>=1&&n<=total))].sort((a,b)=>a-b);
 const tokens=[];
 for(const n of numbers){if(tokens.length&&n-tokens.at(-1)>1)tokens.push('…');tokens.push(n);}
 return {page,total,tokens,rows:rows.slice((page-1)*buildingPageSize,page*buildingPageSize)};
}
function renderBuildingPage(requested){
 const page=buildingPageInfo(buildingRows,requested);buildingPage=page.page;
 const grid=$('#building-grid'),nav=$('#building-pagination');grid.replaceChildren();nav.replaceChildren();
  for(const b of page.rows){
   const card=make('button','building-card');card.type='button';
   card.append(make('strong','',b.building_name));if(b.source==='aws')card.append(make('span','building-service',buildingServiceLabel(b.service_mask)));if(b.address)card.append(make('span','building-address',b.address));if(b.source==='pc-test'){card.append(make('span','pc-sync-label','PC 수신 확인 · 청소 '+b.cleaning_count+'건'),make('span','','마지막 수신 '+new Date(b.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})));}else if(buildingShowsRent(b))card.append(make('span','','전체 '+b.total_units+'호실 · 공실 '+b.vacant_units+'호실'),make('span','building-unpaid','미납 '+won(b.unpaid)));card.append(make('span','building-link','관리 현황 보기 →'));
   card.addEventListener('click',()=>openBuilding(b.id));grid.append(card);
  }

 if(!buildingRows.length)grid.append(make('p','muted','등록된 건물이 없습니다.'));
 nav.hidden=page.total<=1;
 if(nav.hidden)return;
 const add=(label,target,description,disabled=false,current=false,arrow=false)=>{
  const button=make('button','building-page-button'+(arrow?' building-page-arrow':''),label);button.type='button';button.disabled=disabled;
  button.setAttribute('aria-label',description);
  if(current)button.setAttribute('aria-current','page');
  button.addEventListener('click',()=>{portalHistory('list',{page:target});renderBuildingPage(target);});nav.append(button);
 };
 add('«',1,'첫 페이지',page.page===1,false,true);
 add('‹',page.page-1,'이전 페이지',page.page===1,false,true);
 for(const n of page.tokens){
  if(n==='…'){const gap=make('span','building-page-gap','…');gap.setAttribute('aria-hidden','true');nav.append(gap);}
  else add(String(n),n,n+' 페이지',false,n===page.page);
 }
 add('›',page.page+1,'다음 페이지',page.page===page.total,false,true);
 add('»',page.total,'마지막 페이지',page.page===page.total,false,true);
}
function unmountBuildingMap(){
 if(buildingMapCleanup){buildingMapCleanup();buildingMapCleanup=null;}
 $('#building-map-host')?.replaceChildren();
}
function mountBuildingMap(){
 unmountBuildingMap();
 const host=$('#building-map-host'),status=$('#building-map-status');
 const frame=make('iframe','building-map-frame');frame.title='제주집사 공용 관리 물건 지도';
 frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='geolocation';
 status.textContent='공용 지도 연결 중…';
 let timer;
 const pins=buildingRows.filter(b=>b.location?.source==='juso'&&Number.isFinite(b.location.e)&&Number.isFinite(b.location.n)).map(b=>({id:b.id,e:b.location.e,n:b.location.n,name:b.building_name,kind:pinServiceType(b.service_mask),address:b.address||''}));
 const receive=event=>{
  if(event.origin!==location.origin||event.source!==frame.contentWindow)return;
  if(['JZ_MAP_MENU_OPEN','JZ_MAP_MENU_CLOSE'].includes(event.data?.type)){receiveMapMenu(event,pins);return;}
  if(event.data?.type==='JZ_MAP_OPEN'){if(!$('#building-list').hidden&&pins.some(p=>p.id===event.data.id))void openBuilding(event.data.id);return;}
  if(event.data?.type!=='JZ_MAP_STATUS')return;
  const state=event.data.state;
  if(state==='ready'){frame.contentWindow.postMessage({type:'JZ_MAP_PINS',pins},location.origin);restoreMapMenu(portalState());}
  const messages={ready:'지도 타일 연결 중…',ok:pins.length===buildingRows.length?'':('주소·좌표 확인 필요 '+(buildingRows.length-pins.length)+'개'),missing:'서비스 지도 인증 설정 미완료',failed:'지도 타일 수신 실패 · 서비스 인증 또는 네트워크 확인'};
  if(!Object.hasOwn(messages,state))return;
  if(state!=='ready')clearTimeout(timer);frame.classList.add('is-ready');status.textContent=messages[state];
 };
 const unavailable=()=>{status.textContent='공용 지도 연결 실패 · 서비스 배포 및 인증 설정 확인';};
 window.addEventListener('message',receive);
 buildingMapCleanup=()=>{clearTimeout(timer);window.removeEventListener('message',receive);if(navMapFrame===frame)navMapFrame=null;frame.remove();};
 navMapFrame=frame;frame.src='/map.html';host.append(frame);timer=setTimeout(unavailable,12000);
}

async function showBuildings(restore=false){
 hideConstruction();
 const requested=arguments[1]||1;
 restore=restore===true;
 if(!restore)portalHistory('list',{page:1});
 unmountDetailLocation();clearMembers();$('#operations').hidden=true;
 clearCleaningDetail();
 const ticket=++epoch;$('#list-error').textContent='';
 try{
  const data=await request('/api/buildings');if(ticket!==epoch)return;
  for(let next=data.next;next;){
   const page=await request('/api/buildings?after='+encodeURIComponent(next));if(ticket!==epoch)return;
   data.buildings.push(...page.buildings);next=page.next;
  }
  account=account&&account.username===data.account.username&&account.role===data.account.role?account:data.account;updateConstructionEntry();$('#members-open').hidden=!(awsPortalConfig&&account.role==='company_admin'&&sessionFeatures?.members);$('#operations-open').hidden=!(awsPortalConfig&&account.role==='site_admin');current=null;cleanView=null;$('#clean-list').replaceChildren();$('#clean-days').replaceChildren();$('#header-role').textContent=account.roleLabel;$('#header-role').hidden=false;$('#profile-open').hidden=false;$('#profile').hidden=true;$('#password-form').reset();$('#list-role').textContent=account.roleLabel;
  $('#auth-loading').hidden=true;$('#login').hidden=true;$('#dashboard').hidden=true;$('#building-list').hidden=false;updateFooterAccount();
  buildingRows=data.buildings.slice();renderBuildingPage(requested);mountBuildingMap();navBuilding='';if(!restore&&!portalState())portalHistory('list',{page:buildingPage});
 }catch(e){if(ticket!==epoch)return;resetLogin(e.message);}
}
async function openBuilding(id,restore=false){
 hideConstruction();
 if(!restore)portalHistory('building',{id,tab:'overview'});
 const ticket=++epoch;$('#list-error').textContent='';
 try{const data=await request('/api/building?id='+encodeURIComponent(id));if(ticket!==epoch)return;$('#mode').textContent=account.roleLabel+(data.building.source==='aws'?'':data.building.source==='pc-test'?' / PC 수신 테스트':' / 가상 데이터');$('#back-buildings').hidden=false;$('#logout').textContent='로그아웃';navBuilding=id;renderBuilding(data.building);if(!restore&&data.building.source==='pc-test')portalHistory('building',{id,tab:'cleaning'},true);}
 catch(e){if(ticket!==epoch)return;if(e.status===401)resetLogin(e.message);else{if(!restore)portalHistory('list',{page:buildingPage},true);await showBuildings(true,buildingPage);$('#list-error').textContent=e.message;}}
}
$('#login-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');if(btn.disabled)return;btn.disabled=true;$('#error').textContent='';
 if(awsPortalConfig){
  if(authBusy||account||awsAccessToken){btn.disabled=false;return;}
  authBusy=true;const username=$('#user').value.trim(),password=$('#password').value;$('#password').value='';
  $('#admin-login').disabled=true;
  try{await beginDirectLogin(username,password);}catch(error){clearDirectChallenge();$('#error').textContent=error.message;}finally{authBusy=false;btn.disabled=false;$('#admin-login').disabled=false;}
  return;
 }
 const ticket=++epoch;const username=$('#user').value,password=$('#password').value;$('#password').value='';
 try{const data=await request('/api/login',{username,password});if(ticket!==epoch)return;account=data.account;await showBuildings();}
 catch(err){if(ticket===epoch)$('#error').textContent=err.message;}finally{btn.disabled=false;}
});
$('#admin-login').addEventListener('click',async()=>{
 if(!awsPortalConfig||authBusy)return;
 if(awsAccessToken&&account?.role==='site_admin'){await showOperations();return;}
 if(account||awsAccessToken)return;
 authBusy=true;$('#admin-login').disabled=true;
 clearDirectChallenge();$('#password').value='';
 try{await startAwsLogin();}catch{$('#error').textContent='관리자 로그인을 시작할 수 없습니다.';}
 finally{authBusy=false;$('#admin-login').disabled=false;}
});
$('#auth-challenge').addEventListener('submit',async event=>{
 event.preventDefault();if(authBusy||!directSession)return;
 authBusy=true;const button=$('#auth-submit');button.disabled=true;$('#auth-cancel').disabled=true;$('#admin-login').disabled=true;$('#auth-error').textContent='';
 try{await continueDirectLogin();}catch(error){
  if(error.code==='NotAuthorizedException'||error.code==='ExpiredCodeException'){clearDirectChallenge();$('#error').textContent='인증 시간이 만료되었습니다. 다시 로그인해 주세요.';}
  else $('#auth-error').textContent=error.message;
 }finally{authBusy=false;button.disabled=false;$('#auth-cancel').disabled=false;$('#admin-login').disabled=false;}
});
$('#auth-cancel').addEventListener('click',()=>{if(!authBusy)clearDirectChallenge();});
async function logout(){
 if(awsPortalConfig){
  const hosted=authMode==='hosted',refresh=directRefreshToken,remembered=rememberedSession;
  if(remembered){try{await sessionPost('end');}catch{alert('서버 로그아웃을 확인하지 못했습니다. 다시 시도해 주세요.');return;}}
  if(refresh)try{await cognitoCall('RevokeToken',{ClientId:awsPortalConfig.clientId,Token:refresh});}catch{}
  awsAccessToken='';resetLogin();
  if(!hosted)return;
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
   $('#password-form').hidden=true;
   $('#aws-profile-note').hidden=false;
   $('#legacy-profile-note').hidden=true;
   // Keep the neutral initial screen visible during the OAuth callback,
   // never briefly reveal the sign-in form before membership is verified.
   const params=new URLSearchParams(location.search);
   if(!params.has('code')&&!params.has('error')){
    if(hostedAdminEntry)history.replaceState(null,'','/?site-admin=1');
    if(!await restoreRememberedSession()){
     if(hostedAdminEntry){await launchHostedAdmin();return;}
     $('#auth-loading').hidden=true;$('#login').hidden=false;$('#admin-login').hidden=false;if(siteAdminEntry)restoreSignedOutHome();return;
    }
   }else{
    $('#auth-loading-title').textContent='로그인 확인 중';
    $('#auth-loading-message').textContent='인증 및 계정 권한을 확인하고 있습니다.';
    if(!await completeAwsLogin()){resetLogin();return;}
   }
  }else if(!document.body.classList.contains('jz-preview-mode')){
   $('#auth-loading').hidden=true;$('#login').hidden=false;
  }
  const data=await request('/api/session');if(ticket!==epoch)return;account=data.account;if(awsPortalConfig&&(siteAdminEntry||hostedAdminIntent)&&account.role!=='site_admin'){resetLogin('다른 계정으로 로그인되어 있습니다. 사이트 관리자 계정으로 로그인하면 브라우저 계정이 전환됩니다.',!hostedAdminIntent);if(hostedAdminEntry)await launchHostedAdmin();return;}if(awsPortalConfig){sessionFeatures=data.sessionFeatures||null;if(!rememberedSession)await rememberCurrentSession();}
  // The marketing preview checks the same server-verified session without fetching
  // building/operations data or navigating until the visitor chooses the portal.
  if(document.body.classList.contains('jz-preview-mode')){
   lastSessionCheck=Date.now(); // Avoid repeating the just-completed GET /api/session on focus.
   $('#auth-loading').hidden=true;$('#login').hidden=true;
   document.dispatchEvent(new Event('jz-session-ready'));return;
  }
  if(awsPortalConfig&&account.role==='site_admin')await showOperations();else await showBuildings();
 }catch(error){if(ticket===epoch)resetLogin(awsPortalConfig?error.message:'',Boolean(awsPortalConfig&&error.status!==401&&error.status!==403));}
})();

document.addEventListener('jz-enter-management',()=>{
 if(document.body.classList.contains('jz-preview-mode')&&account&&(!awsPortalConfig||awsAccessToken))navigateAccountHome();
});
$('#brand-home').addEventListener('click',event=>{
 if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button>0)return;
 if(authBusy){event.preventDefault();return;}
 if(navigateAccountHome())event.preventDefault();
});
$('#operations-open').addEventListener('click',showOperations);
$('#ops-refresh').addEventListener('click',showOperations);

  // Chromium canvas WebP can contain an automatically generated sRGB ICCP chunk.
  // Keep only the encoded pixels and structural chunks; the server independently validates the resulting envelope.
  async function stripCmsWebpMetadata(blob){
   const bytes=new Uint8Array(await blob.arrayBuffer()),view=new DataView(bytes.buffer);
   const tag=offset=>String.fromCharCode(...bytes.subarray(offset,offset+4));
   if(bytes.length<20||tag(0)!=='RIFF'||tag(8)!=='WEBP'||view.getUint32(4,true)+8!==bytes.length)throw Error('WebP 변환 결과가 올바르지 않습니다.');
   const chunks=[];let length=12,offset=12;
   while(offset+8<=bytes.length){
    const kind=tag(offset),size=view.getUint32(offset+4,true),end=offset+8+size+(size%2);
    if(!size||end>bytes.length)throw Error('WebP 변환 결과가 올바르지 않습니다.');
    if(!['ICCP','EXIF','XMP '].includes(kind)){
     const chunk=bytes.slice(offset,end);
     if(kind==='VP8X'&&size===10)chunk[8]&=~(0x20|0x08|0x04);
     chunks.push(chunk);length+=chunk.length;
    }
    offset=end;
   }
   if(offset!==bytes.length)throw Error('WebP 변환 결과가 올바르지 않습니다.');
   const header=bytes.slice(0,12);new DataView(header.buffer).setUint32(4,length-8,true);
   return new Blob([header,...chunks],{type:'image/webp'});
  }
  function blobBase64(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=reject;r.onload=()=>resolve(String(r.result).split(',')[1]);r.readAsDataURL(blob);});}

// Independent construction management uses its own authenticated view and records.
const constructionApiPath='/api/session/construction';
const constructionHost=make('section');constructionHost.id='construction-view';constructionHost.hidden=true;document.querySelector('main').append(constructionHost);
let constructionState=null,constructionMapCleanup=null;
const constructionAllowed=()=>Boolean(awsPortalConfig&&['site_admin','company_admin','sub_admin'].includes(account?.role));
const constructionAlive=s=>constructionState===s&&s.account===account&&!constructionHost.hidden;
function hideConstruction(){constructionState=null;constructionMapCleanup?.();constructionMapCleanup=null;constructionHost.hidden=true;constructionHost.replaceChildren();}
document.addEventListener('jz-session-ended',hideConstruction);
function constructionField(form,label,type,value='',id=''){
 const field=make(type==='textarea'?'textarea':type==='select'?'select':'input');if(type!=='textarea'&&type!=='select')field.type=type;
 if(id)field.id=id;field.value=value;field.style.width='100%';const wrap=make('label','',label);wrap.append(field);form.append(wrap);return field;
}
function constructionOptions(field,rows,value){field.replaceChildren();for(const [id,label] of rows){const option=make('option','',label);option.value=id;field.append(option);}field.value=value||rows[0]?.[0]||'';}
function constructionMessage(s,message){if(constructionAlive(s))s.status.textContent=message;}
async function constructionRun(s,fn){if(!constructionAlive(s)||s.busy)return;s.busy=true;const buttons=[...constructionHost.querySelectorAll('button:not([disabled])')];buttons.forEach(b=>b.disabled=true);try{await fn();}catch(e){constructionMessage(s,e.status===409?'다른 변경이 먼저 저장됐어. 새로고침 후 다시 시도해 주세요.':e.message||'처리하지 못했습니다.');}finally{s.busy=false;if(constructionAlive(s))buttons.forEach(b=>{if(b.isConnected)b.disabled=false;});}}
async function constructionList(s){
 const rows=[],seen=new Set();let next=null;
 do{const data=await request(constructionApiPath+(next?'?after='+encodeURIComponent(next):''));if(!constructionAlive(s))return;rows.push(...data.sites);s.companies=data.companies||[];next=data.next;if(next){if(seen.has(next))throw Error('현장 목록 조회 실패');seen.add(next);}}while(next);
 s.sites=rows;
}
function mountConstructionMap(s,sites){
 constructionMapCleanup?.();constructionMapCleanup=null;
 const box=make('div','building-map-panel'),status=make('p','muted','지도 연결 중…'),frame=make('iframe','building-map-frame');frame.title='공사 현장 지도';frame.allow='geolocation';frame.referrerPolicy='strict-origin-when-cross-origin';frame.style.height='320px';frame.style.width='100%';
 box.append(make('h2','','현장 위치'),status,frame);s.body.append(box);
 const pins=sites.filter(x=>x.location?.source==='juso').map(x=>({id:x.id,e:x.location.e,n:x.location.n,name:x.name,kind:'(공사)',address:x.address.road||x.address.jibun}));
 const receive=e=>{if(e.origin!==location.origin||e.source!==frame.contentWindow||!constructionAlive(s))return;
  if(e.data?.type==='JZ_MAP_STATUS'){if(e.data.state==='ready'){frame.contentWindow.postMessage({type:'JZ_MAP_PINS',pins},location.origin);frame.classList.add('is-ready');}else if(e.data.state==='ok')status.textContent=pins.length===sites.length?'':'주소 좌표 확인 필요 '+(sites.length-pins.length)+'개';else if(['missing','failed'].includes(e.data.state))status.textContent='지도 인증 또는 연결 확인 필요';}
  if(e.data?.type==='JZ_MAP_OPEN'&&pins.some(p=>p.id===e.data.id))void showConstruction(false,e.data.id);
 };
 window.addEventListener('message',receive);const timer=setTimeout(()=>{if(status.textContent==='지도 연결 중…')status.textContent='지도 인증 또는 연결 확인 필요';},12000);
 constructionMapCleanup=()=>{clearTimeout(timer);window.removeEventListener('message',receive);frame.remove();};
 frame.src='/map.html';
}
async function showConstruction(restore=false,id=null){
 if(!constructionAllowed())return;
 if(restore!==true)portalHistory('construction',id?{siteId:id}:{});
 hideConstruction();unmountBuildingMap();unmountDetailLocation();clearCleaningDetail();clearMembers();++epoch;
 for(const sel of ['#login','#dashboard','#profile','#building-list','#operations','#auth-loading'])$(sel).hidden=true;
 constructionHost.hidden=false;const s={account,siteId:id,sites:[],companies:[],busy:false};constructionState=s;
 const head=make('div','dash-head'),actions=make('div','dash-actions'),titles=make('div');
 titles.append(make('h1','','공사 현장 관리'));actions.append(workButton(id?'현장 목록':'관리 페이지',()=>id?showConstruction(false):navigateAccountHome()),workButton('새로고침',()=>showConstruction(true,id)));head.append(titles,actions);
 s.status=make('p','message');s.status.setAttribute('role','status');s.body=make('div');constructionHost.replaceChildren(head,s.status,s.body);
 await constructionRun(s,async()=>{constructionMessage(s,'불러오는 중…');await constructionList(s);if(!constructionAlive(s))return;
  if(id){await constructionDetail(s);if(constructionAlive(s))renderConstructionDetail(s);}else renderConstructionList(s);
  constructionMessage(s,'');
 });
}
function renderConstructionList(s){
 s.body.replaceChildren();if(s.account.role==='company_admin')s.body.append(workButton('현장 등록',()=>constructionRun(s,()=>constructionSiteForm(s,null)),'primary'));
 const list=make('div','facility-list');for(const site of s.sites){const button=make('button','facility-post');button.type='button';button.append(make('strong','',site.name),make('span','muted',site.status+' · '+(site.address.road||site.address.jibun)),make('small','muted',site.location?'지도 위치 확인됨':'주소 확인 필요'));button.addEventListener('click',()=>showConstruction(false,site.id));list.append(button);}
 if(!s.sites.length)list.append(make('p','muted','등록되거나 배정된 공사 현장이 없어.'));s.body.append(list);mountConstructionMap(s,s.sites);
}
async function constructionDetail(s){
 const logs=[],seen=new Set();let next=null;
 do{const data=await request(constructionApiPath+'?site='+encodeURIComponent(s.siteId)+(next?'&after='+encodeURIComponent(next):''));if(!constructionAlive(s))return;s.site=data.site;logs.push(...data.logs);next=data.next;if(next){if(seen.has(next))throw Error('일지 목록 조회 실패');seen.add(next);}}while(next);
 s.logs=logs.sort((a,b)=>b.day.localeCompare(a.day)||b.updatedAt.localeCompare(a.updatedAt));
}
async function constructionSiteForm(s,site){
 constructionMapCleanup?.();constructionMapCleanup=null;s.body.replaceChildren();
 const form=make('div','panel');form.append(make('h2','',site?'현장 정보 수정':'현장 등록'));s.body.append(form);
 const name=constructionField(form,'현장명','text',site?.name||'','construction-name');name.maxLength=160;name.required=true;
 const road=constructionField(form,'도로명 주소','text',site?.address.road||'','construction-road');road.maxLength=250;
 const jibun=constructionField(form,'지번 주소 (선택)','text',site?.address.jibun||'','construction-jibun');jibun.maxLength=250;
 const state=constructionField(form,'공사 상태','select','','construction-status');constructionOptions(state,['예정','진행 중','완료','보류'].map(x=>[x,x]),site?.status);
 const company=constructionField(form,'소속 회사','select','','construction-company');
 const currentCompany=site?.companyId||s.companies[0];constructionOptions(company,s.companies.map((x,i)=>[x,s.companies.length===1?'내 회사':'회사 '+(i+1)+' · '+x]),currentCompany);company.disabled=!!site;
 const team=make('fieldset');team.append(make('legend','','작업자 배정 (부관리자)'));form.append(team);
 const members=[];let next=null,seen=new Set();
 do{const data=await request('/api/session?view=members'+(next?'&cursor='+encodeURIComponent(next):''));if(!constructionAlive(s))return;members.push(...data.users.filter(x=>x.role==='sub_admin'&&x.active&&x.enabled));next=data.next;if(next){if(seen.has(next))throw Error('작업자 목록 조회 실패');seen.add(next);}}while(next);
 for(const person of members){const label=make('label'),check=make('input');check.type='checkbox';check.value=person.sub;check.style.width='auto';check.checked=site?.workers.includes(person.sub)||false;label.append(check,document.createTextNode(' '+person.username));team.append(label);}
 if(!members.length)team.append(make('p','muted','회원관리에서 부관리자를 먼저 발급하면 배정할 수 있어.'));
 const tools=make('div','work-tools');form.append(tools);tools.append(workButton('저장',()=>constructionRun(s,async()=>{
  if(!name.value.trim()||!(road.value.trim()||jibun.value.trim()))throw Error('현장명과 주소를 입력해 주세요.');
  const result=await request(constructionApiPath,{action:site?'update':'create',...(site?{site:site.id,revision:site.revision}:{}),name:name.value,address:{road:road.value,jibun:jibun.value,building_id:road.value===site?.address.road&&jibun.value===site?.address.jibun?site.address.building_id||'':''},companyId:company.value,status:state.value,workers:[...team.querySelectorAll('input:checked')].map(el=>el.value)});
  if(constructionAlive(s))await showConstruction(false,result.site.id);
 }),'primary'),workButton('취소',()=>showConstruction(true,s.siteId)));
}
function renderConstructionDetail(s){
 s.body.replaceChildren();const site=s.site,top=make('div','panel'),tools=make('div','work-tools');top.append(make('h2','',site.name),make('p','muted',site.status+' · '+(site.address.road||site.address.jibun)),tools);s.body.append(top);
 if(site.canManage)tools.append(workButton('현장 수정',()=>constructionRun(s,()=>constructionSiteForm(s,site))));
 if(site.canWrite)tools.append(workButton('작업일지 작성',()=>constructionLogForm(s,null),'primary'));
 const list=make('div','facility-list');list.append(make('h2','','작업일지'));
 for(const log of s.logs){const item=make('article','panel');item.append(make('h3','',log.day+' · '+log.title),make('p','muted',log.writer),make('p','work-memo',log.body));
  const actions=make('div','work-tools');if(log.canEdit)actions.append(workButton('일지 수정',()=>constructionLogForm(s,log)),workButton('사진 추가',()=>constructionPhotoForm(s,log)));
  if(log.photos.length)actions.append(workButton('사진 '+log.photos.length+'장 보기',()=>constructionRun(s,()=>constructionShowPhotos(s,log,item))));
  item.append(actions);list.append(item);
 }if(!s.logs.length)list.append(make('p','muted','작성된 작업일지가 없어.'));s.body.append(list);mountConstructionMap(s,[site]);
}
function constructionLogForm(s,log){
 constructionMapCleanup?.();constructionMapCleanup=null;s.body.replaceChildren();const form=make('div','panel');form.append(make('h2','',log?'작업일지 수정':'작업일지 작성'));s.body.append(form);
 const day=constructionField(form,'작업 날짜','date',log?.day||new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()),'construction-log-day');
 const title=constructionField(form,'제목','text',log?.title||'','construction-log-title');title.maxLength=160;
 const body=constructionField(form,'작업 내용','textarea',log?.body||'','construction-log-body');body.maxLength=10000;
 form.append(workButton('일지 저장',()=>constructionRun(s,async()=>{if(!workDayValid(day.value)||!title.value.trim()||!body.value.trim())throw Error('날짜, 제목, 내용을 입력해 주세요.');await request(constructionApiPath,{action:log?'update-log':'create-log',site:s.siteId,siteRevision:s.site.revision,...(log?{log:log.id,revision:log.revision}:{}),day:day.value,title:title.value,body:body.value});if(constructionAlive(s))await showConstruction(true,s.siteId);}), 'primary'),workButton('취소',()=>renderConstructionDetail(s)));
}
function constructionPhotoForm(s,log){
 constructionMapCleanup?.();constructionMapCleanup=null;s.body.replaceChildren();const form=make('div','panel');form.append(make('h2','','작업 사진 추가'));s.body.append(form);
 const stage=constructionField(form,'사진 구분','select','','construction-photo-stage');constructionOptions(stage,['작업 전','작업 중','작업 후'].map(x=>[x,x]),'작업 전');
 const caption=constructionField(form,'사진 설명 (선택)','text','','construction-photo-caption');caption.maxLength=300;
 const file=constructionField(form,'사진 선택','file','','construction-photo-file');file.accept='image/jpeg,image/png,image/webp';
 form.append(workButton('사진 저장',()=>constructionRun(s,async()=>{
  if(!file.files[0])throw Error('사진을 선택해 주세요.');const compressed=await compressPhoto(file.files[0]);URL.revokeObjectURL(compressed.preview);
  const normalized=await stripCmsWebpMetadata(compressed.full);if(!constructionAlive(s))return;
  await request(constructionApiPath,{action:'add-photo',site:s.siteId,siteRevision:s.site.revision,log:log.id,revision:log.revision,stage:stage.value,caption:caption.value,image:await blobBase64(normalized)});
  if(constructionAlive(s))await showConstruction(true,s.siteId);
 }),'primary'),workButton('취소',()=>renderConstructionDetail(s)));
}
async function constructionShowPhotos(s,log,item){
 const data=await request(constructionApiPath+'?site='+encodeURIComponent(s.siteId)+'&log='+encodeURIComponent(log.id));if(!constructionAlive(s)||!item.isConnected)return;
 item.querySelector('.construction-photos')?.remove();const gallery=make('div','report-photo-grid construction-photos');
 for(const photo of data.photos){const wrap=make('div','panel'),img=make('img');img.src=photo.url;img.alt=photo.stage;img.loading='lazy';img.referrerPolicy='no-referrer';img.style.width='100%';wrap.append(img,make('strong','',photo.stage),make('p','muted',photo.caption));
  if(log.canEdit)wrap.append(workButton('사진 삭제',()=>{if(confirm('일지에서 사진을 제거할까요?'))constructionRun(s,async()=>{await request(constructionApiPath,{action:'remove-photo',site:s.siteId,siteRevision:s.site.revision,log:log.id,revision:log.revision,photo:photo.id});if(constructionAlive(s))await showConstruction(true,s.siteId);});}));gallery.append(wrap);}
 item.append(gallery);
}
const constructionEntry=workButton('공사 현장 관리',()=>showConstruction());constructionEntry.id='construction-open';constructionEntry.hidden=true;$('#members-open').after(constructionEntry);
const opsConstruction=workButton('공사 현장 관리',()=>showConstruction());$('#ops-buildings').before(opsConstruction);
function updateConstructionEntry(){constructionEntry.hidden=!constructionAllowed();}

 // CMS text editor: authenticated draft and explicit publication.
 const cmsLabels={home:'메인페이지',trust:'위탁관리',cleaning:'청소관리',facility:'시설물관리',catalog:'청소 가격표',media:'사진·영상 관리',history:'게시 이력'};
 const cmsPriceGroups=[['common-regular','건물 정기청소'],['common-special','건물 특별청소'],['exterior','건물 외부청소'],['room','주택 청소']];
 const cmsEmptyCards=()=>({order:cmsPriceGroups.map(([id])=>id),services:{},items:{}});
 const cmsMediaPages=['home','trust','cleaning','facility'];
 const cmsEmptyMedia=()=>Object.fromEntries(cmsMediaPages.map(k=>[k,{hero:null,sections:[]}]));
 let cmsDraft=null,cmsDialog=null;const cmsImagePreviews=new Map();
 function clearCmsPrototype(){for(const url of cmsImagePreviews.values())URL.revokeObjectURL(url);cmsImagePreviews.clear();cmsDraft=null;$('#operations').classList.remove('cms-active');if(cmsDialog){cmsDialog.dispatchEvent(new Event('jz-cms-dispose'));cmsDialog.remove();cmsDialog=null;}}
 document.addEventListener('jz-session-ended',clearCmsPrototype);
 document.addEventListener('jz-leave-management',clearCmsPrototype);
 function openCmsPrototype(fromHistory=false){
  if(account?.role!=='site_admin'||!awsPortalConfig||$('#operations').hidden)return;
  if(fromHistory!==true)portalHistory('cms');
  $('#operations').classList.add('cms-active');
  if(cmsDialog?.isConnected)return;
  if(!cmsDraft){
   const read=(root,selector)=>root?.querySelector(selector)?.textContent.trim()||'';
   const home=document.querySelector('.jz-hero');
   cmsDraft={home:{title:read(home,'h1')||cmsLabels.home,headline:read(home,'.jz-eyebrow'),description:read(home,'.jz-brand-copy p')}};
   for(const [key,id] of Object.entries({trust:'jz-management-title',cleaning:'jz-cleaning-title',facility:'jz-facility-title'})){
    const root=document.getElementById(id)?.closest('.jz-cleaning-title');
    cmsDraft[key]={title:read(root,'h2')||cmsLabels[key],headline:read(root,'.jz-cleaning-lead'),description:read(root,'.jz-cleaning-description')};
   }
  }
  const defaultsRequest=new CustomEvent('jz-catalog-defaults-request',{detail:{catalog:null,itemPhotos:{}}});
  document.dispatchEvent(defaultsRequest);
  const defaultCatalog=defaultsRequest.detail.catalog;
  const defaultGroupText=defaultsRequest.detail.groupText||Object.fromEntries(cmsPriceGroups.map(([id,name],i)=>[id,{name,description:['건물의 공용공간을 정기적으로 관리합니다.','일상 관리만으로 해결하기 어려운 건물 공용공간의 오염을 관리합니다.','건물 외부의 일반 오염을 현장 조건에 맞춰 관리합니다.','입실·퇴실 및 생활 공간에 필요한 청소를 안내합니다.'][i]}]));
  if(!cmsDraft.catalog&&Array.isArray(defaultCatalog))cmsDraft.catalog=structuredClone(defaultCatalog);
  if(!cmsDraft.media)cmsDraft.media=cmsEmptyMedia();if(!cmsDraft.cards)cmsDraft.cards=cmsEmptyCards();if(!cmsDraft.groupText)cmsDraft.groupText=structuredClone(defaultGroupText);
  const initialDraft=structuredClone(cmsDraft);
  const dialog=make('section','cms-workspace');cmsDialog=dialog;dialog.id='cms-workspace';dialog.setAttribute('aria-label','홈페이지 관리');
  const cmsStatus=make('p','muted','저장된 내용을 불러오는 중…');cmsStatus.setAttribute('role','status');
  const toolbar=make('div','cms-toolbar'),titleBox=make('div','cms-toolbar-title');titleBox.append(make('h1','','홈페이지 관리'),cmsStatus);toolbar.append(titleBox);dialog.append(toolbar);
  const mobileTabs=make('div','cms-mobile-tabs'),editTab=make('button','secondary','편집'),previewTab=make('button','secondary','미리보기');
  for(const button of [editTab,previewTab])button.type='button';
  function mobileView(show){dialog.classList.toggle('cms-preview-selected',show);editTab.setAttribute('aria-pressed',String(!show));previewTab.setAttribute('aria-pressed',String(show));}
  editTab.addEventListener('click',()=>mobileView(false));previewTab.addEventListener('click',()=>mobileView(true));mobileTabs.append(editTab,previewTab);mobileView(false);dialog.append(mobileTabs);
  const layout=make('div','cms-layout'),sidebar=make('nav','cms-sidebar'),editor=make('div','cms-editor'),previewPane=make('div','cms-preview-pane');sidebar.setAttribute('aria-label','홈페이지 편집 메뉴');layout.append(sidebar,editor,previewPane);dialog.append(layout);
  const select=make('select','cms-page-select');select.setAttribute('aria-label','편집 페이지');
  const icons={home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',trust:'M4 21V5h11v16M15 10h5v11M2 21h20M8 9h3m-3 4h3m-3 4h3',cleaning:'M12 3v6m-3-3h6M5 13l7-4 7 4-4 8H9zM3 3v4M1 5h4',facility:'M14 6a5 5 0 0 0-6 6l-5 5 4 4 5-5a5 5 0 0 0 6-6l-3 3-4-4z',catalog:'M5 4h14v16H5zM8 8h8m-8 4h8m-8 4h5',media:'M3 5h18v14H3zM3 16l6-6 5 5 3-3 4 4M16 8h.01',history:'M3 12a9 9 0 1 1 3 7M3 6v6h6M12 7v5l3 2'},menuButtons={};
  for(const [key,title] of Object.entries(cmsLabels)){
   const option=make('option','',title);option.value=key;select.append(option);
   const button=make('button','cms-menu-button');button.type='button';
   const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('class','cms-menu-icon');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.6');icon.setAttribute('stroke-linejoin','round');icon.setAttribute('stroke-linecap','round');const path=document.createElementNS(icon.namespaceURI,'path');path.setAttribute('d',icons[key]);icon.append(path);button.append(icon,make('span','',title));
   button.addEventListener('click',()=>{select.value=key;load();});sidebar.append(button);menuButtons[key]=button;
  }
  sidebar.prepend(select);
  const editorHeading=make('h2','cms-editor-heading');editor.append(editorHeading);
  const landingEditor=make('div','cms-fields');editor.append(landingEditor);
  const fields={};
  for(const [key,label,max] of [['title','제목',120],['headline','대표 문구',240],['description','상세 설명',2000]]){
   const wrapper=make('label','',label),field=make(key==='description'?'textarea':'input');field.maxLength=max;wrapper.append(field);landingEditor.append(wrapper);fields[key]=field;
  }
  const previewTop=make('div','cms-preview-top'),device=make('select');device.setAttribute('aria-label','미리보기 기기');
  for(const [value,label] of [['pc','PC 미리보기'],['mobile','모바일 세로'],['landscape','모바일 가로']]){const o=make('option','',label);o.value=value;device.append(o);}
  const previewTools=make('div','cms-preview-tools'),expandPreview=make('button','secondary cms-expand','확대');expandPreview.type='button';expandPreview.setAttribute('aria-pressed','false');expandPreview.addEventListener('click',()=>{const expanded=dialog.classList.toggle('cms-preview-expanded');expandPreview.textContent=expanded?'편집 함께 보기':'확대';expandPreview.setAttribute('aria-pressed',String(expanded));fitPreview();});previewTools.append(device,expandPreview);previewTop.append(make('h2','','실시간 미리보기'),previewTools);
  const previewInfo=make('p','muted','미게시 초안 · 화면 확인 전용'),stage=make('div','cms-preview-stage'),frameHolder=make('div','cms-preview-frame-holder'),frame=make('iframe');
  frame.id='cms-live-preview';frame.title='실제 홈페이지 미리보기';frame.setAttribute('sandbox','allow-same-origin');frame.referrerPolicy='no-referrer';
  frame.srcdoc='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body></body></html>';
  const hiddenToggle=make('input');hiddenToggle.type='checkbox';hiddenToggle.id='cms-catalog-show-hidden';const hiddenToggleLabel=make('label','cms-catalog-show-hidden');hiddenToggleLabel.hidden=true;hiddenToggleLabel.append(hiddenToggle,make('span','','숨김 항목도 보기'));hiddenToggle.addEventListener('change',()=>render());
  frameHolder.append(frame);stage.append(frameHolder);previewPane.append(previewTop,previewInfo,hiddenToggleLabel,stage);
  const sizes=()=>device.value==='mobile'?[390,844]:device.value==='landscape'?[844,390]:[1440,900];
  function fitPreview(){
   const [w,h]=sizes(),scale=Math.min(1,stage.clientWidth/w);
   frame.style.width=w+'px';frame.style.height=h+'px';if(scale<=0)return;
   frame.style.transform='scale('+scale+')';
   frameHolder.style.width=w*scale+'px';frameHolder.style.height=h*scale+'px';
  }
  const resizeObserver=new ResizeObserver(fitPreview);resizeObserver.observe(stage);
  dialog.addEventListener('jz-cms-dispose',()=>resizeObserver.disconnect(),{once:true});
  if(window.matchMedia('(max-width:900px)').matches)device.value='mobile';
  device.addEventListener('change',()=>{fitPreview();render();});
  const pendingImages=new Set(),failedImages=new Set();
  function previewImage(id){
   if(!/^[a-f0-9]{32}$/.test(id))return null;
   if(cmsImagePreviews.has(id))return cmsImagePreviews.get(id);
   if(!pendingImages.has(id)&&!failedImages.has(id)){
    pendingImages.add(id);
    request('/api/session/homepage-cms?image='+encodeURIComponent(id)).then(data=>{
     if(!alive()||typeof data.image!=='string')return;
     const bytes=Uint8Array.from(atob(data.image),c=>c.charCodeAt(0));rememberImage(id,new Blob([bytes],{type:'image/webp'}));render();
    }).catch(()=>{failedImages.add(id);if(alive())statusText('사진 미리보기를 불러오지 못했습니다.');}).finally(()=>pendingImages.delete(id));
   }
   return null;
  }
  function render(){
   if(!alive()||!ready||select.value==='history')return;
   const page=select.value==='media'?mediaPage.value:select.value;fitPreview();
   document.dispatchEvent(new CustomEvent('jz-cms-render-preview',{detail:{frame,portrait:device.value==='mobile',content:cmsDraft,page,groupId:groupSelect.value,imageUrl:previewImage,selectedId:itemSelect.value,showHidden:hiddenToggle.checked,onGroup:pickPreviewGroup,onPick:pickPreviewItem,onAdd:addCatalogItem,onService:pickServiceCard,onReorder:dragCatalog}}));
   fitPreview();
  }
  frame.addEventListener('load',render);
  const serviceCardBox=make('div','cms-fields');landingEditor.append(serviceCardBox);
  const serviceSelect=make('select');serviceSelect.id='cms-service-card';serviceSelect.setAttribute('aria-label','메인 서비스 카드');
  for(const id of ['trust','cleaning','facility']){const option=make('option','',cmsLabels[id]);option.value=id;serviceSelect.append(option);}
  const serviceLabel=make('label','','메인 서비스 카드 사진');serviceLabel.append(serviceSelect);serviceCardBox.append(serviceLabel);
  function makeCardEditor(parent,kind,getId){
   const box=make('div','cms-fields'),image=make('img'),file=make('input'),reset=make('button','secondary','기본 사진/아이콘으로 복원'),flip=make('input'),x=make('input'),y=make('input');
   image.alt='등록된 카드 사진';image.style.width='100%';image.style.aspectRatio='16/9';image.style.objectFit='cover';file.type='file';file.accept='image/jpeg,image/png,image/webp';file.id='cms-'+kind+'-card-file';reset.type='button';reset.id='cms-'+kind+'-card-reset';
   flip.type='checkbox';flip.id='cms-'+kind+'-card-flip';for(const [field,key] of [[x,'x'],[y,'y']]){field.type='range';field.min='0';field.max='100';field.id='cms-'+kind+'-card-'+key;}
   for(const [label,field] of [['사진 변경 (자동 WebP 압축)',file],['가로 위치',x],['세로 위치',y],['좌우 반전',flip]]){const l=make('label','',label);l.append(field);box.append(l);}
   box.prepend(image);box.append(reset);parent.append(box);
   const map=()=>cmsDraft.cards[kind],current=()=>map()[getId()];
   function refresh(){const row=current(),fallback=kind==='items'?defaultsRequest.detail.itemPhotos?.[getId()]||'':'';image.hidden=!image.hasAttribute('src');if(image.dataset.asset!==(row?.asset||'')||(!row&&image.dataset.defaultSrc!==fallback)){showMediaImage(image,row?.asset,fallback);image.dataset.defaultSrc=fallback;}else if(image.hasAttribute('src'))image.hidden=false;image.style.objectPosition=row?((row.flip?100-row.x:row.x)+'% '+row.y+'%'):'';image.style.transform=row?.flip?'scaleX(-1)':'none';x.value=row?.x??50;y.value=row?.y??50;flip.checked=Boolean(row?.flip);control();}
   function control(){const disabled=busy||!ready||!getId();file.disabled=disabled;for(const el of [reset,x,y,flip])el.disabled=disabled||!current();}
   function changed(){dirty=true;refresh();render();statusText();controls();}
   file.addEventListener('change',()=>{const selected=file.files[0],id=getId();file.value='';if(!selected||!id)return;uploadMedia(selected,kind==='services'?[1280,200000,320000]:[720,80000,120000],asset=>{map()[id]={asset,x:50,y:50,flip:false};changed();});});
   reset.addEventListener('click',()=>{delete map()[getId()];changed();});
   for(const field of [x,y,flip])field.addEventListener('input',()=>{const row=current();if(!row)return;row.x=Number(x.value);row.y=Number(y.value);row.flip=flip.checked;changed();});
   return {refresh,control};
  }
  const serviceEditor=makeCardEditor(serviceCardBox,'services',()=>serviceSelect.value);
  serviceSelect.addEventListener('change',()=>serviceEditor.refresh());
  function pickServiceCard(id){if(!alive()||!ready||busy||!['trust','cleaning','facility'].includes(id))return;select.value='home';serviceSelect.value=id;load();revealCatalogEditor();}
  const catalogEditor=make('div');catalogEditor.hidden=true;editor.append(catalogEditor);
  const groupSelect=make('select');groupSelect.id='cms-catalog-group';groupSelect.setAttribute('aria-label','청소 대분류');
  for(const [key,label] of cmsPriceGroups){const option=make('option','',label);option.value=key;groupSelect.append(option);}
  const itemSelect=make('select');itemSelect.id='cms-catalog-item';itemSelect.setAttribute('aria-label','청소 항목');
  const groupLabel=make('label','','대분류'),itemLabel=make('label','','청소 항목');groupLabel.append(groupSelect);itemLabel.append(itemSelect);catalogEditor.append(groupLabel,itemLabel);
  const groupFields={};
  for(const [key,label,max] of [['name','대분류 이름',60],['description','대분류 설명',500]]){
   const wrapper=make('label','',label),field=make(key==='description'?'textarea':'input');field.id='cms-group-'+key;field.maxLength=max;field.style.width='100%';wrapper.append(field);catalogEditor.insertBefore(wrapper,itemLabel);groupFields[key]=field;
  }
  for(const [key,field] of Object.entries(groupFields))field.addEventListener('input',()=>{
   const row=cmsDraft.groupText[groupSelect.value];if(!row||busy||!ready)return;
   row[key]=field.value;
   if(groupSelect.selectedOptions[0])groupSelect.selectedOptions[0].textContent=row.name||'(이름 입력)';
   render();catalogEdited();
  });
  const catalogFields={},priceFields={};
  const perPyeong=make('input');perPyeong.type='checkbox';perPyeong.id='cms-catalog-per-pyeong';
  const defaultPriceOptions=row=>({
   contract:{enabled:false,label:'장기 정기계약',unit:'회당',condition:'',amount:null},
   oneTime:{enabled:true,label:'1회 청소',unit:row?.perPyeong?'평당':'회당',condition:''},
   regular:{enabled:true,label:'정기 청소',unit:'회당',condition:''}
  });
  for(const [key,label,max] of [['name','항목명',120],['summary','간단 설명',500],['note','상세 설명',500]]){
   const wrapper=make('label','',label),field=make(key==='name'?'input':'textarea');field.id='cms-catalog-'+key;field.maxLength=max;field.style.width='100%';wrapper.append(field);catalogEditor.append(wrapper);catalogFields[key]=field;
  }
  const pricingSection=make('div','cms-price-options');
  pricingSection.append(make('h3','','가격표 구성'),make('p','muted','가격 칸을 끄면 고객에게 표시되지 않으며 입력값은 보존됩니다.'));
  catalogEditor.append(pricingSection);
  for(const [key,title] of [['contract','강조 가격 · 장기 정기계약'],['oneTime','1회 청소'],['regular','정기 청소']]){
   const block=make('div','cms-price-option'),heading=make('div','cms-price-unit-heading'),enabled=make('input'),toggle=make('label','cms-price-unit-toggle','표시');
   enabled.type='checkbox';enabled.id='cms-price-'+key+'-enabled';toggle.prepend(enabled);heading.append(make('b','',title),toggle);block.append(heading);
   const label=make('input'),amount=make('input'),condition=make('input');
   label.maxLength=30;label.id='cms-price-'+key+'-label';
   amount.id='cms-catalog-'+key;amount.inputMode='numeric';amount.maxLength=10;amount.placeholder='공란 = 협의';
   condition.id='cms-price-'+key+'-condition';condition.maxLength=100;condition.placeholder='예: 1년 계약, 월 2회';
   const addField=(name,field)=>{const l=make('label','',name);l.append(field);block.append(l);};
   addField('표시 명칭',label);addField('금액 (원)',amount);
   let unit;
   if(key==='oneTime'){unit=perPyeong;const unitLabel=make('label','cms-price-unit-toggle','평당');unitLabel.prepend(unit);block.append(unitLabel);}
   else {unit=make('select');unit.id='cms-price-'+key+'-unit';for(const val of ['회당','평당','월간']){const o=make('option','',val);o.value=val;unit.append(o);}addField('가격 단위',unit);}
   addField('계약 조건 (선택)',condition);
   pricingSection.append(block);priceFields[key]={enabled,label,amount,unit,condition};
  }
  const itemCardEditor=makeCardEditor(catalogEditor,'items',()=>itemSelect.value);
  const catalogRow=()=>cmsDraft.catalog?.find(row=>row.id===itemSelect.value);
  const catalogRows=()=>cmsDraft.catalog?.filter(row=>row.id.startsWith(groupSelect.value+'-'))||[];
  const priceValid=value=>value===null||Number.isSafeInteger(value)&&value>=0&&value<=1000000000;
  const priceOptionsValid=row=>!row.priceOptions||Object.entries(row.priceOptions).every(([key,o])=>o.label.trim()&&o.label.length<=30&&o.condition.length<=100&&(key!=='contract'||priceValid(o.amount)));
  const catalogValid=()=>Object.values(cmsDraft.groupText).every(row=>row.name.trim()&&row.name.length<=60&&row.description.length<=500)&&(!cmsDraft.catalog||(cmsDraft.catalog.length<=200&&cmsDraft.catalog.every(row=>row.name.trim()&&priceValid(row.oneTime)&&priceValid(row.regular)&&priceOptionsValid(row))));
  const catalogActions=make('div','cms-catalog-actions'),addItem=make('button','secondary','+ 항목 추가'),toggleItem=make('button','secondary'),deleteItem=make('button','secondary cms-delete-item','항목 삭제'),upItem=make('button','secondary','↑ 위로'),downItem=make('button','secondary','↓ 아래로');
  for(const button of [addItem,toggleItem,deleteItem,upItem,downItem])button.type='button';
  addItem.id='cms-catalog-add';toggleItem.id='cms-catalog-visibility';deleteItem.id='cms-catalog-delete';upItem.id='cms-catalog-up';downItem.id='cms-catalog-down';
  const visibilityStatus=make('p','muted');visibilityStatus.id='cms-catalog-visibility-status';
  catalogActions.append(addItem,toggleItem,upItem,downItem,deleteItem);catalogEditor.insertBefore(catalogActions,itemLabel.nextSibling);catalogEditor.insertBefore(visibilityStatus,catalogActions.nextSibling);
  const extendedCatalog=()=>{for(const row of cmsDraft.catalog)if(!Object.hasOwn(row,'hidden'))row.hidden=false;};
  function catalogEdited(){
   dirty=true;statusText(catalogValid()?undefined:'대분류 이름, 항목명과 가격을 확인해 주세요. 가격은 0~10억 원 정수 또는 공란만 가능합니다.');controls();
  }
  function renderCatalogPreview(){
   const row=catalogRow();if(!row)return;
   if(itemSelect.selectedOptions[0])itemSelect.selectedOptions[0].textContent=(row.hidden?'[숨김] ':'')+(row.name||'(이름 입력)');
   render();
  }
  function loadCatalogItem(){
   const row=catalogRow();itemCardEditor.refresh();
   for(const [key,field] of Object.entries(catalogFields))field.value=row?.[key]??'';
   const options=row?.priceOptions||defaultPriceOptions(row);
   for(const [key,fields] of Object.entries(priceFields)){
    const o=options[key];fields.enabled.checked=o.enabled;fields.label.value=o.label;fields.condition.value=o.condition;fields.amount.value=(key==='contract'?o.amount:row?.[key])??'';
    if(key==='oneTime')fields.unit.checked=o.unit==='평당';else fields.unit.value=o.unit;
   }
   if(row)renderCatalogPreview();else render();
   if(ready)controls();
  }
  function loadCatalog(selected=itemSelect.value){
   const group=groupSelect.value;groupSelect.replaceChildren();for(const id of cmsDraft.cards.order){const option=make('option','',cmsDraft.groupText[id].name||'(이름 입력)');option.value=id;groupSelect.append(option);}if(cmsDraft.cards.order.includes(group))groupSelect.value=group;
   const groupText=cmsDraft.groupText[groupSelect.value];for(const [key,field] of Object.entries(groupFields))field.value=groupText?.[key]??'';
   itemSelect.replaceChildren();
   for(const row of catalogRows()){const option=make('option','',(row.hidden?'[숨김] ':'')+(row.name||'(이름 입력)'));option.value=row.id;itemSelect.append(option);}
   if([...itemSelect.options].some(o=>o.value===selected))itemSelect.value=selected;
   loadCatalogItem();
  }
  function pickPreviewGroup(id){
   if(!alive()||!ready||busy||!cmsDraft.catalog||!cmsPriceGroups.some(([key])=>key===id))return;
   select.value='catalog';groupSelect.value=id;load();
  }
  function revealCatalogEditor(){
   dialog.classList.remove('cms-preview-expanded');expandPreview.textContent='확대';expandPreview.setAttribute('aria-pressed','false');mobileView(false);fitPreview();
  }
  function pickPreviewItem(id){
   if(!alive()||!ready||busy||select.value!=='catalog')return;
   const row=catalogRows().find(row=>row.id===id);if(!row)return;
   itemSelect.value=id;loadCatalogItem();revealCatalogEditor();
  }
  function addCatalogItem(group=groupSelect.value){
   if(!alive()||!ready||busy||!cmsDraft.catalog||cmsDraft.catalog.length>=200||!cmsPriceGroups.some(([key])=>key===group))return;
   extendedCatalog();select.value='catalog';groupSelect.value=group;
   const id=group+'-new-'+crypto.randomUUID().replace(/-/g,'');
   const row={id,name:'새 청소 항목',summary:'',note:'',oneTime:null,regular:null,hidden:false};
   const last=cmsDraft.catalog.findLastIndex(r=>r.id.startsWith(group+'-'));cmsDraft.catalog.splice(last+1,0,row);
   dirty=true;load();loadCatalog(id);revealCatalogEditor();catalogEdited();catalogFields.name.focus();catalogFields.name.select();
  }
  function shiftCatalogItem(delta){
   if(!ready||busy)return;
   const row=catalogRow(),rows=catalogRows(),index=rows.indexOf(row),next=rows[index+delta];if(!row||!next)return;
   extendedCatalog();const a=cmsDraft.catalog.indexOf(row),b=cmsDraft.catalog.indexOf(next);[cmsDraft.catalog[a],cmsDraft.catalog[b]]=[next,row];
   loadCatalog(row.id);catalogEdited();
  }
  const orderActions=make('div','cms-catalog-actions');
  const orderButtons=[];
  for(const [label,kind,delta] of [['분류 맨 앞','group',-Infinity],['분류 ↑','group',-1],['분류 ↓','group',1],['분류 맨 뒤','group',Infinity],['항목 맨 앞','item',-Infinity],['항목 맨 뒤','item',Infinity]]){
   const button=make('button','secondary',label);button.type='button';button.addEventListener('click',()=>sortCatalog(kind,delta));orderActions.append(button);orderButtons.push([button,kind,delta]);
  }
  catalogEditor.insertBefore(orderActions,itemLabel);
  function sortCatalog(kind,delta){
   const ids=kind==='group'?cmsDraft.cards.order:catalogRows().map(r=>r.id),id=kind==='group'?groupSelect.value:itemSelect.value,index=ids.indexOf(id);
   const next=Math.max(0,Math.min(ids.length-1,index+delta));if(index>=0&&next!==index)dragCatalog(kind,id,ids[next]);
  }
  function dragCatalog(kind,from,to){
   if(!alive()||!ready||busy||from===to)return;
   if(kind==='group'){const list=cmsDraft.cards.order,a=list.indexOf(from),b=list.indexOf(to);if(a<0||b<0)return;list.splice(a,1);list.splice(b,0,from);loadCatalog();}
   else {const rows=catalogRows(),a=rows.findIndex(r=>r.id===from),b=rows.findIndex(r=>r.id===to);if(a<0||b<0)return;extendedCatalog();const list=cmsDraft.catalog,source=list.indexOf(rows[a]),target=list.indexOf(rows[b]);list.splice(source,1);list.splice(target,0,rows[a]);loadCatalog(from);}
   catalogEdited();
  }
  function catalogControls(){
   const row=catalogRow(),rows=catalogRows(),index=rows.indexOf(row),disabled=busy||!ready;
   addItem.disabled=disabled||!cmsDraft.catalog||cmsDraft.catalog.length>=200;
   for(const field of Object.values(catalogFields))field.disabled=disabled||!row;
   itemSelect.disabled=disabled||!rows.length;for(const fields of Object.values(priceFields))for(const field of Object.values(fields))field.disabled=disabled||!row;
   deleteItem.disabled=toggleItem.disabled=disabled||!row;upItem.disabled=disabled||index<=0;downItem.disabled=disabled||index<0||index>=rows.length-1;
   toggleItem.textContent=row?.hidden?'다시 표시':'항목 숨기기';visibilityStatus.textContent=!row?'이 분류에 항목이 없습니다. 항목 추가로 등록할 수 있어요.':row.hidden?'숨김 · 게시 후 고객에게 표시되지 않음':'공개 · 게시 후 고객에게 표시';
   hiddenToggle.disabled=disabled;itemCardEditor.control();serviceEditor.control();serviceSelect.disabled=disabled;
   for(const [button,kind,delta] of orderButtons){const i=kind==='group'?cmsDraft.cards.order.indexOf(groupSelect.value):index,n=kind==='group'?4:rows.length;button.disabled=disabled||i<0||(delta<0?i===0:i===n-1);}
  }
  groupSelect.addEventListener('change',()=>loadCatalog());itemSelect.addEventListener('change',loadCatalogItem);
  addItem.addEventListener('click',()=>addCatalogItem());
  toggleItem.addEventListener('click',()=>{const row=catalogRow();if(!row||busy||!ready)return;extendedCatalog();row.hidden=!row.hidden;loadCatalog(row.id);catalogEdited();});
  deleteItem.addEventListener('click',()=>{
   const row=catalogRow();if(!alive()||!ready||busy||!row)return;
   if(!confirm('“'+row.name+'” 항목을 삭제할까요? 게시 전까지 공개 홈페이지는 유지되며, 게시 이력에서 이전 버전으로 복원할 수 있습니다.'))return;
   const rows=catalogRows(),index=rows.indexOf(row),next=rows[index+1]||rows[index-1];
   extendedCatalog();cmsDraft.catalogMode='editable';
   cmsDraft.catalog.splice(cmsDraft.catalog.indexOf(row),1);delete cmsDraft.cards.items[row.id];
   loadCatalog(next?.id||'');catalogEdited();
  });
  upItem.addEventListener('click',()=>shiftCatalogItem(-1));downItem.addEventListener('click',()=>shiftCatalogItem(1));
  for(const [key,fields] of Object.entries(priceFields)){
   const update=fieldName=>{
    const row=catalogRow();if(!row||busy||!ready)return;
    const opts=row.priceOptions||defaultPriceOptions(row),o=opts[key],field=fields[fieldName];
    if(fieldName==='amount'){
     const value=field.value.trim(),amount=value===''?null:/^\d+$/.test(value)&&priceValid(Number(value))?Number(value):value;
     if(key==='contract'){o.amount=amount;row.priceOptions=opts;}else row[key]=amount;
    }else{
     o[fieldName]=fieldName==='enabled'?field.checked:fieldName==='unit'&&key==='oneTime'?(field.checked?'평당':'회당'):field.value;
     if(fieldName==='unit'&&key==='oneTime')row.perPyeong=field.checked;
     row.priceOptions=opts;
    }
    renderCatalogPreview();catalogEdited();
   };
   for(const name of ['enabled','label','amount','unit','condition'])fields[name].addEventListener(['enabled','unit'].includes(name)?'change':'input',()=>update(name));
  }
  for(const [key,field] of Object.entries(catalogFields))field.addEventListener('input',()=>{
   const row=catalogRow();if(!row||busy||!ready)return;row[key]=field.value;renderCatalogPreview();catalogEdited();
  });
  const mediaEditor=make('div');mediaEditor.hidden=true;editor.append(mediaEditor);
  const mediaPage=make('select');mediaPage.id='cms-media-page';mediaPage.setAttribute('aria-label','미디어 페이지');
  for(const key of cmsMediaPages){const option=make('option','',cmsLabels[key]);option.value=key;mediaPage.append(option);}
  const mediaPageLabel=make('label','','페이지');mediaPageLabel.append(mediaPage);mediaEditor.append(mediaPageLabel);
  const mediaNote=make('p','muted','공개해도 되는 사진만 등록해 주세요. 초안 사진은 게시 전 고객에게 노출되지 않습니다.');mediaEditor.append(mediaNote);
  const heroBox=make('div','panel'),heroImage=make('img');heroImage.alt='배경 사진 미리보기';heroImage.style.width='100%';heroImage.style.maxHeight='180px';heroImage.style.objectFit='cover';
  const heroFile=make('input');heroFile.type='file';heroFile.accept='image/jpeg,image/png,image/webp';heroFile.id='cms-hero-file';
  const heroReset=make('button','secondary','기존 배경으로 복원');heroReset.type='button';heroBox.append(make('h3','','가로형 배경 (PC · 모바일 가로)'),heroImage,heroFile,heroReset);mediaEditor.append(heroBox);
  const portraitBox=make('div','panel'),portraitImage=make('img');portraitImage.alt='세로형 배경 사진';portraitImage.style.width='100%';portraitImage.style.maxHeight='220px';portraitImage.style.objectFit='contain';
  const portraitFile=make('input');portraitFile.type='file';portraitFile.accept=heroFile.accept;portraitFile.id='cms-hero-portrait-file';
  const portraitReset=make('button','secondary','가로 사진 사용');portraitReset.type='button';portraitReset.id='cms-hero-portrait-reset';
  portraitBox.append(make('h3','','세로형 배경 (모바일 · 태블릿 세로)'),make('p','muted','미등록 시 가로형 배경 사용 · 화면 회전에 따라 자동 전환'),portraitImage,portraitFile,portraitReset);mediaEditor.append(portraitBox);
  const heroPositionFields={};
  for(const [key,box] of [['heroPosition',heroBox],['portraitPosition',portraitBox]]){
   const x=make('input'),y=make('input'),reset=make('button','secondary','기본 위치');reset.type='button';
   for(const [field,axis,label] of [[x,'x','가로 초점'],[y,'y','세로 초점']]){
    field.type='range';field.min='0';field.max='100';field.id='cms-'+key+'-'+axis;const wrap=make('label','',label);wrap.append(field);box.append(wrap);
    field.addEventListener('input',()=>{currentMedia()[key]={x:Number(x.value),y:Number(y.value)};mediaChanged();});
   }
   reset.addEventListener('click',()=>{currentMedia()[key]=null;mediaChanged(true);});
   box.append(reset);heroPositionFields[key]={x,y,reset};
  }
  const sectionBox=make('div','panel'),sectionList=make('select');sectionList.id='cms-media-sections';sectionList.setAttribute('aria-label','콘텐츠 목록');sectionList.style.width='100%';
  const sectionKind=make('select');sectionKind.id='cms-media-kind';sectionKind.setAttribute('aria-label','추가할 콘텐츠 종류');
  for(const [key,label] of [['photo','사진'],['video','YouTube 영상'],['text','텍스트']]){const o=make('option','',label);o.value=key;sectionKind.append(o);}
  const addSection=make('button','secondary','콘텐츠 추가'),moveUp=make('button','secondary','위로'),moveDown=make('button','secondary','아래로'),removeSection=make('button','secondary','삭제');
  const sectionActions=make('div');sectionActions.style.display='flex';sectionActions.style.flexWrap='wrap';sectionActions.style.gap='6px';
  for(const b of [addSection,moveUp,moveDown,removeSection])b.type='button';
  sectionActions.append(addSection,moveUp,moveDown,removeSection);
  sectionBox.append(make('h3','','아래로 스크롤하는 콘텐츠'),sectionKind,sectionList,sectionActions);
  const sectionFields=make('div');sectionBox.append(sectionFields);mediaEditor.append(sectionBox);
  const sectionTitle=make('input'),sectionCaption=make('textarea'),sectionVideo=make('input'),sectionPhoto=make('input'),sectionImage=make('img');
  for(const [field,id,label,max] of [[sectionTitle,'title','제목',120],[sectionCaption,'caption','설명',1000],[sectionVideo,'video','YouTube 주소 또는 영상 ID',300]]){
   field.id='cms-section-'+id;field.maxLength=max;field.style.width='100%';const wrapper=make('label','',label);wrapper.append(field);sectionFields.append(wrapper);
  }
  sectionPhoto.id='cms-section-file';sectionPhoto.type='file';sectionPhoto.accept=heroFile.accept;
  sectionImage.alt='콘텐츠 사진 미리보기';sectionImage.style.width='100%';sectionImage.style.maxHeight='180px';sectionImage.style.objectFit='contain';
  sectionFields.append(sectionImage,sectionPhoto);
  const importOpen=make('button','secondary','현장 보고서 사진 불러오기');importOpen.type='button';
  const importPanel=make('div','panel');importPanel.hidden=true;
  const importSource=constructionField(importPanel,'사진 출처','select','','cms-source-kind');constructionOptions(importSource,[['building','관리 건물 보고서'],['construction','완료 공사 현장']],'building');
  const importBuilding=make('select'),importReport=make('select'),importPhoto=make('select');
  for(const [el,id,label] of [[importBuilding,'cms-source-building','현장·건물'],[importReport,'cms-source-report','작업 보고서'],[importPhoto,'cms-source-photo','첨부 사진']]){
   el.id=id;el.setAttribute('aria-label',label);el.style.width='100%';const field=make('label','',label);field.append(el);importPanel.append(field);
  }
  const importPreview=make('img');importPreview.alt='선택한 비공개 현장 사진';importPreview.style.width='100%';importPreview.style.maxHeight='240px';importPreview.style.objectFit='contain';importPreview.referrerPolicy='no-referrer';importPreview.hidden=true;
  const importStage=make('select');importStage.id='cms-source-stage';importStage.setAttribute('aria-label','공개 사진 구분');
  for(const [value,label] of [['','구분 없음'],['작업 전','작업 전'],['작업 후','작업 후']]){const option=make('option','',label);option.value=value;importStage.append(option);}
  const importStatus=make('p','muted','보고서 제목·주소·작성자는 공개 페이지에 복사되지 않습니다.');importStatus.setAttribute('aria-live','polite');
  const importButton=make('button','secondary','선택 사진을 초안에 복사');importButton.type='button';
  const importClose=make('button','secondary','사진 선택 닫기');importClose.type='button';
  importPanel.append(importPreview,importStage,importStatus,importButton,importClose);sectionFields.append(importOpen,importPanel);
  let importTarget='',sourceRecord=null,sourcePhotos=[];
  function sourceOptions(el,placeholder,rows=[]){el.replaceChildren();const empty=make('option','',placeholder);empty.value='';el.append(empty);for(const [id,label] of rows){const o=make('option','',label);o.value=id;el.append(o);}}
  function clearSourcePhoto(){sourcePhotos=[];sourceOptions(importPhoto,'사진 선택');importPreview.hidden=true;importPreview.removeAttribute('src');}
  function resetImport(){importPanel.hidden=true;importTarget='';sourceRecord=null;clearSourcePhoto();sourceOptions(importBuilding,'현장 선택');sourceOptions(importReport,'보고서 선택');importStage.value='';importSource.value='building';}
  resetImport();
  function importControls(){
   const stopped=busy||!ready||importPanel.hidden;
   importOpen.disabled=busy||!ready||currentSection()?.type!=='photo';
   importSource.disabled=stopped;importBuilding.disabled=stopped;importReport.disabled=stopped||!sourceRecord;importPhoto.disabled=stopped||!sourcePhotos.length;importStage.disabled=stopped;
   importClose.disabled=busy;
   importButton.disabled=stopped||!importPhoto.value||importPreview.hidden||!importPreview.complete||!importPreview.naturalWidth||currentSection()?.id!==importTarget;
  }
  importPreview.addEventListener('load',()=>{if(!importPanel.hidden){importStatus.textContent='공개해도 되는 사진인지 직접 확인해 주세요.';importControls();}});
  importPreview.addEventListener('error',()=>{if(!importPanel.hidden){importStatus.textContent='미리보기 실패 · 보고서를 다시 선택해 주세요.';importPreview.hidden=true;importControls();}});
  async function loadImportSites(){
   sourceRecord=null;sourceOptions(importBuilding,'현장 선택');sourceOptions(importReport,'보고서 선택');clearSourcePhoto();importStatus.textContent='현장 목록을 불러오는 중…';
   const rows=[],seen=new Set();let next=null;const construction=importSource.value==='construction';
   do{
    const data=await request((construction?constructionApiPath:'/api/buildings')+(next?'?after='+encodeURIComponent(next):''));if(!alive()||importPanel.hidden)return;
    const list=construction?data.sites.filter(x=>x.status==='완료'):data.buildings;if(!Array.isArray(list))throw Error('현장 목록을 불러오지 못했습니다.');
    rows.push(...list);next=data.next;if(next){if(seen.has(next))throw Error('현장 목록을 불러오지 못했습니다.');seen.add(next);}
   }while(next);
   sourceOptions(importBuilding,'현장 선택',rows.map(b=>[b.id,construction?b.name:b.building_name]));importStatus.textContent=rows.length?'현장을 선택해 주세요.':'선택할 현장이 없습니다.';
  }
  importOpen.addEventListener('click',()=>run(async()=>{
   if(currentSection()?.type!=='photo')return;
   resetImport();importTarget=currentSection().id;importPanel.hidden=false;await loadImportSites();
  }));
  importSource.addEventListener('change',()=>run(loadImportSites));
  importBuilding.addEventListener('change',()=>run(async()=>{
   sourceRecord=null;sourceOptions(importReport,'보고서 선택');clearSourcePhoto();if(!importBuilding.value)return;
   let record;
   if(importSource.value==='construction'){
    const logs=[],seen=new Set();let next=null,revision;
    do{const data=await request(constructionApiPath+'?site='+encodeURIComponent(importBuilding.value)+(next?'&after='+encodeURIComponent(next):''));if(!alive()||importPanel.hidden)return;if(data.site.status!=='완료')throw Error('완료된 현장만 선택할 수 있어.');if(revision!==undefined&&revision!==data.site.revision)throw Error('현장 정보가 변경됐어. 다시 조회해 주세요.');revision=data.site.revision;logs.push(...data.logs);next=data.next;if(next){if(seen.has(next))throw Error('일지 조회 실패');seen.add(next);}}while(next);
    record={revision,posts:logs.map(l=>({...l,photos:l.photos.map(p=>p.id)}))};
   }else try{record=facilityRecord(await request(facilityPath(importBuilding.value)));}catch(e){if(e.status===404){importStatus.textContent='등록된 보고서가 없습니다.';return;}throw e;}
   if(!alive()||importPanel.hidden)return;sourceRecord=record;
   const rows=record.posts.filter(p=>p.photos?.length).sort((a,b)=>b.day.localeCompare(a.day));
   sourceOptions(importReport,'보고서 선택',rows.map(p=>[p.id,p.day+' · '+p.title]));importStatus.textContent=rows.length?'사진이 있는 보고서를 선택해 주세요.':'첨부 사진이 있는 보고서가 없습니다.';
  }));
  importReport.addEventListener('change',()=>run(async()=>{
   clearSourcePhoto();const post=sourceRecord?.posts.find(p=>p.id===importReport.value);if(!post)return;
   const isSite=importSource.value==='construction';const data=await request(isSite?constructionApiPath+'?site='+encodeURIComponent(importBuilding.value)+'&log='+encodeURIComponent(post.id):mediaPath(importBuilding.value)+'?postId='+encodeURIComponent(post.id));
   if(!alive()||importPanel.hidden)return;
   if(!Array.isArray(data.photos))throw Error('사진을 불러오지 못했습니다.');
   sourcePhotos=data.photos.map(p=>isSite?{...p,full:p.url}:p).filter(p=>post.photos.includes(p.id)&&typeof p.full==='string');sourceOptions(importPhoto,'사진 선택',sourcePhotos.map((p,i)=>[p.id,'사진 '+(i+1)+(p.stage?' · '+p.stage:'')]));importStatus.textContent='미리 볼 사진을 선택해 주세요.';
  }));
  importPhoto.addEventListener('change',()=>{
   const photo=sourcePhotos.find(p=>p.id===importPhoto.value);importPreview.hidden=true;importPreview.removeAttribute('src');
   if(photo){if(['작업 전','작업 후'].includes(photo.stage))importStage.value=photo.stage;importPreview.hidden=false;importPreview.src=photo.full;importStatus.textContent='미리보기 로딩 중…';}importControls();
  });
  importClose.addEventListener('click',()=>{resetImport();importControls();});
  dialog.addEventListener('close',()=>{resetImport();importControls();});
  importButton.addEventListener('click',()=>{
   const row=currentSection(),photo=sourcePhotos.find(p=>p.id===importPhoto.value);
   if(!row||row.id!==importTarget||!photo||!sourceRecord||importButton.disabled)return;
   if(!confirm('사진 속 얼굴, 차량번호, 집주소 등 개인정보와 공개 권한을 확인했나요? 선택 사진만 홍보용으로 별도 복사되며 게시 전에는 공개되지 않습니다. 원본을 삭제해도 공개 복사본은 홈페이지 관리에서 따로 제거해야 합니다.'))return;
   run(async()=>{
    const source=importSource.value==='construction'?{action:'import-construction-image',approved:true,siteId:importBuilding.value,logId:importReport.value,photoId:photo.id,siteRevision:sourceRecord.revision,logRevision:sourceRecord.posts.find(p=>p.id===importReport.value).revision}:{action:'import-report-image',approved:true,buildingId:importBuilding.value,postId:importReport.value,photoId:photo.id,reportRevision:sourceRecord.revision};
    const result=await request('/api/session/homepage-cms',source);
    if(!alive()||currentSection()!==row)return;
    row.asset=result.id;if(importStage.value&&!row.title)row.title=importStage.value;resetImport();mediaChanged(true);statusText('사진을 초안에 복사했습니다. 초안 저장 후 게시해야 공개됩니다.');
   });
  });

  const currentMedia=()=>cmsDraft.media[mediaPage.value];
  const currentSection=()=>currentMedia().sections.find(row=>row.id===sectionList.value);
  const defaultHero=page=>page==='home'?document.getElementById('jz-home-photo'):document.getElementById({trust:'jz-management-title',cleaning:'jz-cleaning-title',facility:'jz-facility-title'}[page])?.closest('.jz-cleaning-first')?.querySelector('.jz-landing-photo');
  function youtubeId(value){
   const raw=value.trim();if(/^[A-Za-z0-9_-]{11}$/.test(raw))return raw;
   try{const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password||url.port)return '';
    let id='';if(url.hostname==='youtu.be')id=url.pathname.slice(1);
    else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname))id=url.pathname==='/watch'?url.searchParams.get('v')||'':/^\/(shorts|embed)\//.test(url.pathname)?url.pathname.split('/')[2]:'';
    return /^[A-Za-z0-9_-]{11}$/.test(id)?id:'';
   }catch{return '';}
  }
  function mediaValid(){return cmsMediaPages.every(p=>cmsDraft.media[p].sections.every(r=>r.type==='photo'?/^[a-f0-9]{32}$/.test(r.asset):r.type==='video'?/^[A-Za-z0-9_-]{11}$/.test(r.asset):Boolean(r.title.trim()||r.caption.trim())));}
  function rememberImage(id,blob){
   if(cmsImagePreviews.has(id))return cmsImagePreviews.get(id);
   const url=URL.createObjectURL(blob);cmsImagePreviews.set(id,url);return url;
  }
  function showMediaImage(img,id,fallback=''){
   img.dataset.asset=id||'';img.hidden=true;img.removeAttribute('src');
   if(!id){if(fallback){img.src=fallback;img.hidden=false;}return;}
   const use=url=>{if(alive()&&img.dataset.asset===id){img.src=url;img.hidden=false;}};
   if(cmsImagePreviews.has(id)){use(cmsImagePreviews.get(id));return;}
   request('/api/session/homepage-cms?image='+encodeURIComponent(id)).then(data=>{
    if(!alive()||img.dataset.asset!==id||typeof data.image!=='string')return;
    const bytes=Uint8Array.from(atob(data.image),c=>c.charCodeAt(0));use(rememberImage(id,new Blob([bytes],{type:'image/webp'})));
   }).catch(()=>{if(alive()&&img.dataset.asset===id)statusText('사진 미리보기를 불러오지 못했습니다.');});
  }
  function loadSection(){
   const row=currentSection();sectionFields.hidden=!row;
   if(!row){resetImport();return;}
   if(row.id!==importTarget||row.type!=='photo')resetImport();importOpen.hidden=row.type!=='photo';
   sectionTitle.value=row.title;sectionCaption.value=row.caption;
   sectionVideo.parentElement.hidden=row.type!=='video';sectionVideo.value=row.type==='video'?(row.asset||''):'';
   sectionPhoto.hidden=row.type!=='photo';sectionImage.hidden=row.type!=='photo';
   if(row.type==='photo')showMediaImage(sectionImage,row.asset);else sectionImage.dataset.asset='';
  }
  function loadMedia(){
   const page=currentMedia(),selected=sectionList.value;
   const original=defaultHero(mediaPage.value);showMediaImage(heroImage,page.hero,original?.dataset.cmsOriginal||original?.getAttribute('src')||'');
   showMediaImage(portraitImage,page.heroPortrait);
   for(const [key,fields] of Object.entries(heroPositionFields)){
    fields.x.value=page[key]?.x??(key==='portraitPosition'?page.heroPosition?.x:undefined)??50;fields.y.value=page[key]?.y??(key==='portraitPosition'?page.heroPosition?.y:undefined)??(key==='portraitPosition'&&mediaPage.value==='cleaning'?100:50);
   }
   sectionBox.hidden=mediaPage.value==='home';sectionList.replaceChildren();
   for(const [i,row] of page.sections.entries()){const opt=make('option','',(i+1)+'. '+({photo:'사진',video:'영상',text:'텍스트'}[row.type])+' · '+(row.title||'제목 없음'));opt.value=row.id;sectionList.append(opt);}
   if([...sectionList.options].some(x=>x.value===selected))sectionList.value=selected;
   loadSection();render();
  }
  function mediaChanged(refresh=false){dirty=true;if(refresh)loadMedia();else render();statusText(mediaValid()?undefined:'사진, 영상 주소 또는 텍스트 내용을 입력해 주세요.');controls();}
  mediaPage.addEventListener('change',()=>{loadMedia();controls();});sectionList.addEventListener('change',()=>{loadSection();controls();});
  addSection.addEventListener('click',()=>{
   const rows=currentMedia().sections;if(mediaPage.value==='home'||rows.length>=6)return;
   rows.push({id:crypto.randomUUID().replace(/-/g,''),type:sectionKind.value,title:'',caption:'',asset:''});
   loadMedia();sectionList.value=rows.at(-1).id;loadSection();mediaChanged();
  });
  function shiftSection(delta){const rows=currentMedia().sections,i=rows.findIndex(row=>row.id===sectionList.value),next=i+delta;if(i<0||next<0||next>=rows.length)return;[rows[i],rows[next]]=[rows[next],rows[i]];mediaChanged(true);}
  moveUp.addEventListener('click',()=>shiftSection(-1));moveDown.addEventListener('click',()=>shiftSection(1));
  removeSection.addEventListener('click',()=>{const rows=currentMedia().sections,i=rows.findIndex(row=>row.id===sectionList.value);if(i<0||!confirm('이 콘텐츠를 삭제할까요? 게시 전까지 공개 페이지는 유지됩니다.'))return;rows.splice(i,1);mediaChanged(true);});
  heroReset.addEventListener('click',()=>{currentMedia().hero=null;mediaChanged(true);});
  portraitReset.addEventListener('click',()=>{currentMedia().heroPortrait=null;mediaChanged(true);});
  sectionTitle.addEventListener('input',()=>{const row=currentSection();if(row){row.title=sectionTitle.value;if(sectionList.selectedOptions[0])sectionList.selectedOptions[0].textContent=({photo:'사진',video:'영상',text:'텍스트'}[row.type])+' · '+(row.title||'제목 없음');mediaChanged();}});
  sectionCaption.addEventListener('input',()=>{const row=currentSection();if(row){row.caption=sectionCaption.value;mediaChanged();}});
  sectionVideo.addEventListener('input',()=>{const row=currentSection();if(row){row.asset=youtubeId(sectionVideo.value);mediaChanged();}});
  async function uploadMedia(file,profile,onUploaded){
   if(!file||!onUploaded)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)){statusText('JPG, PNG, WebP 사진만 선택해 주세요.');return;}
   if(!confirm('공개 홈페이지용 사진이며 개인정보가 포함되지 않았는지 확인했나요? 사진은 게시 전까지 비공개입니다.'))return;
   await run(async()=>{
    const compressed=await compressPhoto(file,profile);URL.revokeObjectURL(compressed.preview);
    if(!alive())return;
    const normalized=await stripCmsWebpMetadata(compressed.full);
    const image=await blobBase64(normalized);
    if(!alive())return;
    const result=await request('/api/session/homepage-cms',{action:'upload-image',image,approved:true});
    if(!alive())return;
    rememberImage(result.id,normalized);onUploaded(result.id);
   });
  }
  heroFile.addEventListener('change',()=>{const file=heroFile.files[0];heroFile.value='';const target=currentMedia();uploadMedia(file,undefined,id=>{target.hero=id;mediaChanged(true);});});
  portraitFile.addEventListener('change',()=>{const file=portraitFile.files[0];portraitFile.value='';const target=currentMedia();uploadMedia(file,undefined,id=>{target.heroPortrait=id;mediaChanged(true);});});
  sectionPhoto.addEventListener('change',()=>{const file=sectionPhoto.files[0];sectionPhoto.value='';const target=currentSection();if(target)uploadMedia(file,undefined,id=>{target.asset=id;mediaChanged(true);});});
  function mediaControls(){
   const disabled=busy||!ready;const page=currentMedia(),row=currentSection(),i=page.sections.indexOf(row);
   importControls();
   for(const el of [mediaPage,heroFile,heroReset,portraitFile,portraitReset,sectionList,sectionKind,sectionTitle,sectionCaption,sectionVideo,sectionPhoto])el.disabled=disabled;
   addSection.disabled=disabled||mediaPage.value==='home'||page.sections.length>=6;removeSection.disabled=disabled||!row;moveUp.disabled=disabled||i<1;moveDown.disabled=disabled||i<0||i>=page.sections.length-1;heroReset.disabled=disabled||!page.hero;portraitReset.disabled=disabled||!page.heroPortrait;for(const fields of Object.values(heroPositionFields))for(const el of Object.values(fields))el.disabled=disabled;
  }
  function load(){
   const option=[...select.options].find(o=>o.value==='catalog');option.disabled=!cmsDraft.catalog;
   if(select.value==='catalog'&&!cmsDraft.catalog)select.value='home';
   const priceMode=select.value==='catalog',mediaMode=select.value==='media',historyMode=select.value==='history';
   landingEditor.hidden=priceMode||mediaMode||historyMode;catalogEditor.hidden=!priceMode;mediaEditor.hidden=!mediaMode;historyEditor.hidden=!historyMode;
   if(historyMode){dialog.classList.remove('cms-preview-expanded');expandPreview.textContent='확대';expandPreview.setAttribute('aria-pressed','false');}
   previewPane.hidden=historyMode;layout.classList.toggle('cms-history-mode',historyMode);editorHeading.textContent=cmsLabels[select.value];
   hiddenToggleLabel.hidden=!priceMode;previewInfo.textContent=priceMode?'미게시 초안 · 가격표 카드를 누르면 편집할 수 있어':'미게시 초안 · 화면 확인 전용';
   for(const [key,button] of Object.entries(menuButtons))button.setAttribute('aria-current',key===select.value?'page':'false');
   if(historyMode)return;
   if(mediaMode){loadMedia();return;}
   if(priceMode){loadCatalog();return;}
   serviceCardBox.hidden=select.value!=='home';if(!serviceCardBox.hidden)serviceEditor.refresh();
   for(const key of Object.keys(fields))fields[key].value=cmsDraft[select.value][key];render();
  }
  select.addEventListener('change',load);
  for(const [key,field] of Object.entries(fields))field.addEventListener('input',()=>{cmsDraft[select.value][key]=field.value;render();});
  const close=make('button','secondary','운영 관리로');close.type='button';close.addEventListener('click',()=>{if(!busy)showOperations();});
  const actions=make('div','cms-toolbar-actions');
  const save=make('button','secondary','초안 저장'),publish=make('button','primary','게시'),reload=make('button','secondary','다시 불러오기'),restore=make('button','secondary','이전 버전 복원');
  const version=make('input');version.type='number';version.min='1';version.step='1';version.placeholder='복원할 버전 번호';version.setAttribute('aria-label','복원할 버전');
  for(const btn of [save,publish,reload,restore])btn.type='button';
  actions.append(close,reload,save,publish);toolbar.append(actions);
  const historyEditor=make('div','cms-fields');historyEditor.hidden=true;
  const historyNote=make('p','muted','이전 게시본의 버전 번호를 입력하면 새 게시 버전으로 복원합니다. 현재 초안은 변경되지 않습니다.');
  const versionLabel=make('label','','복원할 버전');versionLabel.append(version);historyEditor.append(historyNote,versionLabel,restore);editor.append(historyEditor);
  let publishedVersion=0,draftRevision=0,ready=false,busy=false,dirty=false;
  const alive=()=>cmsDialog===dialog&&dialog.isConnected&&account?.role==='site_admin';
  function controls(){
   for(const field of [...Object.values(fields),select,device,groupSelect,itemSelect,...Object.values(groupFields),...Object.values(catalogFields)])field.disabled=busy||!ready;
   for(const [key,button] of Object.entries(menuButtons))button.disabled=busy||!ready||(key==='catalog'&&!cmsDraft.catalog);
   mediaControls();catalogControls();close.disabled=busy;
   const valid=catalogValid()&&mediaValid();
   save.disabled=busy||!ready||!valid||(!dirty&&draftRevision>0);
   publish.disabled=busy||!ready||!valid;
   dialog.classList.toggle('cms-busy',busy);
   publish.title=busy?'처리 중':!ready?'내용을 불러오는 중':!valid?'입력 항목을 확인해 주세요':dirty||!draftRevision?'현재 변경을 저장하고 공개 홈페이지에 게시':'저장된 초안을 공개 홈페이지에 게시';
   version.disabled=restore.disabled=busy||!ready||dirty||!publishedVersion;
   version.max=String(publishedVersion);reload.disabled=busy;
  }
  function statusText(message){cmsStatus.textContent=message||('게시 v'+publishedVersion+' · 초안 v'+draftRevision+(dirty?' · 저장하지 않은 변경 있음':''));}
  function cmsFailure(err){statusText(err.status===409?'다른 변경이 먼저 저장되었습니다. 다시 불러온 후 수정해 주세요.':err.message||'홈페이지 관리 연결에 실패했습니다.');}
  async function run(task){if(busy)return;busy=true;controls();try{await task();}catch(err){if(alive())cmsFailure(err);}finally{busy=false;if(alive())controls();}}
  async function fetchAdmin(){await run(async()=>{
    ready=false;controls();const data=await request('/api/session/homepage-cms');
    if(!alive())return;
    publishedVersion=data.published.version;draftRevision=data.draft?.revision||0;
    cmsDraft=structuredClone(data.draft?.content||data.published?.content||initialDraft);
    if(!cmsDraft.catalog&&Array.isArray(defaultCatalog))cmsDraft.catalog=structuredClone(defaultCatalog);
    if(!cmsDraft.media)cmsDraft.media=cmsEmptyMedia();if(!cmsDraft.cards)cmsDraft.cards=cmsEmptyCards();if(!cmsDraft.groupText)cmsDraft.groupText=structuredClone(defaultGroupText);
    ready=true;dirty=false;failedImages.clear();load();statusText();
  });}
  for(const field of Object.values(fields))field.addEventListener('input',()=>{dirty=true;statusText();controls();});
  async function saveDraft(){
    statusText('초안 저장 중…');
    let result;
    try{result=await request('/api/session/homepage-cms',{action:'save-draft',expectedVersion:publishedVersion,draftRevision,content:cmsDraft});}
    catch(err){
     if(alive())statusText('초안 저장 실패 · 현재 화면의 수정 내용 유지 · '+(err.status===409?'다른 변경이 먼저 저장되었습니다. 다시 불러오기 전 수정 내용을 확인해 주세요.':err.message||'다시 시도해 주세요.'));
     return false;
    }
    if(!alive())return false;
    draftRevision=result.revision;dirty=false;statusText();return true;
  }
  save.addEventListener('click',()=>run(async()=>{
    if(!ready||!catalogValid()||!mediaValid())return;
    await saveDraft();
  }));
  publish.addEventListener('click',()=>{
    if(busy||!ready||!catalogValid()||!mediaValid())return;
    const needsSave=dirty||!draftRevision;
    if(!confirm(needsSave?'현재 변경 내용을 저장하고 공개 홈페이지에 게시할까요?':'저장한 초안을 공개 홈페이지에 게시할까요?'))return;
    run(async()=>{
     if(needsSave&&!await saveDraft())return;
     if(!alive())return;
     statusText('게시 중…');
     let result;
     try{result=await request('/api/session/homepage-cms',{action:'publish',expectedVersion:publishedVersion,draftRevision,confirm:true});}
     catch(err){
      if(alive()){
       const reason=err.status===409?'다른 변경이 먼저 저장되었습니다. 다시 불러온 후 확인해 주세요.':err.message||'홈페이지 관리 연결에 실패했습니다.';
       statusText('초안 v'+draftRevision+' 저장됨 · 게시 실패: '+reason);
      }
      return;
     }
     if(!alive())return;publishedVersion=result.version;statusText('게시 완료 · v'+publishedVersion);
     document.dispatchEvent(new Event('jz-homepage-published'));
    });
  });
  restore.addEventListener('click',()=>{const target=Number(version.value);if(!Number.isSafeInteger(target)||target<1||target>publishedVersion){statusText('복원할 기존 버전을 입력해 주세요.');return;}if(!confirm('게시본 v'+target+'을 새 버전으로 복원할까요? 기존 초안은 그대로 유지됩니다.'))return;run(async()=>{
    const result=await request('/api/session/homepage-cms',{action:'restore',expectedVersion:publishedVersion,version:target,confirm:true});
    if(!alive())return;publishedVersion=result.version;statusText('복원 완료 · v'+publishedVersion+' · 기존 초안 유지');
    document.dispatchEvent(new Event('jz-homepage-published'));
  });});
  reload.addEventListener('click',()=>{if(!dirty||confirm('저장하지 않은 변경을 버리고 다시 불러올까요?'))fetchAdmin();});
  $('#operations').append(dialog);load();controls();fetchAdmin();
 }
 const cmsPrototypeButton=make('button','secondary small','홈페이지 관리');cmsPrototypeButton.type='button';
 $('#ops-refresh').before(cmsPrototypeButton);cmsPrototypeButton.addEventListener('click',openCmsPrototype);

$('#ops-buildings').addEventListener('click',showBuildings);
$('#ops-logout').addEventListener('click',logout);
$('#ops-members').addEventListener('click',showMemberDirectory);
$('#members-open').addEventListener('click',showMemberDirectory);
$('#member-back').addEventListener('click',()=>navigateAccountHome());
$('#member-logout').addEventListener('click',logout);
$('#member-find').addEventListener('click',()=>loadMembers());
$('#member-next').addEventListener('click',()=>loadMembers(true));
$('#member-add').addEventListener('click',()=>editMember());
$('#member-cancel').addEventListener('click',()=>{$('#member-form').hidden=true;$('#member-password').value='';$('#member-contact').value='';$('#member-user').value='';memberSelected=null;});
$('#member-role').addEventListener('change',()=>renderMemberScope());
$('#member-form').addEventListener('submit',event=>{
 event.preventDefault();
 const body={action:memberSelected?'update':'create',username:$('#member-user').value.trim(),role:$('#member-role').value,scope:Array.from($('#member-scope').selectedOptions,o=>o.value)};
 if(!memberSelected){body.password=$('#member-password').value;body.contact=$('#member-contact').value.trim();}else if(memberSelected.status==='FORCE_CHANGE_PASSWORD'&&$('#member-password').value){body.password=$('#member-password').value;}
 $('#member-password').value='';
 void changeMember(body);
});
$('#ops-logout-all').addEventListener('click',async()=>{
 if(!sessionFeatures?.globalLogout||account?.role!=='site_admin'||!confirm('현재 관리자 계정을 포함한 모든 사용자의 기존 로그인을 종료할까요?'))return;
 const btn=$('#ops-logout-all');btn.disabled=true;
 try{
  const expires=tokenExpiry(awsAccessToken);
  if(expires&&expires-Date.now()<60000)await refreshAccessToken();
  const result=await sessionPost('logout-all',{confirm:true},true);
  if(!result.loggedOutAll)throw Error('강제 로그아웃 결과를 확인할 수 없습니다.');
  try{await sessionPost('end');}catch{}
  const hosted=authMode==='hosted';resetLogin('모든 사용자 로그아웃을 실행했습니다.');
  if(hosted){const url=new URL('/logout',awsPortalConfig.loginOrigin);url.search=new URLSearchParams({client_id:awsPortalConfig.clientId,logout_uri:location.origin+'/'});location.assign(url);}
 }catch(error){$('#ops-error').textContent=error.message;}finally{btn.disabled=false;}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkActiveSession();});
window.addEventListener('focus',()=>void checkActiveSession());
setInterval(()=>void checkActiveSession(),60000);
async function showProfile(restore=false){
 hideConstruction();
 if(!account)return;
 if(restore!==true)portalHistory('profile');
 unmountBuildingMap();clearMembers();
 clearCleaningDetail();
 const ticket=++epoch;
 try{const data=await request('/api/session');if(ticket!==epoch)return;account=data.account;if(awsPortalConfig)sessionFeatures=data.sessionFeatures||null;$('#password-form').hidden=!!awsPortalConfig&&!sessionFeatures?.changePassword;$('#profile-user').textContent=account.username;$('#profile-role').textContent=account.roleLabel;$('#password-form').reset();$('#profile-error').textContent='';unmountDetailLocation();$('#login').hidden=true;$('#building-list').hidden=true;$('#dashboard').hidden=true;$('#operations').hidden=true;$('#profile').hidden=false;updateFooterAccount();$('#myinfo-panel').hidden=!(awsPortalConfig&&sessionFeatures?.myInfo);$('#myinfo-form').reset();$('#myinfo-message').textContent='';if(!$('#myinfo-panel').hidden){try{const result=await request('/api/session?view=myinfo');if(ticket===epoch)fillMyInfo(result.info);}catch(err){if(ticket===epoch)$('#myinfo-message').textContent='내 정보를 불러오지 못했습니다.';}}}
 catch(e){if(ticket===epoch)resetLogin(e.message);}
}
$('#profile-open').addEventListener('click',()=>showProfile());
function fillMyInfo(info){for(const key of ['contact','email','address'])$('#myinfo-'+key).value=info?.[key]||'';}
$('#myinfo-form').addEventListener('submit',async event=>{
 event.preventDefault();if(!awsPortalConfig||!account||!sessionFeatures?.myInfo)return;
 const btn=$('#myinfo-save'),ticket=epoch;if(btn.disabled)return;btn.disabled=true;
 $('#myinfo-message').textContent='';
 try{
  const result=await request('/api/session/members',{action:'self-info',contact:$('#myinfo-contact').value.trim(),email:$('#myinfo-email').value.trim(),address:$('#myinfo-address').value.trim()});
  if(ticket===epoch){fillMyInfo(result.info);$('#myinfo-message').textContent='내 정보를 저장했습니다.';}
 }catch(error){if(ticket===epoch)$('#myinfo-message').textContent=error.code==='INVALID_MY_INFO'?'연락처·이메일·주소를 확인하세요.':error.message;}
 finally{btn.disabled=false;}
});
$('#profile-back').addEventListener('click',()=>{navigateAccountHome();});
$('#password-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');if(btn.disabled)return;
 const currentPassword=$('#current-password').value,newPassword=$('#new-password').value,confirm=$('#confirm-password').value;
 if(newPassword!==confirm){$('#profile-error').textContent='새 비밀번호 확인이 일치하지 않습니다.';return;}
 if(newPassword===currentPassword){$('#profile-error').textContent=messages.PASSWORD_UNCHANGED;return;}
 if(awsPortalConfig&&!validNewPassword(newPassword)){$('#profile-error').textContent='새 비밀번호는 8자 이상, 영문·숫자·특수문자를 포함하고 공백은 없어야 합니다.';return;}
 btn.disabled=true;$('#profile-error').textContent='';e.currentTarget.reset();const ticket=++epoch;
 try{
  if(awsPortalConfig){
   if(!sessionFeatures?.changePassword)throw Error('비밀번호 변경 서버가 아직 준비되지 않았습니다.');
   const expires=tokenExpiry(awsAccessToken);
   if(expires&&expires-Date.now()<60000)await refreshAccessToken();
   const result=await sessionPost('members',{action:'self-password',currentPassword,newPassword},true);
   if(!result.changed)throw Error('비밀번호 변경 결과를 확인할 수 없습니다.');
   const hosted=authMode==='hosted',message=result.sessionsRevoked?'비밀번호를 변경했습니다. 새 비밀번호로 로그인하세요.':'비밀번호를 변경했습니다. 일부 세션 종료 확인이 완료되지 않았습니다. 새 비밀번호로 로그인하세요.';
   resetLogin(message);
   if(hosted){
    alert(message);
    const url=new URL('/logout',awsPortalConfig.loginOrigin);
    url.search=new URLSearchParams({client_id:awsPortalConfig.clientId,logout_uri:location.origin+'/'});
    location.assign(url);
   }
  }else{
   await request('/api/change-password',{currentPassword,newPassword});resetLogin('비밀번호를 변경했습니다. 새 비밀번호로 로그인하세요.');
  }
 }
 catch(err){if(ticket===epoch){if(err.status===401||err.status===409)resetLogin(err.message);else $('#profile-error').textContent=({INVALID_CURRENT_PASSWORD:'현재 비밀번호를 확인해 주세요. 로그인 상태가 만료되었다면 다시 로그인하세요.',INVALID_INITIAL_PASSWORD:'새 비밀번호는 8자 이상, 영문·숫자·특수문자를 포함하고 공백이 없어야 합니다. 이전에 사용한 비밀번호는 제한될 수 있습니다.',PASSWORD_UNCHANGED:messages.PASSWORD_UNCHANGED,TOO_MANY_ATTEMPTS:messages.TOO_MANY_ATTEMPTS,PASSWORD_CHANGE_UNCONFIRMED:'변경 결과를 확인하지 못했습니다. 잠시 후 새 비밀번호로 로그인할 수 있는지 확인하세요.'})[err.code]||err.message;}}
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
function cleanTitle(t){return (t.category==='호실 예약'?'호실 청소':t.category==='기타 업무'?'기타':t.category)+(t.room?' · '+t.room+'호':'');}
function taskEnd(t){const start=taskTime(t),end=taskTime({scheduled_time:t.scheduled_end});return start&&end>start?end:'';}
function taskTimeLabel(t){const start=taskTime(t),end=taskEnd(t);return start?(end?start+' – '+end:start):'종일';}
function workTimeLabel(r){return r.time?(r.end?r.time+' – '+r.end:r.time):'종일';}
function orderTasks(a,b){return a.day.localeCompare(b.day)||taskTime(a).localeCompare(taskTime(b))||cleanTitle(a).localeCompare(cleanTitle(b),'ko');}
function clearCleaningDetail(){const dialog=$('#clean-dialog');if(dialog?.open)dialog.close();$('#clean-dialog-content')?.replaceChildren();}
function showTask(t,restore=false){
 const index=cleanView?.items.indexOf(t);if(!restore&&index>=0)portalOverlay({taskIndex:index});
 const dialog=$('#clean-dialog'),body=$('#clean-dialog-content');
 body.replaceChildren(make('h3','',cleanTitle(t)),make('p','muted',t.day+' · '+taskTimeLabel(t)),make('span','clean-state '+(cleanStatus[t.status]||''),t.status));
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
   const task=make('button','clean-task '+(cleanStatus[t.status]||''),(t.status==='완료'?'✓ ':t.status==='취소'?'× ':'○ ')+(taskTime(t)?taskTimeLabel(t)+' ':'')+cleanTitle(t));
   task.type='button';task.title=[cleanTitle(t),t.day+' · '+taskTimeLabel(t),t.status,t.memo].filter(Boolean).join('\n');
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
   left.append(make('span','clean-item-date',taskTimeLabel(t)),make('strong','',cleanTitle(t)));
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
function dismissCleaningDetail(){if(Number.isSafeInteger(portalState()?.taskIndex))history.back();else clearCleaningDetail();}
$('#clean-dialog-close').addEventListener('click',dismissCleaningDetail);
$('#clean-dialog').addEventListener('cancel',event=>{event.preventDefault();dismissCleaningDetail();});
$('#clean-dialog').addEventListener('close',()=>$('#clean-dialog-content').replaceChildren());

