'use strict';
(() => {
 const map=document.getElementById('map'),tiles=document.getElementById('tiles'),notice=document.getElementById('notice'),status=document.getElementById('status');
 const key=window.jejuNgiiKey;
 if(!/^[A-Za-z0-9_-]{10,128}$/.test(key||'')){notice.textContent='국토정보플랫폼 배포 설정이 필요합니다.';return;}
 // EPSG:5179. Default projected coordinate is Jeju city (126.53,33.39).
 const origin=[-200000,4000000],initial=[909785.6827041353,1489129.0042930883];
 let center=initial.slice(),zoom=10,generation=0,drag=null,pending=0;
 const query=new URLSearchParams(location.hash.slice(1));
 const e=Number(query.get('e')),n=Number(query.get('n')),z=Number(query.get('z'));
 if(query.has('e')&&query.has('n')&&Number.isFinite(e)&&Number.isFinite(n)&&e>=500000&&e<=1500000&&n>=1200000&&n<=2400000)center=[e,n];
 if(Number.isInteger(z)&&z>=5&&z<=18)zoom=z;
 const start=center.slice(),startZoom=zoom;
 const res=()=>2088.96/2**(zoom-5);
 const clamp=()=>{center[0]=Math.min(1500000,Math.max(500000,center[0]));center[1]=Math.min(2400000,Math.max(1200000,center[1]));};
 const tileUrl=(x,y)=>'https://map.ngii.go.kr/openapi/Gettile.do?'+new URLSearchParams({apikey:key,service:'WMTS',request:'GetTile',version:'1.0.0',layer:'korean_map',style:'korean',format:'image/png',tilematrixset:'korean',tilematrix:'L'+String(zoom).padStart(2,'0'),tilerow:String(y),tilecol:String(x)});
 function render(){
  const current=++generation;tiles.replaceChildren();notice.hidden=false;notice.textContent='지도 불러오는 중…';
  const w=map.clientWidth,h=map.clientHeight,r=res(),left=(center[0]-origin[0])/r-w/2,top=(origin[1]-center[1])/r-h/2;
  const list=[],gw=Math.ceil(32024123.62/(r*256)),gh=gw;
  for(let y=Math.max(0,Math.floor(top/256));y<Math.min(gh,Math.ceil((top+h)/256));y++)
   for(let x=Math.max(0,Math.floor(left/256));x<Math.min(gw,Math.ceil((left+w)/256));x++)if(list.length<160)list.push([x,y]);
  let good=0,done=0;
  const update=()=>{if(current!==generation)return;status.textContent='지도 타일 '+good+'/'+list.length;if(good)notice.hidden=true;else if(done===list.length){notice.hidden=false;notice.textContent='지도 이미지 수신 실패 · 도메인 인증 또는 API 응답 확인 필요';}};
  for(const [x,y] of list){
   const img=document.createElement('img');img.alt='';img.draggable=false;img.style.left=Math.round(x*256-left)+'px';img.style.top=Math.round(y*256-top)+'px';
   img.onload=()=>{if(current!==generation)return;good++;done++;update();};
   img.onerror=()=>{if(current!==generation)return;img.remove();done++;update();};
   // Real browser Referer on the registered site. No AWS tile proxy.
   img.referrerPolicy='strict-origin-when-cross-origin';img.src=tileUrl(x,y);tiles.append(img);
  }
  update();
 }
 const schedule=()=>{cancelAnimationFrame(pending);pending=requestAnimationFrame(render);};
 function change(delta){zoom=Math.max(5,Math.min(18,zoom+delta));schedule();}
 document.getElementById('plus').onclick=()=>change(1);
 document.getElementById('minus').onclick=()=>change(-1);
 document.getElementById('reset').onclick=()=>{center=start.slice();zoom=startZoom;schedule();};
 map.addEventListener('wheel',ev=>{ev.preventDefault();change(ev.deltaY<0?1:-1);},{passive:false});
 map.addEventListener('pointerdown',ev=>{if(ev.button!==0)return;drag=[ev.clientX,ev.clientY];map.setPointerCapture(ev.pointerId);});
 map.addEventListener('pointermove',ev=>{if(!drag)return;tiles.style.transform='translate('+(ev.clientX-drag[0])+'px,'+(ev.clientY-drag[1])+'px)';});
 map.addEventListener('pointerup',ev=>{if(!drag)return;center[0]-=(ev.clientX-drag[0])*res();center[1]+=(ev.clientY-drag[1])*res();drag=null;tiles.style.transform='';clamp();schedule();});
 map.addEventListener('pointercancel',()=>{drag=null;tiles.style.transform='';});
 new ResizeObserver(schedule).observe(map);schedule();
})();
