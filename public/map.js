'use strict';
// GRS80 / EPSG:5179, WGS84 browser positions are compatible at map scale.
function projectLocation(lat,lon){
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<28||lat>41||lon<122||lon>135)return null;
 const rad=Math.PI/180,a=6378137,f=1/298.257222101,e2=f*(2-f),ep=e2/(1-e2),k=.9996;
 const phi=lat*rad,d=(lon-127.5)*rad,s=Math.sin(phi),c=Math.cos(phi),t=Math.tan(phi),A=d*c,T=t*t,C=ep*c*c,N=a/Math.sqrt(1-e2*s*s);
 const meridian=p=>a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-35*e2**3/3072*Math.sin(6*p));
 return [1000000+k*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep)*A**5/120),2000000+k*(meridian(phi)-meridian(38*rad)+N*t*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*ep)*A**6/720))];
}
// Preserve the projected coordinate beneath the chosen screen-space anchor.
function zoomAt(center,zoom,delta,dx=0,dy=0){
 const next=Math.max(5,Math.min(18,zoom+delta));
 if(next===zoom)return {center:center.slice(),zoom};
 const scale=2088.96/2**(zoom-5)-2088.96/2**(next-5);
 return {center:[Math.min(1500000,Math.max(500000,center[0]+dx*scale)),Math.min(2400000,Math.max(1200000,center[1]-dy*scale))],zoom:next};
}
function fitPins(rows,width,height){
 if(!rows.length)return null;
 let minE=Infinity,maxE=-Infinity,minN=Infinity,maxN=-Infinity;
 for(const p of rows){minE=Math.min(minE,p.e);maxE=Math.max(maxE,p.e);minN=Math.min(minN,p.n);maxN=Math.max(maxN,p.n);}
 const center=[(minE+maxE)/2,(minN+maxN)/2];
 const w=Math.max(1,width-176),h=Math.max(1,height-120);
 let zoom=16;
 for(;zoom>5;zoom--){const r=2088.96/2**(zoom-5);if(maxE-minE<=w*r&&maxN-minN<=h*r)break;}
 return {center,zoom};
}
// Group only verified, matching address strings; never group merely nearby pins.
function groupAddressPins(rows){
 const groups=[];
 const sorted=rows.slice().sort((a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true})||String(a.id).localeCompare(String(b.id)));
 for(const p of sorted){
  const key=String(p.address||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
  const match=key&&groups.find(g=>g.key===key&&Math.hypot(g.e-p.e,g.n-p.n)<=50);
  if(match)match.members.push(p);else groups.push({...p,key,members:[p]});
 }
 return groups;
}
function navigationCoordinates(e,n){
 if(!Number.isFinite(e)||!Number.isFinite(n))return null;
 let lat=38+(n-2000000)/111000,lon=127.5+(e-1000000)/88000;
 for(let i=0;i<12;i++){
  const p=projectLocation(lat,lon);if(!p)return null;
  if(Math.hypot(e-p[0],n-p[1])<.01)return [lat.toFixed(7),lon.toFixed(7)];
  lat+=(n-p[1])/111000;lon+=(e-p[0])/(111000*Math.cos(lat*Math.PI/180));
 }return null;
}
function isAppleMobileDevice(device){
 return !/Android/i.test(device.userAgent||'')&&(/iPhone|iPad|iPod/i.test(device.userAgent||'')||(device.platform==='MacIntel'&&device.maxTouchPoints>1));
}
function navigationLinks(p){
 const coords=navigationCoordinates(p.e,p.n);if(!coords)return [];
 const [lat,lon]=coords,name=encodeURIComponent(p.name||'목적지'),dest=lat+','+lon;
 return [
 ['카카오맵','https://map.kakao.com/link/to/'+name+','+dest],
 ['네이버지도','nmap://route/car?dlat='+lat+'&dlng='+lon+'&dname='+name+'&appname=https%3A%2F%2Fjejuzipsa.kr'],
 ['티맵','tmap://route?goalname='+name+'&goalx='+lon+'&goaly='+lat],
 ['Google 지도','https://www.google.com/maps/dir/?api=1&destination='+dest+'&travelmode=driving'],
 ['Apple 지도','https://maps.apple.com/?daddr='+dest+'&dirflg=d']
 ];
}
(() => {
 const map=document.getElementById('map'),tiles=document.getElementById('tiles'),pins=document.getElementById('pins'),notice=document.getElementById('notice'),status=document.getElementById('status');
 const key=window.jejuNgiiKey;
 // Desktop metadata is injected in memory by the isolated native viewer, never in a URL or request.
 const desktop=window.__jzDesktop;
 delete window.__jzDesktop;
 const nonce=typeof desktop?.nonce==='string'&&/^[a-f0-9]{24}$/.test(desktop.nonce)?desktop.nonce:null;
 let serial=0;
 const signal=(kind,data='')=>{if(nonce)document.title='JZMAP:'+nonce+':'+(++serial)+':'+kind+':'+data;if(window.parent!==window&&['ready','missing','ok','failed'].includes(kind))window.parent.postMessage({type:'JZ_MAP_STATUS',state:kind},location.origin);};
 if(nonce)document.body.classList.add('desktop');
 if(!/^[A-Za-z0-9_-]{10,128}$/.test(key||'')){notice.textContent='국토정보플랫폼 배포 설정이 필요합니다.';signal('missing');return;}
 const origin=[-200000,4000000],initial=[909785.6827041353,1489129.0042930883];
 let center=initial.slice(),zoom=10,drag=null,pending=0,assign=false,rows=[],loaded=new Set(),lastState='',myLocation=null,autoFit=true,webPinsReceived=false;
 const activeTiles=new Map();let tileZoom=null,visible=[];let updateFrame=0,fitPending=false;
 const query=new URLSearchParams(location.hash.slice(1));
 const e=Number(query.get('e')),n=Number(query.get('n')),z=Number(query.get('z'));
 const inRange=(e,n)=>Number.isFinite(e)&&Number.isFinite(n)&&e>=500000&&e<=1500000&&n>=1200000&&n<=2400000;
 if(query.has('e')&&query.has('n')&&inRange(e,n))center=[e,n];
 if(Number.isInteger(z)&&z>=5&&z<=18)zoom=z;
 const start=center.slice(),startZoom=zoom;
 const res=()=>2088.96/2**(zoom-5);
 const clamp=()=>{center[0]=Math.min(1500000,Math.max(500000,center[0]));center[1]=Math.min(2400000,Math.max(1200000,center[1]));};
 const tileUrl=(x,y)=>'https://map.ngii.go.kr/openapi/Gettile.do?'+new URLSearchParams({apikey:key,service:'WMTS',request:'GetTile',version:'1.0.0',layer:'korean_map',style:'korean',format:'image/png',tilematrixset:'korean',tilematrix:'L'+String(zoom).padStart(2,'0'),tilerow:String(y),tilecol:String(x)});
 const tileAt=(e,n)=>Math.floor((e-origin[0])/res()/256)+':'+Math.floor((origin[1]-n)/res()/256);
 const safeRows=(items,web=false)=>Array.isArray(items)?items.filter(p=>(web?typeof p?.id==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(p.id):Number.isSafeInteger(p?.id)&&p.id>0)&&inRange(p.e,p.n)).map(p=>({id:p.id,e:p.e,n:p.n,name:String(p.name||'').slice(0,60),kind:String(p.kind||'').slice(0,40),owner:web?'':String(p.owner||'').slice(0,60),address:String(p.address||'').slice(0,250)})):[];
 const chooser=document.createElement('div');chooser.className='pin-chooser';chooser.hidden=true;map.append(chooser);
 const closeChooser=()=>{chooser.hidden=true;chooser.replaceChildren();};
 const openPin=p=>{closeChooser();if(nonce)signal('open',String(p.id));else if(webPinsReceived&&window.parent!==window)window.parent.postMessage({type:'JZ_MAP_OPEN',id:p.id},location.origin);};
 function choosePin(p){
  if(p.members.length===1){openPin(p);return;}
  chooser.replaceChildren();const head=document.createElement('div');head.className='pin-chooser-head';
  const title=document.createElement('strong');title.textContent='같은 주소의 관리 물건 '+p.members.length+'개';
  const close=document.createElement('button');close.type='button';close.textContent='닫기';close.onclick=closeChooser;head.append(title,close);chooser.append(head);
  for(const member of p.members){const button=document.createElement('button');button.type='button';button.className='pin-choice';button.textContent=member.name+(member.kind?' '+member.kind:'');button.onclick=()=>openPin(member);chooser.append(button);}
  chooser.hidden=false;close.focus();
 }
 for(const type of ['pointerdown','pointerup','pointermove','wheel'])chooser.addEventListener(type,e=>e.stopPropagation());
 chooser.addEventListener('keydown',e=>{if(e.key==='Escape')closeChooser();});
 function drawPins(){
  pins.replaceChildren();
  for(const p of groupAddressPins(rows)){
   const x=(p.e-center[0])/res()+map.clientWidth/2,y=(center[1]-p.n)/res()+map.clientHeight/2;
   if(x<0||y<0||x>map.clientWidth||y>map.clientHeight||!loaded.has(tileAt(p.e,p.n)))continue;
   const btn=document.createElement('button');btn.type='button';btn.className='pin';btn.style.left=x+'px';btn.style.top=y+'px';
   const marker=document.createElement('span');marker.className='pin-marker';
   const label=document.createElement('span');label.className='pin-label';
   const name=document.createElement('strong');name.textContent=p.name;
   const count=document.createElement('span');count.className='pin-count';count.textContent=p.members.length>1?'+'+(p.members.length-1):'';
   const nameRow=document.createElement('span');nameRow.className='pin-name-row';nameRow.append(name);if(count.textContent)nameRow.append(count);
   const kind=document.createElement('span');kind.textContent=p.kind;
   const owner=document.createElement('span');owner.className='pin-owner';owner.textContent='건물주 '+(p.owner||'미등록');
   label.append(nameRow,kind);if(nonce&&p.members.length===1)label.append(owner);btn.append(marker,label);
   btn.setAttribute('aria-label',p.name+' '+count.textContent+' '+p.kind);
   btn.addEventListener('pointerdown',ev=>ev.stopPropagation());
   btn.addEventListener('pointerup',ev=>ev.stopPropagation());
   btn.addEventListener('click',()=>{if(!assign)choosePin(p);});
   pins.append(btn);
  }
  if(myLocation){const [e,n]=myLocation,x=(e-center[0])/res()+map.clientWidth/2,y=(center[1]-n)/res()+map.clientHeight/2;if(x>=0&&x<=map.clientWidth&&y>=0&&y<=map.clientHeight){const dot=document.createElement('span');dot.className='my-location';dot.style.left=x+'px';dot.style.top=y+'px';dot.setAttribute('aria-label','내 위치');pins.append(dot);}}
 }
 function state(s){if(lastState!==s){lastState=s;signal(s);}}
 function updateTiles(){
  updateFrame=0;
  loaded=new Set(visible.filter(t=>t.state==='ok').map(t=>t.id));
  const good=loaded.size,done=visible.every(t=>t.state!=='pending');
  status.textContent='지도 타일 '+good+'/'+visible.length;
  if(good){notice.hidden=true;state('ok');}
  else if(done&&visible.length){notice.hidden=false;notice.textContent='지도 이미지 수신 실패 · 도메인 인증 또는 API 응답 확인 필요';if(lastState!=='ok')state('failed');}
  else if(lastState!=='ok'){notice.hidden=false;notice.textContent='지도 불러오는 중…';}
  drawPins();
 }
 function queueTileUpdate(){if(!updateFrame)updateFrame=requestAnimationFrame(updateTiles);}
 function render(){
  const w=map.clientWidth,h=map.clientHeight;if(w<=1||h<=1)return;
  if(fitPending&&autoFit){applyFit();fitPending=false;}
  const r=res(),left=(center[0]-origin[0])/r-w/2,top=(origin[1]-center[1])/r-h/2;
  const list=[],gw=Math.ceil(32024123.62/(r*256)),gh=gw;
  for(let y=Math.max(0,Math.floor(top/256));y<Math.min(gh,Math.ceil((top+h)/256));y++)
   for(let x=Math.max(0,Math.floor(left/256));x<Math.min(gw,Math.ceil((left+w)/256));x++)if(list.length<160)list.push([x,y]);
  // Reuse only the current viewport's same-zoom image elements. No persistent tile cache.
  if(tileZoom!==zoom){for(const t of activeTiles.values())t.img.remove();activeTiles.clear();tileZoom=zoom;}
  const needed=new Set(list.map(([x,y])=>x+':'+y));
  for(const [id,t] of activeTiles)if(!needed.has(id)||t.state==='error'){t.img.remove();activeTiles.delete(id);}
  visible=[];
  for(const [x,y] of list){
   const id=x+':'+y;let t=activeTiles.get(id);
   if(!t){
    const img=document.createElement('img');img.alt='';img.draggable=false;
    t={id,img,state:'pending'};activeTiles.set(id,t);
    const finish=ok=>{if(activeTiles.get(id)!==t)return;t.state=ok?'ok':'error';if(!ok)img.remove();queueTileUpdate();};
    img.onload=()=>finish(img.naturalWidth===256&&img.naturalHeight===256);
    img.onerror=()=>finish(false);img.referrerPolicy='strict-origin-when-cross-origin';img.src=tileUrl(x,y);tiles.append(img);
   }
   t.img.style.left=Math.round(x*256-left)+'px';t.img.style.top=Math.round(y*256-top)+'px';visible.push(t);
  }
  if(updateFrame){cancelAnimationFrame(updateFrame);updateFrame=0;}
  updateTiles();
 }
 const schedule=()=>{cancelAnimationFrame(pending);pending=requestAnimationFrame(render);};
 function change(delta,dx=0,dy=0){
  if(delta!==1&&delta!==-1)return;
  const target=zoomAt(center,zoom,delta,dx,dy);
  if(target.zoom===zoom)return;
  autoFit=false;fitPending=false;center=target.center;zoom=target.zoom;schedule();
 }
 function applyFit(){
  const target=fitPins(rows,map.clientWidth,map.clientHeight);
  if(target){center=target.center;zoom=target.zoom;}else{center=start.slice();zoom=startZoom;}
 }
 function fit(){
  autoFit=true;fitPending=true;schedule();
 }
 function setDesktopPins(items,refit=false){
  const next=safeRows(items);
  const changed=next.length!==rows.length||next.some((p,i)=>p.id!==rows[i]?.id||p.e!==rows[i]?.e||p.n!==rows[i]?.n);
  closeChooser();rows=next;
  if(rows.length&&(refit===true||autoFit&&changed))fit();else schedule();
  return rows.length;
 }
 function locate(){
  const button=document.getElementById('locate'),message=document.getElementById('location-message');
  const tell=text=>{message.textContent=text;message.hidden=!text;};
  if(!navigator.geolocation){tell('이 브라우저에서는 위치를 확인할 수 없습니다.');return;}
  button.disabled=true;tell('내 위치 확인 중…');
  navigator.geolocation.getCurrentPosition(pos=>{
   button.disabled=false;const point=projectLocation(pos.coords.latitude,pos.coords.longitude);
   if(!point||!inRange(...point)){tell('현재 위치는 지도 서비스 범위 밖입니다.');return;}
   myLocation=point;center=point.slice();zoom=16;autoFit=false;fitPending=false;tell('');schedule();
  },err=>{button.disabled=false;tell(err.code===1?'브라우저에서 위치 권한을 허용해 주세요.':'현재 위치를 확인하지 못했습니다.');},{enableHighAccuracy:true,timeout:10000,maximumAge:30000});
 }
 function setAssign(value){assign=value===true;map.classList.toggle('assign',assign);}
 if(nonce){
  rows=safeRows(desktop.pins);
  window.jzMap=Object.freeze({setPins:setDesktopPins,setAssign,fit,zoom(delta){if(delta===1||delta===-1)change(delta);}});
 }
 if(!nonce&&window.parent!==window)window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==window.parent||event.data?.type!=='JZ_MAP_PINS')return;
  closeChooser();rows=safeRows(event.data.pins,true);webPinsReceived=true;fit();
 });
 function navigation(){
  closeChooser();
  const heading=document.createElement('strong');heading.textContent='길찾기 · 목적지 선택';
  const close=document.createElement('button');close.type='button';close.textContent='닫기';close.onclick=closeChooser;
  const head=document.createElement('div');head.className='pin-chooser-head';head.append(heading,close);chooser.append(head);
  function show(p){
   chooser.replaceChildren(head);heading.textContent=p.name+' · 길찾기';
   for(const [label,url] of navigationLinks(p)){
    if(label==='Apple 지도'&&!isAppleMobileDevice(navigator))continue;
    const link=document.createElement('a');link.className='pin-choice navigation-link';link.textContent=label;link.href=url;link.rel='noopener noreferrer';if(url.startsWith('https:'))link.target='_blank';else {
     const android=/Android/i.test(navigator.userAgent),ios=isAppleMobileDevice(navigator);
     const naver=url.startsWith('nmap:'),pkg=naver?'com.nhn.android.nmap':'com.skt.tmap.ku';
     const store=android?'https://play.google.com/store/apps/details?id='+pkg:naver?'https://apps.apple.com/kr/app/id311867728':'https://apps.apple.com/kr/app/id431589174';
     const install=document.createElement('a');install.textContent=label+' 설치';install.href=store;install.target='_blank';install.rel='noopener noreferrer';install.hidden=true;
     link.onclick=ev=>{ev.preventDefault();install.hidden=false;
      if(!android&&!ios){install.textContent='모바일 앱 설치 · '+label;return;}
      let timer;const stop=()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',stop);};
      const hidden=()=>{if(document.hidden)stop();};document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',stop,{once:true});
      timer=setTimeout(()=>{stop();if(!document.hidden)install.textContent=label+' 실행 안 됨 · 설치 또는 다시 시도';},1800);
      const target=android?'intent://'+url.split('://')[1]+'#Intent;scheme='+url.split(':')[0]+';action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package='+pkg+';S.browser_fallback_url='+encodeURIComponent(store)+';end':url;
      try{window.top.location.href=target;}catch{window.location.href=target;}
     };chooser.append(link,install);continue;
    }chooser.append(link);
   }
   const note=document.createElement('small');note.textContent='앱이 열리지 않으면 설치 후 다시 시도하거나 카카오맵·Google 지도 웹 링크를 이용하세요.';chooser.append(note);
   if(rows.length>1){const back=document.createElement('button');back.type='button';back.textContent='다른 건물 선택';back.onclick=navigation;chooser.append(back);}
  }
  if(rows.length===1)show(rows[0]);else if(rows.length){for(const p of rows){const b=document.createElement('button');b.type='button';b.className='pin-choice';b.textContent=p.name+(p.address?' · '+p.address:'');b.onclick=()=>show(p);chooser.append(b);}}
  else {const note=document.createElement('p');note.textContent='길찾기 가능한 건물 위치가 없습니다.';chooser.append(note);}
  chooser.hidden=false;close.focus();
 }
 document.getElementById('navigate').onclick=navigation;
 signal('ready');
 document.getElementById('plus').onclick=()=>change(1);
 document.getElementById('minus').onclick=()=>change(-1);
 document.getElementById('reset').onclick=fit;
 document.getElementById('locate').onclick=locate;
 for(const event of ['pointerdown','pointerup','pointermove','wheel'])document.querySelector('.map-controls').addEventListener(event,ev=>ev.stopPropagation());
 map.addEventListener('wheel',ev=>{
  ev.preventDefault();
  if(!Number.isFinite(ev.deltaY)||ev.deltaY===0||drag)return;
  const rect=map.getBoundingClientRect();
  if(!Number.isFinite(ev.clientX)||!Number.isFinite(ev.clientY)||map.clientWidth<=1||map.clientHeight<=1)return;
  const dx=ev.clientX-rect.left-map.clientWidth/2,dy=ev.clientY-rect.top-map.clientHeight/2;
  change(ev.deltaY<0?1:-1,dx,dy);
 },{passive:false});
 map.addEventListener('pointerdown',ev=>{if(ev.button!==0)return;drag=[ev.clientX,ev.clientY];map.setPointerCapture(ev.pointerId);});
 map.addEventListener('pointermove',ev=>{if(!drag)return;const move='translate('+(ev.clientX-drag[0])+'px,'+(ev.clientY-drag[1])+'px)';tiles.style.transform=move;pins.style.transform=move;});
 map.addEventListener('pointerup',ev=>{
  if(!drag)return;
  const dx=ev.clientX-drag[0],dy=ev.clientY-drag[1];drag=null;tiles.style.transform='';pins.style.transform='';
  if(Math.abs(dx)+Math.abs(dy)<5){
   if(assign&&nonce){const rect=map.getBoundingClientRect(),e=center[0]+(ev.clientX-rect.left-map.clientWidth/2)*res(),n=center[1]-(ev.clientY-rect.top-map.clientHeight/2)*res();if(inRange(e,n)&&loaded.has(tileAt(e,n)))signal('position',e.toFixed(3)+','+n.toFixed(3));}
   return;
  }
  autoFit=false;fitPending=false;center[0]-=dx*res();center[1]+=dy*res();clamp();schedule();
 });
 map.addEventListener('pointercancel',()=>{drag=null;tiles.style.transform='';pins.style.transform='';});
 new ResizeObserver(schedule).observe(map);
 if(rows.length)fit();else schedule();
})();
