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
// App Store artwork (see docs/decisions/2026-12-25-map-navigation-icons.md).
// Decode local bytes directly: no image URL, tracking request, new S3 object or CSP change.
const navigationArtwork=Object.freeze({"카카오맵":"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","네이버지도":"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","티맵":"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","Google 지도":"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","Apple 지도":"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"});
function navigationIcon(label){
 const artwork=navigationArtwork[label];
 if(!artwork||typeof createImageBitmap!=='function')return null;
 const icon=document.createElement('canvas');icon.className='navigation-app-icon';
 icon.width=100;icon.height=100;icon.setAttribute('aria-hidden','true');icon.hidden=true;
 const context=icon.getContext('2d');if(!context)return null;
 const bytes=Uint8Array.from(atob(artwork),c=>c.charCodeAt(0));
 createImageBitmap(new Blob([bytes],{type:'image/jpeg'})).then(bitmap=>{
  try{context.drawImage(bitmap,0,0,100,100);icon.hidden=false;}finally{bitmap.close();}
 }).catch(()=>icon.remove());
 return icon;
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
 const menuSignal=(type,menu)=>{if(!nonce&&webPinsReceived&&window.parent!==window)window.parent.postMessage({type,menu},location.origin);};
 const closeChooser=()=>{chooser.hidden=true;chooser.replaceChildren();};
 const dismissChooser=()=>{closeChooser();menuSignal('JZ_MAP_MENU_CLOSE');};
 const openPin=p=>{closeChooser();if(nonce)signal('open',String(p.id));else if(webPinsReceived&&window.parent!==window)window.parent.postMessage({type:'JZ_MAP_OPEN',id:p.id},location.origin);};
 function choosePin(p,restore=false){
  if(p.members.length===1){openPin(p);return;}
  chooser.replaceChildren();const head=document.createElement('div');head.className='pin-chooser-head';
  const title=document.createElement('strong');title.textContent='같은 주소의 관리 물건 '+p.members.length+'개';
  const close=document.createElement('button');close.type='button';close.textContent='닫기';close.onclick=dismissChooser;head.append(title,close);chooser.append(head);
  for(const member of p.members){const button=document.createElement('button');button.type='button';button.className='pin-choice';button.textContent=member.name+(member.kind?' '+member.kind:'');button.onclick=()=>openPin(member);chooser.append(button);}
  chooser.hidden=false;close.focus();if(!restore)menuSignal('JZ_MAP_MENU_OPEN',{kind:'group',id:p.members[0].id});
 }
 for(const type of ['pointerdown','pointerup','pointermove','wheel'])chooser.addEventListener(type,e=>e.stopPropagation());
 chooser.addEventListener('keydown',e=>{if(e.key==='Escape')dismissChooser();});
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
  if(event.origin!==location.origin||event.source!==window.parent)return;
  if(event.data?.type==='JZ_MAP_MENU_RESTORE'){
   const menu=event.data.menu;closeChooser();
   if(menu?.kind==='navigation')navigation(true,menu.id);
   else if(menu?.kind==='group'){const group=groupAddressPins(rows).find(p=>p.members.length>1&&p.members.some(m=>m.id===menu.id));if(group)choosePin(group,true);}
   return;
  }
  if(event.data?.type!=='JZ_MAP_PINS')return;
  closeChooser();rows=safeRows(event.data.pins,true);webPinsReceived=true;fit();
 });
 function navigation(restore=false,selected=null){
  restore=restore===true;closeChooser();
  const heading=document.createElement('strong');heading.textContent='길찾기 · 목적지 선택';
  const close=document.createElement('button');close.type='button';close.textContent='닫기';close.onclick=dismissChooser;
  const head=document.createElement('div');head.className='pin-chooser-head';head.append(heading,close);chooser.append(head);
  function show(p){
   if(!restore)menuSignal('JZ_MAP_MENU_OPEN',{kind:'navigation',id:p.id});
   chooser.replaceChildren(head);heading.textContent=p.name+' · 길찾기';
   for(const [label,url] of navigationLinks(p)){
    if(label==='Apple 지도'&&!isAppleMobileDevice(navigator))continue;
    const link=document.createElement('a');link.className='pin-choice navigation-link';const icon=navigationIcon(label);if(icon)link.append(icon);const title=document.createElement('span');title.textContent=label;link.append(title);link.href=url;link.rel='noopener noreferrer';if(url.startsWith('https:'))link.target='_blank';else {
     const android=/Android/i.test(navigator.userAgent),ios=isAppleMobileDevice(navigator);
     const naver=url.startsWith('nmap:'),pkg=naver?'com.nhn.android.nmap':'com.skt.tmap.ku';
     const store=android?'https://play.google.com/store/apps/details?id='+pkg:naver?'https://apps.apple.com/kr/app/id311867728':'https://apps.apple.com/kr/app/id431589174';
     const install=document.createElement('a');install.textContent=label+' 설치';install.href=store;install.target='_blank';install.rel='noopener noreferrer';install.hidden=true;
     install.textContent=label+' 설치 페이지 (앱이 없는 경우)';
     install.hidden=false;
     link.onclick=ev=>{ev.preventDefault();
      if(!android&&!ios)return;
      const target=android?'intent://'+url.split('://')[1]+'#Intent;scheme='+url.split(':')[0]+';action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package='+pkg+';S.browser_fallback_url='+encodeURIComponent(store)+';end':url;
      try{window.top.location.href=target;}catch{window.location.href=target;}
     };chooser.append(link,install);continue;
    }chooser.append(link);
   }
   const note=document.createElement('small');note.textContent='앱이 열리지 않으면 설치 후 다시 시도하거나 카카오맵·Google 지도 웹 링크를 이용하세요.';chooser.append(note);
   if(rows.length>1){const back=document.createElement('button');back.type='button';back.textContent='다른 건물 선택';back.onclick=navigation;chooser.append(back);}
  }
  if(!restore&&rows.length!==1)menuSignal('JZ_MAP_MENU_OPEN',{kind:'navigation',id:null});
  const selection=rows.find(p=>p.id===selected);
  if(selection)show(selection);else if(rows.length===1)show(rows[0]);else if(rows.length){for(const p of rows){const b=document.createElement('button');b.type='button';b.className='pin-choice';b.textContent=p.name+(p.address?' · '+p.address:'');b.onclick=()=>{restore=false;show(p);};chooser.append(b);}}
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
