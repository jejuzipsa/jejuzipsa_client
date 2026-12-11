export function validateManifest(m){
 if(!m||typeof m!=='object'||typeof m.version!=='string'||!/^\d{1,6}\.\d{1,6}\.\d{1,6}(?:-alpha\.\d{1,6})?$/.test(m.version))return null;
 if(typeof m.release_tag!=='string'||!m.release_tag.startsWith('v'+m.version+'-build-')||!/^([0-9a-f]{8})$/.test(m.release_tag.slice(('v'+m.version+'-build-').length)))return null;
 const expected='https://github.com/jejuzipsa/PropertyManagement_JejuZipsa/releases/download/'+m.release_tag+'/JejuZipsaSetup-v'+m.version+'.exe';
 if(m.download_url!==expected||typeof m.sha256!=='string'||!/^([0-9a-f]{64})$/.test(m.sha256)||!Number.isSafeInteger(m.size)||m.size<=0||typeof m.published_at!=='string'||!Number.isFinite(Date.parse(m.published_at)))return null;
 return m;
}
async function show(){
 const el=id=>document.getElementById(id),link=el('update-download');
 try{
  const r=await fetch('./version.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!r.ok)throw Error('unavailable');
  const data=await r.text();if(data.length>16384)throw Error('size');
  const m=validateManifest(JSON.parse(data));if(!m)throw Error('invalid');
  el('update-version').textContent=m.version;
  el('update-size').textContent='설치 파일 · 약 '+Math.round(m.size/1000000)+' MB';
  el('update-date').textContent='배포일 '+new Date(m.published_at).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'});
  el('update-hash').textContent=m.sha256;
  link.href=m.download_url;link.hidden=false;
  el('update-status').textContent='다운로드 후 설치 프로그램을 실행하세요.';
 }catch{link.hidden=true;link.removeAttribute('href');el('update-version').textContent='확인 불가';el('update-status').textContent='최신 버전 정보를 확인할 수 없습니다. 잠시 후 새로고침해 주세요.';}
}
if(typeof document!=='undefined')show();
