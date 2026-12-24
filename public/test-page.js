'use strict';
(()=>{
 const by=id=>document.getElementById(id);
 const data=[
 ['위탁관리','건물의 일상을 책임집니다',['서비스 소개','관리 범위','가격표','관리 사례','영상']],
 ['물건관리','제주의 공간과 가치를 연결합니다',['서비스 소개','매물 안내','물건 소개','영상']],
 ['청소관리','깨끗한 공간, 세심한 관리',['서비스 소개','가격표','시공 사례','영상']]
 ];
 const make=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
 const home=by('jz-home'),detail=by('jz-detail'),banner=by('jz-banner'),tabs=by('jz-tabs'),panel=by('jz-panel');
 const preview=by('jz-preview'),dialog=by('jz-login-dialog'),host=by('jz-login-host'),status=by('jz-login-status');
 const loading=by('auth-loading'),login=by('login'),portalMain=login.parentElement,close=by('jz-login-close');
 let entered=false,entering=false,sessionState='checking';
 const buttons=[...document.querySelectorAll('[data-jz-login]')];
 function setSessionState(state){
  sessionState=state;
  for(const button of buttons){
   button.disabled=false;
   button.textContent=state==='ready'?'관리페이지 ↗':'로그인 ↗';
  }
 }
 setSessionState('checking');
 document.addEventListener('jz-session-ready',()=>{
  setSessionState('ready');
  if(dialog.open)enterManagement();
 });
 for(const [i,d] of data.entries()){
  const button=make('button',null,'jz-card jz-bg-'+i);button.type='button';
  button.append(make('b',d[0]),make('small',d[1]),make('span','↗'));
  button.addEventListener('click',()=>location.hash='division-'+i);by('jz-cards').append(button);
 }
 function route(){
  if(entered)return;
  const match=/^#division-([0-2])$/.exec(location.hash);
  home.hidden=!!match;detail.hidden=!match;
  if(!match)return;
  const i=Number(match[1]),d=data[i];
  banner.className='jz-banner jz-bg-'+i;banner.replaceChildren(make('h2',d[0]),make('p',d[1]));
  tabs.replaceChildren();
  for(const t of d[2]){
   const button=make('button',t);button.type='button';
   button.addEventListener('click',()=>{
    for(const child of tabs.children){child.classList.remove('active');child.setAttribute('aria-pressed','false');}button.classList.add('active');button.setAttribute('aria-pressed','true');
    const copy={가격표:'실제 단가표 확정 후 적용할 공간입니다.',영상:'서비스 및 시공 영상이 들어갈 공간입니다.','서비스 소개':d[1]+' 제주집사의 전문 관리 서비스를 소개합니다.'};
    panel.replaceChildren(make('h3',t),make('p',copy[t]||'관련 사진과 상세 설명이 들어갈 브로셔 영역입니다.'),make('small','디자인 시연용 콘텐츠'));
   });
   tabs.append(button);if(t===d[2][0])button.click();
  }
 }
 function authorizedView(){return !by('building-list').hidden||!by('operations').hidden||!by('dashboard').hidden;}
 function sync(){
  if(entered)return;
  if(authorizedView()&&dialog.open){
   entered=true;observer.disconnect();
  if(dialog.open)dialog.close();
   portalMain.prepend(login);portalMain.prepend(loading);
   preview.hidden=true;document.body.classList.remove('jz-preview-mode');
   document.title='제주집사 | 건물주 전용 관리 서비스';
   // Keep the very same authenticated app instance; do not copy or persist tokens.
   history.replaceState(history.state,'','/');
   window.dispatchEvent(new Event('resize'));return;
  }
  if(!loading.hidden||!login.hidden)status.hidden=true;
  if(!login.hidden&&loading.hidden){entering=false;setSessionState('signed-out');}
 }
 const observer=new MutationObserver(sync);
 for(const elt of [loading,login,by('building-list'),by('operations'),by('dashboard')])observer.observe(elt,{attributes:true,attributeFilter:['hidden']});
 function enterManagement(){
  if(entered||sessionState!=='ready'||!dialog.open)return;
  if(authorizedView()){sync();return;}
  if(entering)return;
  entering=true;
  status.textContent='관리페이지 연결 중…';status.hidden=false;
  // Reuse the verified app instance; the requested management API still authorizes every request.
  document.dispatchEvent(new Event('jz-enter-management'));
 }
 function open(){
  if(entered)return;
  if(sessionState==='unavailable'){location.assign('/');return;}
  if(!dialog.open)dialog.showModal();
  if(sessionState==='ready'){enterManagement();return;}
  // During restoration the existing loading panel is inside the dialog, not the page header.
  sync();
 }
 function initializeAuth(){
  host.append(loading,login);
  const script=document.createElement('script');script.src=dialog.dataset.authScript;
  script.addEventListener('error',()=>{setSessionState('unavailable');status.hidden=false;status.textContent='로그인 화면을 불러오지 못했습니다. 기존 로그인 페이지를 이용해 주세요.';});
  document.head.append(script);
 }
 function busy(){return Boolean(by('login-form').querySelector('button[type=submit]').disabled||by('auth-submit').disabled);}
 function dismiss(event){
  if(busy()){event?.preventDefault();return;}
  by('password').value='';by('auth-new-password').value='';by('auth-confirm-password').value='';by('auth-otp').value='';
  if(!by('auth-challenge').hidden)by('auth-cancel').click();
  if(dialog.open)dialog.close();
 }
 close.addEventListener('click',dismiss);
 dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss(event);});
 for(const button of buttons)button.addEventListener('click',open);
 // A change in the existing non-secret marker is a reason to recheck, never proof of login.
 window.addEventListener('storage',event=>{
  if(!entered&&(event.key==='jz-session-present'||event.key===null))location.reload();
 });
 window.addEventListener('pageshow',event=>{if(event.persisted&&!entered)location.reload();});
 window.addEventListener('hashchange',route);route();initializeAuth();
})();
