'use strict';
(() => {
 const notice=document.getElementById('notice'),reset=document.getElementById('reset');
 const signal=state=>{if(window.parent!==window)window.parent.postMessage({type:'JZ_ROADVIEW_STATUS',state},location.origin);};
 const fail=(s)=>{notice.textContent=s;notice.hidden=false;reset.disabled=true;signal('failed');};
 window.addEventListener('hashchange',()=>location.reload());
 const p=new URLSearchParams(location.hash.slice(1));
 const latRaw=p.get('lat'),lonRaw=p.get('lon');
 const lat=Number(latRaw),lon=Number(lonRaw);
 if(!latRaw||!lonRaw||!Number.isFinite(lat)||!Number.isFinite(lon)||lat<32||lat>39.5||lon<124||lon>132){fail('건물 좌표를 지정한 후 로드뷰를 열어 주세요.');return;}
 if(!/^[a-f0-9]{32}$/i.test(window.jejuRoadviewKey||'')){fail('카카오맵 배포 설정이 필요합니다.');return;}
 let timer=setTimeout(()=>fail('로드뷰 연결 시간을 초과했습니다. 도메인 설정과 네트워크를 확인하세요.'),18000);
 const script=document.createElement('script');
 script.src='https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&appkey='+encodeURIComponent(window.jejuRoadviewKey);
 script.onerror=()=>{clearTimeout(timer);fail('카카오맵 SDK를 불러오지 못했습니다.');};
 script.onload=()=>{
  if(!window.kakao?.maps?.load){clearTimeout(timer);fail('카카오맵 인증 또는 도메인 설정을 확인하세요.');return;}
  kakao.maps.load(()=>{
   try{
    const pos=new kakao.maps.LatLng(lat,lon);
    const rv=new kakao.maps.Roadview(document.getElementById('roadview'));
    const client=new kakao.maps.RoadviewClient();
    let loading=false;
    function start(){
      if(loading)return;
      loading=true;reset.disabled=true;
      notice.textContent='인근 로드뷰를 불러오는 중…';notice.hidden=false;
      clearTimeout(timer);timer=setTimeout(()=>{loading=false;fail('로드뷰 연결 시간이 초과되었습니다.');},18000);
      client.getNearestPanoId(pos,80,panoId=>{
        if(!loading)return;
        if(panoId===null||panoId===undefined){clearTimeout(timer);loading=false;fail('이 위치 주변에 로드뷰 촬영 지점이 없습니다.');return;}
        rv.setPanoId(panoId,pos);
      });
    }
    const ready=()=>{clearTimeout(timer);loading=false;notice.hidden=true;reset.disabled=false;signal('ready');};
    kakao.maps.event.addListener(rv,'init',ready);
    kakao.maps.event.addListener(rv,'panoid_changed',ready);
    reset.addEventListener('click',start);
    window.addEventListener('resize',()=>{if(typeof rv.relayout==='function')rv.relayout();});
    start();
   }catch(_){clearTimeout(timer);fail('로드뷰 초기화에 실패했습니다.');}
  });
 };
 document.head.appendChild(script);
})();
