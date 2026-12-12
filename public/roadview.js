'use strict';
(() => {
 const notice=document.getElementById('notice'),reset=document.getElementById('reset');
 const signal=state=>{if(window.parent!==window)window.parent.postMessage({type:'JZ_ROADVIEW_STATUS',state},location.origin);};
 let timer=null,loading=false,generation=0,initial=null,target=null,rv=null,pos=null;
 function stop(){clearTimeout(timer);timer=null;loading=false;generation++;}
 function fail(s){stop();notice.textContent=s;notice.hidden=false;reset.disabled=false;signal('failed');}
 function wait(){stop();loading=true;reset.disabled=true;notice.textContent='인근 로드뷰를 불러오는 중…';notice.hidden=false;
  const token=generation;timer=setTimeout(()=>{if(token===generation)fail('로드뷰 연결 시간이 초과되었습니다. 처음 위치 버튼으로 다시 시도하세요.');},18000);return token;}
 function ready(){stop();notice.hidden=true;reset.disabled=false;signal('ready');}
 window.addEventListener('hashchange',()=>location.reload());
 const p=new URLSearchParams(location.hash.slice(1));
 const latRaw=p.get('lat'),lonRaw=p.get('lon');
 const lat=Number(latRaw),lon=Number(lonRaw);
 if(!latRaw||!lonRaw||!Number.isFinite(lat)||!Number.isFinite(lon)||lat<32||lat>39.5||lon<124||lon>132){fail('건물 좌표를 지정한 후 로드뷰를 열어 주세요.');reset.disabled=true;return;}
 if(!/^[a-f0-9]{32}$/i.test(window.jejuRoadviewKey||'')){fail('카카오맵 배포 설정이 필요합니다.');reset.disabled=true;return;}
 reset.addEventListener('click',()=>{
  if(loading)return;
  if(!initial||!rv){location.reload();return;}
  try{
   if(rv.getPanoId()===initial.panoId){rv.setViewpoint({...initial.viewpoint});ready();return;}
   target=initial.panoId;wait();rv.setPanoId(target,pos);
  }catch(_){fail('처음 위치 복원에 실패했습니다. 다시 시도하세요.');}
 });
 const sdkToken=wait();
 const script=document.createElement('script');
 script.src='https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&appkey='+encodeURIComponent(window.jejuRoadviewKey);
 script.onerror=()=>{if(sdkToken===generation)fail('카카오맵 SDK를 불러오지 못했습니다.');};
 script.onload=()=>{
  if(sdkToken!==generation)return;
  if(!window.kakao?.maps?.load){fail('카카오맵 인증 또는 도메인 설정을 확인하세요.');return;}
  kakao.maps.load(()=>{
   if(sdkToken!==generation)return;
   try{
    pos=new kakao.maps.LatLng(lat,lon);
    rv=new kakao.maps.Roadview(document.getElementById('roadview'));
    const client=new kakao.maps.RoadviewClient();
    const arrived=()=>{
     if(!loading||target===null)return;
     try{
      if(rv.getPanoId()!==target)return;
      if(!initial){const v=rv.getViewpoint();initial={panoId:target,viewpoint:{pan:v.pan,tilt:v.tilt,zoom:v.zoom}};}
      else rv.setViewpoint({...initial.viewpoint});
      ready();
     }catch(_){fail('로드뷰 위치를 확인하지 못했습니다. 다시 시도하세요.');}
    };
    kakao.maps.event.addListener(rv,'init',arrived);
    kakao.maps.event.addListener(rv,'panoid_changed',arrived);
    window.addEventListener('resize',()=>{if(typeof rv.relayout==='function')rv.relayout();});
    const token=wait();
    client.getNearestPanoId(pos,80,panoId=>{
     if(token!==generation||!loading)return;
     if(panoId===null||panoId===undefined){fail('이 위치 주변에 로드뷰 촬영 지점이 없습니다.');return;}
     try{target=panoId;rv.setPanoId(panoId,pos);}
     catch(_){fail('로드뷰 초기화에 실패했습니다.');}
    });
   }catch(_){fail('로드뷰 초기화에 실패했습니다.');}
  });
 };
 document.head.appendChild(script);
})();
