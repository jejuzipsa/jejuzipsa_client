'use strict';
(()=>{
 const by=id=>document.getElementById(id);
 const make=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
 const home=by('jz-home'),detail=by('jz-detail');
 const preview=by('jz-preview'),dialog=by('jz-login-dialog'),host=by('jz-login-host'),status=by('jz-login-status');
 const loading=by('auth-loading'),login=by('login'),portalMain=login.parentElement,close=by('jz-login-close');
 const publicTitle='제주집사 | 위탁관리 · 청소관리 · 시설물관리';
 const managementUrl='/?manage=1';
 // URL only chooses presentation. Authentication and role checks remain in app.js.
 function isManagementEntry(){
  const params=new URLSearchParams(location.search);
  return params.get('manage')==='1'||params.get('site-admin')==='1'||params.has('code')||params.has('error');
 }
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
 // Public cards are native hash links, usable before JavaScript initializes.
 // The public catalog follows rows 1–46 of 제주집사_청소서비스_단가표_조정용(1).xlsx.
 // Item fields: name, brief description, scope note, optional one-time price, optional regular price.
 // No provisional spreadsheet prices are published; populate optional prices only after approval.
 const cleaningGroups=[
  {id:'common-regular',name:'건물 정기청소',description:'건물의 공용공간을 정기적으로 관리합니다.',items:[
   ['계단 정기청소 (벽·난간·손잡이 포함)','계단 바닥과 벽면, 난간 및 손잡이의 일상 오염을 정리합니다.','층수와 오염 상태, 방문 주기에 따라 작업 범위를 협의합니다.'],
   ['복도 정기청소','공용 복도 바닥의 먼지와 오염을 제거합니다.','복도 길이와 바닥 재질, 방문 주기를 확인합니다.'],
   ['현관·로비 청소','출입구, 현관 바닥과 로비 공용 공간을 정리합니다.','유리와 매트 등 추가 작업 범위는 협의합니다.'],
   ['엘리베이터 청소','승강기 내부 바닥, 벽면 및 손이 닿는 부분을 청소합니다.','승강기 대수와 표면 재질을 확인하며 기계 설비 분해는 포함하지 않습니다.'],
   ['공용 화장실 청소','세면대, 변기, 바닥 등 공용 화장실의 일반 오염을 청소합니다.','시설 수와 이용 빈도에 따라 관리 주기를 협의합니다.'],
   ['주차장 청소 (지상·지하)','주차장 바닥의 먼지와 일반 쓰레기를 정리합니다.','면적과 지상·지하 환경, 기계세척 필요 여부를 확인합니다.'],
   ['분리수거장 청소','분리수거장과 주변 바닥의 오염을 정리합니다.','폐기물 운반·처리 및 대량 폐기물은 별도 협의합니다.'],
   ['공용시설 청소','공용시설의 바닥과 일반적으로 이용하는 공간을 관리합니다.','시설 종류, 면적 및 관리 주기를 확인합니다.'],
   ['건물 주변 청소','건물 주변 통행로와 접근 가능한 외부 공간을 정리합니다.','관리 면적과 폐기물 처리 범위를 확인합니다.']
  ]},
  {id:'common-special',name:'건물 특별청소',description:'일상 관리만으로 해결하기 어려운 건물 공용공간의 오염을 관리합니다.',items:[
   ['공용 유리창 청소 (계단·복도·창틀)','공용 유리와 창틀의 먼지 및 오염을 청소합니다.','안전하게 접근 가능한 범위를 확인합니다.'],
   ['건물 대청소','건물 공용공간의 누적 먼지와 오염을 집중적으로 정리합니다.','면적과 오염도, 필요한 추가 작업을 확인합니다.'],
   ['계단·복도 기계세척','바닥 재질과 상태에 맞춰 기계 세척 범위를 검토합니다.','사용 장비, 면적 및 통행 조건을 협의합니다.'],
   ['바닥 왁스·코팅','바닥 상태를 살펴보고 왁스 또는 코팅 작업을 협의합니다.','기존 코팅 박리 여부와 바닥 재질에 따라 견적을 안내합니다.'],
   ['석재 바닥 광택','석재 바닥의 표면 상태와 광택 회복 범위를 확인합니다.','석재 종류와 손상 상태에 따라 작업 가능 여부를 확인합니다.'],
   ['타일·줄눈 청소','타일 표면과 줄눈에 쌓인 오염을 청소합니다.','오염 정도와 줄눈 상태를 확인합니다.'],
   ['카펫 청소','카펫의 먼지와 일반 오염을 관리합니다.','재질과 오염도, 세척 방법을 확인합니다.'],
   ['벽면·천장 청소','접근 가능한 공용 벽과 천장의 먼지 및 오염을 정리합니다.','도장면 상태와 작업 높이에 따라 범위를 협의합니다.'],
   ['조명기구 청소','안전하게 접근 가능한 조명 외부 표면의 먼지를 정리합니다.','설비 분해 및 전기 수리는 포함하지 않습니다.'],
   ['지하실·창고 청소','지하실과 창고의 먼지 및 바닥 오염을 정리합니다.','보관 물품 이동과 폐기물 처리는 별도로 협의합니다.'],
   ['공용 화장실 대청소','화장실 바닥과 위생기구의 누적 오염을 집중 청소합니다.','시설 상태와 물때 등 오염 범위를 확인합니다.']
  ]},
  {id:'exterior',name:'건물 외부청소',description:'건물 외부의 일반 오염을 현장 조건에 맞춰 관리합니다.',items:[
   ['외벽 청소','외벽 표면의 오염과 작업 범위를 확인합니다.','높이, 외장재 및 안전 조건에 따라 작업 가능 여부를 협의합니다.'],
   ['외부 유리창 청소','외부 유리 표면의 일반 오염을 확인하고 청소 범위를 정합니다.','안전한 접근 가능 여부를 현장에서 확인합니다.'],
   ['옥상 청소','옥상의 먼지와 낙엽 등 일반 오염을 정리합니다.','옥상 출입 및 안전 조건과 청소 면적을 확인합니다.'],
   ['옥상 배수구 청소','접근 가능한 옥상 배수구 입구의 낙엽과 이물질을 정리합니다.','배관 내부 막힘 복구는 별도입니다.'],
   ['건물 배수로 청소','외부 배수로 주변의 낙엽과 이물질을 정리합니다.','배수로 구조 및 막힘 상태를 확인합니다.'],
   ['주차장 고압세척','주차장 바닥의 누적 오염에 대한 세척 범위를 확인합니다.','바닥 재질과 배수, 장비 사용 조건을 확인합니다.'],
   ['외부 바닥 고압세척','외부 포장면의 오염과 세척 가능 범위를 확인합니다.','표면 손상 위험, 급수와 배수 조건을 협의합니다.'],
   ['간판 청소','간판의 접근 가능한 외부 표면 세척을 검토합니다.','높이 및 전기·안전 조건에 따라 가능 여부를 확인합니다.'],
   ['캐노피·차양 청소','캐노피와 차양의 표면 오염을 확인합니다.','높이와 재질, 안전 접근 조건을 검토합니다.'],
   ['담장·펜스 청소','담장과 펜스 표면의 일반 오염을 정리합니다.','길이와 재질, 오염 상태에 따라 범위를 협의합니다.'],
   ['태양광 패널 청소','패널 표면의 오염 및 접근 조건을 확인합니다.','전기·고소 안전 및 제조사 지침에 따라 작업 가능 여부를 별도 확인합니다.'],
   ['외벽 이끼 제거','외벽 표면의 이끼와 오염 상태를 확인합니다.','외장재와 높이, 손상 위험에 따라 가능 여부를 협의합니다.']
  ]},
  {id:'room',name:'주택 청소',description:'입실·퇴실 및 생활 공간에 필요한 청소를 안내합니다.',items:[
   ['입실 청소','입실 전에 호실의 먼지와 일반 오염을 청소합니다.','호실 면적과 기존 오염 상태에 따라 범위를 협의합니다.'],
   ['퇴실 청소','퇴실한 호실의 바닥과 생활 공간을 정리합니다.','남은 짐이나 폐기물, 오염 상태를 확인합니다.'],
   ['신축 입주청소','신축 호실의 공사 먼지와 입주 전 일반 오염을 정리합니다.','공사 잔재 및 오염 정도를 확인합니다.'],
   ['공실 청소','비어 있는 호실의 먼지와 가벼운 오염을 정리합니다.','공실 기간과 오염 상태를 확인합니다.'],
   ['거주 청소','거주 중인 호실의 일반 생활 오염을 청소합니다.','가구 및 물품 이동, 작업 가능한 범위를 협의합니다.'],
   ['숙박시설 객실 청소','객실 이용 후 바닥과 생활 공간을 정리합니다.','세탁·비품 관리와 방문 일정은 별도 협의합니다.'],
   ['사무실·상가 청소','사무실과 상가의 바닥 및 공용 생활 공간을 청소합니다.','영업 시간과 면적, 집기 등 청소 범위를 확인합니다.'],
   ['호실 화장실 청소','호실 화장실의 바닥, 변기 및 세면대 오염을 청소합니다.','시설과 오염 상태에 따라 작업 범위를 확인합니다.'],
   ['호실 창문 청소 (내·외부·창틀)','호실 유리와 창틀의 일반 오염을 청소합니다.','외부는 안전 접근 가능한 범위를 확인합니다.'],
   ['방충망 청소','접근 가능한 방충망의 먼지와 오염을 정리합니다.','방충망 상태와 탈착 가능 여부를 확인합니다.'],
   ['베란다·발코니 청소','베란다와 발코니의 바닥 및 일반 오염을 청소합니다.','면적과 배수 상태, 보관 물품을 확인합니다.'],
   ['주방 청소','주방 표면과 일반 생활 오염을 청소합니다.','기름 오염 및 집기, 작업 범위를 확인합니다.'],
   ['주방 후드 청소','가정용 후드의 접근 가능한 표면과 필터 오염을 청소합니다.','기기 분해·수리 및 업소용 설비는 별도 확인합니다.'],
   ['붙박이장·수납장 청소','수납장 내부와 외부 표면의 먼지를 정리합니다.','수납 물품 이동과 재질, 수량에 따라 범위를 협의합니다.']
  ]}
 ];
 const catalog=by('jz-catalog'),managementIntro=by('jz-management-intro'),facilityIntro=by('jz-facility-intro'),cleaningIntro=by('jz-cleaning-intro'),serviceNav=by('jz-service-nav'),menuToggle=by('jz-menu-toggle');
 // Stable catalog IDs are assigned once from the approved 46-row baseline.
 const catalogDefaults=cleaningGroups.flatMap(group=>group.items.map(([name,summary,note],i)=>({
  id:group.id+'-'+String(i+1).padStart(2,'0'),name,summary,note,oneTime:null,regular:null
 })));
 // Approved illustrative defaults; CMS uploads remain higher priority by stable item ID.
 const defaultItemPhotos=Object.fromEntries(Array.from({length:8},(_,i)=>{const id='common-regular-'+String(i+1).padStart(2,'0');return [id,'/assets/cleaning/'+id+'.webp?v=1'];}));
 const defaultGroupText=Object.fromEntries(cleaningGroups.map(({id,name,description})=>[id,{name,description}]));
 let publicGroupText=defaultGroupText;
 function validateGroupText(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==cleaningGroups.length)return null;
  for(const {id} of cleaningGroups){const row=input[id];if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==2||typeof row.name!=='string'||!row.name.trim()||row.name.length>60||typeof row.description!=='string'||row.description.length>500)return null;}
  return input;
 }
 document.addEventListener('jz-catalog-defaults-request',event=>{
  if(event.detail&&typeof event.detail==='object'){event.detail.catalog=structuredClone(catalogDefaults);event.detail.groupText=structuredClone(defaultGroupText);event.detail.itemPhotos={...defaultItemPhotos};}
 });
 const defaultCardOrder=cleaningGroups.map(g=>g.id);
 const emptyCards=()=>({order:[...defaultCardOrder],services:{},items:{}});
 let publicCards=emptyCards();
 const orderedGroups=(settings,groups=cleaningGroups)=>settings.order.map(id=>groups.find(g=>g.id===id)).filter(Boolean);
 function validateCards(value,rows){
  if(!value||typeof value!=='object'||!Array.isArray(value.order)||value.order.length!==4||new Set(value.order).size!==4||!value.order.every(id=>defaultCardOrder.includes(id)))return null;
  for(const [key,ids] of [['services',['trust','cleaning','facility']],['items',rows.map(r=>r.id)]]){
   if(!value[key]||typeof value[key]!=='object'||Array.isArray(value[key]))return null;
   for(const [id,v] of Object.entries(value[key]))if(!ids.includes(id)||!v||!cmsPhotoId(v.asset)||!Number.isInteger(v.x)||v.x<0||v.x>100||!Number.isInteger(v.y)||v.y<0||v.y>100||typeof v.flip!=='boolean')return null;
  }
  return value;
 }
 function cardImage(settings,url,cls){
  if(!settings||!url)return null;
  const img=make('img',null,cls);img.alt='';img.src=url;img.decoding='async';img.loading='lazy';
  img.style.objectPosition=(settings.flip?100-settings.x:settings.x)+'% '+settings.y+'%';img.style.transform=settings.flip?'scaleX(-1)':'none';return img;
 }
 function applyServiceCards(root,settings,imageUrl){
  for(const [key,division] of [['trust','0'],['cleaning','2'],['facility','1']]){
   const node=root.querySelector('.jz-card[data-jz-division="'+division+'"]');if(!node)continue;
   const row=settings.services[key],url=row&&imageUrl(row.asset);
   const prev=node.querySelector('.jz-custom-service-image');
   if(prev&&prev.getAttribute('src')===url){prev.style.objectPosition=(row.flip?100-row.x:row.x)+'% '+row.y+'%';prev.style.transform=row.flip?'scaleX(-1)':'none';continue;}
   prev?.remove();node.classList.toggle('jz-custom-service',Boolean(url));
   const img=cardImage(row,url,'jz-custom-service-image');if(img){img.addEventListener('error',()=>{if(node.querySelector('.jz-custom-service-image')===img){img.remove();node.classList.remove('jz-custom-service');}});node.prepend(img);}
  }
 }
 function orderIntro(root,settings,groupText=publicGroupText){
  const list=root.querySelector('#jz-intro-groups');if(!list)return;
  for(const id of settings.order){const link=[...list.children].find(n=>n.getAttribute('href')==='#division-2-category-'+id);if(link){const name=groupText[id].name||'(이름 입력)';link.querySelector('b').textContent=name;link.setAttribute('aria-label',name+' 가격 보기');list.append(link);}}
 }
 const formatCatalogPrice=price=>price===null?undefined:price.toLocaleString('ko-KR')+'원';
 const catalogBaselineIds=new Set(catalogDefaults.map(row=>row.id));
 const validPublicCatalogId=id=>typeof id==='string'&&(catalogBaselineIds.has(id)||cleaningGroups.some(g=>new RegExp('^'+g.id+'-new-[a-f0-9]{32}$').test(id)));
function cmsPriceOptions(input){
  const keys=['contract','oneTime','regular'];
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3)return null;
  const result={};
  for(const key of keys){
    const v=input[key],fields=['enabled','label','unit','condition',...(key==='contract'?['amount']:[])];
    if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==fields.length||!fields.every(k=>Object.hasOwn(v,k))||
      typeof v.enabled!=='boolean'||typeof v.label!=='string'||!v.label.trim()||v.label.length>30||
      !(key==='oneTime'?['회당','평당']:['회당','평당','월간']).includes(v.unit)||
      typeof v.condition!=='string'||v.condition.length>100)return null;
    if(key==='contract'&&v.amount!==null&&(!Number.isSafeInteger(v.amount)||v.amount<0||v.amount>1000000000))return null;
    result[key]=Object.fromEntries(fields.map(k=>[k,v[k]]));
  }
  return result;
}
 function validatedCatalog(rows){
  if(!Array.isArray(rows)||rows.length>200)return null;
  const seen=new Set();
  for(const row of rows){
   if(!row||typeof row!=='object'||Array.isArray(row)||!validPublicCatalogId(row.id)||seen.has(row.id)||Object.keys(row).length!==6+(Object.hasOwn(row,'perPyeong')?1:0)+(Object.hasOwn(row,'priceOptions')?1:0))return null;
   if(Object.hasOwn(row,'perPyeong')&&typeof row.perPyeong!=='boolean')return null;
   if(Object.hasOwn(row,'priceOptions')&&!cmsPriceOptions(row.priceOptions))return null;
   seen.add(row.id);
   for(const [field,max] of [['name',120],['summary',500],['note',500]])if(typeof row[field]!=='string'||row[field].length>max||(field==='name'&&!row[field].trim()))return null;
   for(const field of ['oneTime','regular'])if(row[field]!==null&&(!Number.isSafeInteger(row[field])||row[field]<0||row[field]>1000000000))return null;
  }
  return rows;
 }
 const catalogItem=row=>[row.name,row.summary,row.note,Number.isSafeInteger(row.oneTime)?formatCatalogPrice(row.oneTime):undefined,Number.isSafeInteger(row.regular)?formatCatalogPrice(row.regular):undefined,row.id,row.hidden===true,row.perPyeong===true,row.priceOptions];
 function applyCatalog(rows){
  let changed=false;
  for(const group of cleaningGroups){
   const next=rows.filter(row=>row.id.startsWith(group.id+'-')).map(catalogItem);
   if(JSON.stringify(next)!==JSON.stringify(group.items)){group.items=next;changed=true;}
  }
  if(changed){const current=renderedGroup;renderedGroup=null;if(current&&!catalog.hidden)renderCatalog(current);}
 }
 const groupHash=group=>'#division-2-category-'+group.id;
 function categoryIcon(group,cls){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.setAttribute('viewBox','0 0 480 480');svg.classList.add(cls);
  const use=document.createElementNS('http://www.w3.org/2000/svg','use');use.setAttribute('href','#jz-icon-'+group.id);svg.append(use);return svg;
 }
 // Price links appear only in the first immersive cleaning screen.
 for(const group of cleaningGroups){
  const link=make('a',null,'jz-intro-price-link');link.href=groupHash(group);link.setAttribute('aria-label',group.name+' 가격 보기');
  const copy=make('div',null,'jz-intro-link-copy');copy.append(make('b',group.name),make('small','가격 보기'));
  const arrow=make('span','↗','jz-intro-arrow');arrow.setAttribute('aria-hidden','true');
  link.append(categoryIcon(group,'jz-intro-icon'),copy,arrow);
  by('jz-intro-groups').append(link);
 }
 function priceBox(label,price,cls,condition){
  const box=make('div',null,'jz-price '+cls);box.append(make('span',label),make('strong',price||'협의'));if(condition)box.append(make('small',condition,'jz-price-condition'));return box;
 }
 let renderedGroup=null;
 function renderCatalog(group,root=document,groups=orderedGroups(publicCards),editing=false,settings=publicCards,imageUrl=cmsMediaPath,groupText=publicGroupText){
  if(root===document){if(renderedGroup===group)return;renderedGroup=group;}
  const find=id=>root.querySelector('#'+id);
  const categories=find('jz-categories');categories.replaceChildren();
  for(const item of groups){
   const link=make('a',null,'jz-category-button');link.href=groupHash(item);
   if(item===group)link.setAttribute('aria-current','true');if(editing)link.draggable=true;
   link.append(categoryIcon(item,'jz-category-icon'),make('span',groupText[item.id].name||'(이름 입력)'));categories.append(link);
  }
  find('jz-category-title').textContent=groupText[group.id].name||'(이름 입력)';
  find('jz-category-description').textContent=groupText[group.id].description;
  find('jz-category-watermark').replaceChildren(categoryIcon(group,'jz-watermark-icon'));
  const grid=find('jz-price-grid');grid.replaceChildren();
  for(const [index,[name,summary,note,oneTime,regular,itemId,hidden,perPyeong,priceOptions]] of group.items.entries()){
   const card=make('article',null,'jz-price-card'),head=make('div',null,'jz-price-card-head'),title=make('h4',name);
   const more=make('button','더보기','jz-price-more');more.type='button';
   const question=make('button','?','jz-price-question');question.type='button';question.setAttribute('aria-label',name+' 설명');
   const description=make('div',null,'jz-price-description'),extra=make('p',note,'jz-price-extra');
   const id='jz-price-info-'+group.id+'-'+index;description.id=id;extra.hidden=true;
   description.append(make('p',summary,'jz-price-summary'),extra);
   for(const button of [question,more]){button.setAttribute('aria-controls',id);button.setAttribute('aria-expanded','false');button.addEventListener('click',()=>{
    const expanded=question.getAttribute('aria-expanded')!=='true';card.classList.toggle('jz-price-expanded',expanded);extra.hidden=!expanded;
    question.setAttribute('aria-expanded',String(expanded));more.setAttribute('aria-expanded',String(expanded));more.textContent=expanded?'접기':'더보기';
   });}
   head.append(categoryIcon(group,'jz-item-icon'),title,question);
   const image=settings.items[itemId],url=image&&imageUrl(image.asset),defaultUrl=defaultItemPhotos[itemId||group.id+'-'+String(index+1).padStart(2,'0')];
   const custom=Boolean(image&&url),photo=custom?cardImage(image,url,'jz-price-card-photo'):defaultUrl?cardImage({x:50,y:50,flip:false},defaultUrl,'jz-price-card-photo'):null;
   if(photo){if(!custom)photo.alt='AI 생성 서비스 안내용 예시 이미지';card.classList.add('jz-price-has-photo');photo.addEventListener('error',()=>{photo.remove();card.classList.remove('jz-price-has-photo');});card.append(photo);}
   const prices=make('div',null,'jz-prices');
   const options=priceOptions||{contract:{enabled:false},oneTime:{enabled:true,label:'1회 청소',unit:perPyeong?'평당':'회당'},regular:{enabled:true,label:'정기 청소',unit:'회당'}};
   const enabled=['contract','oneTime','regular'].filter(key=>options[key].enabled);
   for(const key of enabled){
    const option=options[key],price=key==='contract'?(Number.isSafeInteger(option.amount)?formatCatalogPrice(option.amount):undefined):key==='oneTime'?oneTime:regular;
    const unit=key==='oneTime'&&option.unit==='회당'?'': ' ('+option.unit+')';
    const box=priceBox(option.label+unit,price,'jz-price-'+(key==='oneTime'?'once':key),option.condition);
    if(enabled.length===1||enabled.length===3&&key==='contract')box.classList.add('jz-price-wide');
    prices.append(box);
   }
   if(!enabled.length)prices.append(priceBox('별도 견적 문의',undefined,'jz-price-wide'));
   card.append(head,prices,description,more);
   if(editing){card.draggable=true;card.dataset.cmsCatalogId=itemId;card.tabIndex=0;card.setAttribute('aria-label',(name||'새 청소 항목')+' 편집');if(hidden){card.classList.add('jz-cms-catalog-hidden');card.prepend(make('span','숨김 · 고객에게 미표시','jz-cms-catalog-hidden-label'));}}
   grid.append(card);
  }
  if(!group.items.length)grid.append(make('p','현재 공개된 청소 항목이 없습니다.','jz-catalog-empty'));
  if(editing){const add=make('button','+ 항목 추가','jz-cms-catalog-add');add.type='button';add.dataset.cmsCatalogAdd=group.id;grid.append(add);}
 }
 function closeMenu(){menuToggle.setAttribute('aria-expanded','false');serviceNav.classList.remove('jz-menu-open');}
 menuToggle.addEventListener('click',()=>{const expanded=menuToggle.getAttribute('aria-expanded')!=='true';menuToggle.setAttribute('aria-expanded',String(expanded));serviceNav.classList.toggle('jz-menu-open',expanded);});
 serviceNav.addEventListener('click',closeMenu);
 detail.addEventListener('keydown',event=>{if(event.key==='Escape'&&menuToggle.getAttribute('aria-expanded')==='true'){closeMenu();menuToggle.focus();}});
 // The static approved brochure is the fallback, including when AWS is offline.
 // Only the public projection is requested; no login cookie or token travels with it.
 const cmsPhotoId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
 const cmsMediaPages={home:home,trust:managementIntro,cleaning:cleaningIntro,facility:facilityIntro};
 const cmsHeroNodes={home:by('jz-home-photo'),trust:managementIntro.querySelector('.jz-landing-photo'),cleaning:cleaningIntro.querySelector('.jz-landing-photo'),facility:facilityIntro.querySelector('.jz-landing-photo')};
 for(const node of Object.values(cmsHeroNodes))node.dataset.cmsOriginal=node.getAttribute('src');
 const cmsEmptyMedia=()=>Object.fromEntries(Object.keys(cmsMediaPages).map(k=>[k,{hero:null,sections:[]}]));
 const cmsMediaPath=id=>'/api/session/homepage-media/'+id;
 function validatedMedia(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==4)return null;
  const seen=new Set();
  for(const page of Object.keys(cmsMediaPages)){
   const value=input[page];
   if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['hero','sections','heroPortrait','heroPosition','portraitPosition'].includes(k))||!(value.hero===null||cmsPhotoId(value.hero))||!Array.isArray(value.sections)||value.sections.length>(page==='home'?0:6))return null;
   if(Object.hasOwn(value,'heroPortrait')&&value.heroPortrait!==null&&!cmsPhotoId(value.heroPortrait))return null;
   const validPosition=p=>p===null||p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===2&&['x','y'].every(k=>Number.isInteger(p[k])&&p[k]>=0&&p[k]<=100);
   if(['heroPosition','portraitPosition'].some(k=>Object.hasOwn(value,k)&&!validPosition(value[k])))return null;
   for(const row of value.sections){
    if(!row||Object.keys(row).length!==5||!cmsPhotoId(row.id)||seen.has(row.id)||!['photo','video','text'].includes(row.type)||typeof row.title!=='string'||row.title.length>120||typeof row.caption!=='string'||row.caption.length>1000)return null;
    if(row.type==='photo'?!cmsPhotoId(row.asset):row.type==='video'?typeof row.asset!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(row.asset):row.asset!==''||!(row.title.trim()||row.caption.trim()))return null;
    seen.add(row.id);
   }
  }
  return input;
 }
 function stopCmsVideos(){
  for(const frame of document.querySelectorAll('.jz-cms-video-frame')){
   const button=frame.parentElement.querySelector('.jz-cms-video-play');frame.remove();if(button)button.hidden=false;
  }
 }
 const heroGeneration=new WeakMap(),portraitMedia=window.matchMedia('(orientation: portrait)');
 const heroChoice=(value,portrait)=>({id:(portrait&&value.heroPortrait)||value.hero,position:(portrait&&value.portraitPosition)||value.heroPosition||null});
 function heroPosition(node,position,custom){
  node.style.objectPosition=position?((!custom&&node.classList.contains('jz-cleaning-photo')?100-position.x:position.x)+'% '+position.y+'%'):'';
 }
 function setCmsHero(node,choice,fallback){
  const token=(heroGeneration.get(node)||0)+1;heroGeneration.set(node,token);
  const original=node.dataset.cmsOriginal;
  const apply=(path,custom,position)=>{if(node.getAttribute('src')!==path)node.src=path;node.classList.toggle('jz-cms-hero-custom',custom);heroPosition(node,position,custom);};
  const load=(selected,alternate)=>{
   if(!selected.id){apply(original,false,selected.position);return;}
   const path=cmsMediaPath(selected.id);
   if(node.getAttribute('src')===path){apply(path,true,selected.position);return;}
   const candidate=new Image();candidate.decoding='async';
   candidate.onload=()=>{if(heroGeneration.get(node)===token)apply(path,true,selected.position);};
   candidate.onerror=()=>{if(heroGeneration.get(node)===token){if(alternate&&alternate.id!==selected.id)load(alternate,null);else apply(original,false,selected.position);}};
   candidate.src=path;
  };
  load(choice,fallback);
 }
 let currentHeroMedia=null;
 function refreshCmsHeroes(){
  if(!currentHeroMedia)return;
  for(const [key,node] of Object.entries(cmsHeroNodes)){
   const value=currentHeroMedia[key],choice=heroChoice(value,portraitMedia.matches);
   setCmsHero(node,choice,heroChoice(value,false));
  }
 }
 portraitMedia.addEventListener('change',refreshCmsHeroes);
 function renderCmsSection(row,mediaPath=cmsMediaPath,interactive=true){
  const section=make('section',null,'jz-cms-section jz-cms-'+row.type);section.dataset.cmsSection=row.id;
  if(row.type==='photo'){
   section.classList.add('jz-landing-slide');
   const img=make('img',null,'jz-landing-photo');img.alt=row.title||'제주집사 작업 사진';img.loading='lazy';img.decoding='async';const src=mediaPath(row.asset);if(src)img.src=src;section.append(img);
   img.addEventListener('error',()=>{section.hidden=true;});
  }
  const copy=make('div',null,'jz-cms-copy');
  if(row.title)copy.append(make('h3',row.title));
  if(row.caption)copy.append(make('p',row.caption));
  if(copy.childElementCount)section.append(copy);
  if(row.type==='video'){
   const player=make('div',null,'jz-cms-player'),play=make('button','영상 재생','jz-cms-video-play');play.type='button';
   const external=make('a','YouTube에서 보기','jz-cms-video-link');external.href='https://www.youtube.com/watch?v='+row.asset;external.target='_blank';external.rel='noopener noreferrer';
   if(interactive)play.addEventListener('click',()=>{
    if(player.querySelector('iframe'))return;const frame=make('iframe',null,'jz-cms-video-frame');
    frame.title=row.title||'제주집사 영상';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
    frame.src='https://www.youtube-nocookie.com/embed/'+row.asset+'?autoplay=1';play.hidden=true;player.append(frame);
   });
   player.append(play);section.append(player,external);
  }
  return section;
 }
 let lastCmsMedia=null;
 function applyCmsMedia(value){
  const serial=JSON.stringify(value);if(serial===lastCmsMedia)return;lastCmsMedia=serial;
  stopCmsVideos();currentHeroMedia=value;refreshCmsHeroes();
  for(const [key,page] of Object.entries(cmsMediaPages)){
   if(key==='home')continue;
   let story=page.querySelector('.jz-landing-story');
   if(!story){story=make('div',null,'jz-landing-story');page.append(story);}
   story.replaceChildren(...value[key].sections.map(row=>renderCmsSection(row)));story.hidden=!value[key].sections.length;
  }
 }
 let cmsLoaded=false,cmsPending=null,cmsGeneration=0;
 function cmsTextUpdates(content,root=document,allowEmpty=false){
  const roots={home:root.querySelector('#jz-home .jz-brand-copy')};
  for(const [key,id] of Object.entries({trust:'jz-management-title',cleaning:'jz-cleaning-title',facility:'jz-facility-title'}))roots[key]=root.querySelector('#'+id)?.closest('.jz-cleaning-title');
  const updates=[];
  for(const key of Object.keys(roots)){
   const page=content?.[key],root=roots[key];
   if(!page||!root)return false;
   const selectors=key==='home'?['h1','.jz-eyebrow','p']:['h2','.jz-cleaning-lead','.jz-cleaning-description'];
   for(const [i,field] of ['title','headline','description'].entries()){
    const value=page[field],node=root.querySelector(selectors[i]);
    if(!node||typeof value!=='string'||value.length>[120,240,2000][i]||(!allowEmpty&&i<2&&!value.trim()))return false;
    updates.push([node,value]);
   }
  }
  return updates;
 }
 function applyCmsContent(content){
  const updates=cmsTextUpdates(content);if(!updates)return false;
  const rows=Object.hasOwn(content,'catalog')?validatedCatalog(content.catalog):catalogDefaults;
  const media=Object.hasOwn(content,'media')?validatedMedia(content.media):cmsEmptyMedia();
  const cards=Object.hasOwn(content,'cards')?validateCards(content.cards,rows||[]):emptyCards();
  const groupText=Object.hasOwn(content,'groupText')?validateGroupText(content.groupText):defaultGroupText;
  if(!rows||!media||!cards||!groupText)return false;
  for(const [node,value] of updates)node.textContent=value;
  const changed=JSON.stringify(cards)!==JSON.stringify(publicCards)||JSON.stringify(groupText)!==JSON.stringify(publicGroupText);publicCards=cards;publicGroupText=groupText;
  applyCatalog(rows);applyCmsMedia(media);applyServiceCards(document,cards,cmsMediaPath);orderIntro(document,cards);
  if(changed&&renderedGroup){const current=renderedGroup;renderedGroup=null;if(!catalog.hidden)renderCatalog(current);}
  return true;
 }
 // Capture the approved public template before any publication or session changes.
 // The frame has no scripts, forms, tokens or public/admin network API calls.
 const cmsPreviewTemplate=preview.cloneNode(true);
 for(const node of cmsPreviewTemplate.querySelectorAll('noscript'))node.remove();
 const cmsPreviewStyles=[...document.querySelectorAll('link[rel="stylesheet"]')].map(link=>link.href);
 const previewStates=new WeakMap();
 document.addEventListener('jz-cms-render-preview',event=>{
  const {frame,portrait,content,page,groupId,imageUrl,selectedId,showHidden,onGroup,onPick,onAdd,onService,onReorder}=event.detail||{};
  if(!frame?.isConnected||!content||typeof imageUrl!=='function')return;
  const doc=frame.contentDocument;if(!doc?.body)return;
  let state=previewStates.get(frame);
  if(!state||state.doc!==doc){
   doc.documentElement.lang='ko';doc.body.className='jz-preview-mode';
   for(const href of cmsPreviewStyles){const link=doc.createElement('link');link.rel='stylesheet';link.href=href;doc.head.append(link);}
   const root=doc.importNode(cmsPreviewTemplate,true);doc.body.replaceChildren(root);
   state={doc,root,page:null,media:null,catalog:null,group:null};previewStates.set(frame,state);
   // Links never leave the isolated preview or perform authentication/publishing.
   doc.addEventListener('click',e=>{
    if(e.target.closest('a,[data-jz-login],.jz-cms-video-play'))e.preventDefault();
    const service=e.target.closest('.jz-card[data-jz-division]');if(service){state.onService?.({'0':'trust','2':'cleaning','1':'facility'}[service.dataset.jzDivision]);return;}
    const groupLink=e.target.closest('.jz-category-button,.jz-intro-price-link');
    if(groupLink){const group=cleaningGroups.find(g=>groupLink.getAttribute('href')===groupHash(g));if(group)state.onGroup?.(group.id);return;}
    const add=e.target.closest('[data-cms-catalog-add]');if(add){state.onAdd?.(add.dataset.cmsCatalogAdd);return;}
    const card=e.target.closest('[data-cms-catalog-id]');if(card&&!e.target.closest('button,a'))state.onPick?.(card.dataset.cmsCatalogId);
   });
   doc.addEventListener('keydown',e=>{const card=e.target.closest('[data-cms-catalog-id]');if(card&&e.target===card&&['Enter',' '].includes(e.key)){e.preventDefault();state.onPick?.(card.dataset.cmsCatalogId);}});
   const sortTarget=e=>{const card=e.target.closest('[data-cms-catalog-id]');if(card)return ['item',card.dataset.cmsCatalogId];const link=e.target.closest('.jz-category-button');return link?['group',link.getAttribute('href').split('-category-')[1]]:null;};
   doc.addEventListener('dragstart',e=>{state.drag=sortTarget(e);if(state.drag&&e.dataTransfer)e.dataTransfer.setData('text/plain',state.drag[1]);});
   doc.addEventListener('dragover',e=>{const target=sortTarget(e);if(target&&state.drag?.[0]===target[0])e.preventDefault();});
   doc.addEventListener('drop',e=>{const target=sortTarget(e);if(target&&state.drag?.[0]===target[0]){e.preventDefault();state.onReorder?.(target[0],state.drag[1],target[1]);}state.drag=null;});
   doc.addEventListener('dragend',()=>{state.drag=null;});
   const menu=root.querySelector('#jz-menu-toggle'),nav=root.querySelector('#jz-service-nav');
   menu.addEventListener('click',()=>{const expanded=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(expanded));nav.classList.toggle('jz-menu-open',expanded);});
  }
  state.onGroup=onGroup;state.onPick=onPick;state.onAdd=onAdd;state.onService=onService;state.onReorder=onReorder;
  const root=state.root,find=id=>root.querySelector('#'+id);
  const updates=cmsTextUpdates(content,root,true);if(updates)for(const [node,value] of updates)node.textContent=value;
  const detail=find('jz-detail'),isHome=page==='home',isCatalog=page==='catalog';
  const active=page==='trust'?0:page==='facility'?1:2;
  root.hidden=false;find('jz-home').hidden=!isHome;detail.hidden=isHome;
  root.classList.toggle('jz-on-detail',!isHome);
  find('jz-service-nav').hidden=find('jz-menu-toggle').hidden=isHome;
  detail.classList.toggle('jz-catalog-mode',isCatalog);detail.classList.toggle('jz-immersive-mode',!isHome&&!isCatalog);
  for(const [key,id] of Object.entries({trust:'jz-management-intro',cleaning:'jz-cleaning-intro',facility:'jz-facility-intro',catalog:'jz-catalog'}))find(id).hidden=key!==page;
  for(const link of find('jz-service-nav').querySelectorAll('a')){if(link.getAttribute('href')==='#division-'+active)link.setAttribute('aria-current','true');else link.removeAttribute('aria-current');}
  if(state.page!==page){state.page=page;doc.defaultView.scrollTo(0,0);find('jz-menu-toggle').setAttribute('aria-expanded','false');find('jz-service-nav').classList.remove('jz-menu-open');}
  const cards=content.cards||emptyCards(),groupText=content.groupText||defaultGroupText;orderIntro(root,cards,groupText);if(isHome)applyServiceCards(root,cards,imageUrl);
  if(isCatalog){
   const rows=content.catalog||catalogDefaults;
   const urls=new Map(rows.filter(r=>r.id.startsWith(groupId+'-')&&(showHidden||r.hidden!==true)&&cards.items[r.id]).map(r=>{const asset=cards.items[r.id].asset;return [asset,imageUrl(asset)];}));
   const serial=JSON.stringify([rows,Boolean(showHidden),cards,groupText,[...urls]]);
   if(state.catalog!==serial||state.group!==groupId){
    const groups=orderedGroups(cards).map(g=>({...g,items:rows.filter(r=>r.id.startsWith(g.id+'-')&&(showHidden||r.hidden!==true)).map(catalogItem)}));
    const groupChanged=state.group!==groupId;
    renderCatalog(groups.find(g=>g.id===groupId)||groups[0],root,groups,true,cards,id=>urls.get(id),groupText);state.catalog=serial;state.group=groupId;
    if(groupChanged)doc.defaultView.scrollTo(0,0);
   }
   for(const card of root.querySelectorAll('[data-cms-catalog-id]')){
    const selected=card.dataset.cmsCatalogId===selectedId;card.classList.toggle('jz-cms-catalog-selected',selected);
    if(selected)card.setAttribute('aria-current','true');else card.removeAttribute('aria-current');
   }

  }
  // Only administrator-fetched blob URLs are allowed for draft photographs.
  // The public media endpoint is never used to read an unpublished draft.
  const media=content.media||cmsEmptyMedia(),section=page==='home'?find('jz-home'):page==='trust'?find('jz-management-intro'):page==='cleaning'?find('jz-cleaning-intro'):page==='facility'?find('jz-facility-intro'):null;
  if(section){
   const hero=page==='home'?find('jz-home-photo'):section.querySelector('.jz-landing-photo'),value=media[page]||{hero:null,sections:[]};
   const choice=heroChoice(value,portrait===true),fallback=heroChoice(value,false);
   const path=(choice.id?imageUrl(choice.id):null)||(fallback.id?imageUrl(fallback.id):null),original=hero.dataset.cmsOriginal;
   const src=path||original;if(hero.getAttribute('src')!==src)hero.src=src;
   hero.classList.toggle('jz-cms-hero-custom',Boolean(path));heroPosition(hero,choice.position,Boolean(path));
   if(page!=='home'){
    let story=section.querySelector('.jz-landing-story');if(!story){story=doc.createElement('div');story.className='jz-landing-story';section.append(story);}
    const rows=value.sections.filter(r=>r.type!=='photo'||cmsPhotoId(r.asset));
    const urls=new Map(rows.filter(r=>r.type==='photo').map(r=>[r.asset,imageUrl(r.asset)]));
    const key=JSON.stringify([rows,[...urls]]);
    if(story.dataset.previewContent!==key){story.replaceChildren(...rows.map(r=>renderCmsSection(r,id=>urls.get(id),false)));story.dataset.previewContent=key;}
    story.hidden=!rows.length;
   }
  }
 });
 function loadPublishedCms(){
  if(cmsLoaded||cmsPending)return;
  const generation=cmsGeneration;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4000);
  cmsPending=fetch('/api/session/homepage-content',{credentials:'omit',cache:'no-store',signal:controller.signal})
   .then(res=>res.ok?res.json():null)
   .then(data=>{if(generation===cmsGeneration&&data&&(data.version===0&&data.content===null||Number.isSafeInteger(data.version)&&data.version>0&&applyCmsContent(data.content)))cmsLoaded=true;})
   .catch(()=>{/* keep approved static text */})
   .finally(()=>{clearTimeout(timeout);cmsPending=null;if(generation!==cmsGeneration&&!entered)loadPublishedCms();});
 }
 document.addEventListener('jz-homepage-published',()=>{cmsGeneration++;cmsLoaded=false;if(!entered)loadPublishedCms();});
 let lastPublicHash=null;
 function route(){
  if(entered)return;
  loadPublishedCms();
  const match=/^#division-([0-2])(?:-tab-([0-4]))?$/.exec(location.hash);
  const category=cleaningGroups.find(group=>location.hash===groupHash(group));
  // Version 1 linked #division-2-tab-1 to the first price list; retain that old deep link.
  const selectedGroup=category||(location.hash==='#division-2-tab-1'?cleaningGroups[0]:null);
  const inCatalog=Boolean(selectedGroup);
  const inIntro=!inCatalog&&Boolean(match&&Number(match[1])===2);
  const inManagement=!inCatalog&&Boolean(match&&Number(match[1])===0);
  const inFacility=!inCatalog&&Boolean(match&&Number(match[1])===1);
  const publicDetail=Boolean(match||inCatalog);
  const changed=lastPublicHash!==location.hash;lastPublicHash=location.hash;
  home.hidden=publicDetail;detail.hidden=!publicDetail;
  preview.classList.toggle('jz-on-detail',publicDetail);
  detail.classList.toggle('jz-catalog-mode',inCatalog);
  detail.classList.toggle('jz-immersive-mode',inIntro||inManagement||inFacility);
  catalog.hidden=!inCatalog;cleaningIntro.hidden=!inIntro;managementIntro.hidden=!inManagement;facilityIntro.hidden=!inFacility;
  serviceNav.hidden=menuToggle.hidden=!publicDetail;
  if(changed){stopCmsVideos();closeMenu();window.scrollTo(0,0);}
  const activeDivision=inCatalog||inIntro?2:match?Number(match[1]):-1;
  for(const link of serviceNav.querySelectorAll('a')){
   if(link.getAttribute('href')==='#division-'+activeDivision)link.setAttribute('aria-current','true');else link.removeAttribute('aria-current');
  }
  if(inCatalog)renderCatalog(selectedGroup);
 }
 function authorizedView(){return !by('building-list').hidden||!by('operations').hidden||!by('dashboard').hidden;}
 function sync(){
  if(entered)return;
  if(authorizedView()&&dialog.open){
   entered=true;stopCmsVideos();setSessionState('ready');
  if(dialog.open)dialog.close();
   portalMain.prepend(login);portalMain.prepend(loading);
   preview.hidden=true;document.body.classList.remove('jz-preview-mode');
   document.title='제주집사 | 건물주 전용 관리 서비스';
   // Keep the very same authenticated app instance; do not copy or persist tokens.
   // The app converts the reserved dialog entry to the authenticated portal URL.
   if(!isManagementEntry())history.replaceState(history.state,'',managementUrl);
   window.dispatchEvent(new Event('resize'));return;
  }
  if(authorizedView())setSessionState('ready');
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
 function open(record=true){
  if(entered)return;
  if(sessionState==='unavailable'){location.assign(managementUrl);return;}
  if(!dialog.open){if(record!==false&&!isManagementEntry()&&!history.state?.jzLogin)history.pushState({jzLogin:true},'',location.href);dialog.showModal();}
  if(sessionState==='ready'){enterManagement();return;}
  // During restoration the existing loading panel is inside the dialog, not the page header.
  sync();
 }
 function initializeAuth(){
  if(!entered)host.append(loading,login);
  const script=document.createElement('script');script.src=dialog.dataset.authScript;
  script.addEventListener('error',()=>{setSessionState('unavailable');status.hidden=false;status.textContent='로그인 화면을 불러오지 못했습니다. 다시 시도해 주세요.';if(entered){by('auth-loading-message').textContent='로그인 화면을 불러오지 못했습니다. 새로고침해 주세요.';}});
  document.head.append(script);
 }
 function busy(){return Boolean(by('login-form').querySelector('button[type=submit]').disabled||by('auth-submit').disabled);}
 function dismiss(event){
  if(busy()){event?.preventDefault();return;}
  by('password').value='';by('auth-new-password').value='';by('auth-confirm-password').value='';by('auth-otp').value='';
  if(!by('auth-challenge').hidden)by('auth-cancel').click();
  if(dialog.open)dialog.close();
  if(history.state?.jzLogin)history.back();
 }
 close.addEventListener('click',dismiss);
 dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss(event);});
 for(const button of buttons)button.addEventListener('click',open);
 // A change in the existing non-secret marker is a reason to recheck, never proof of login.
 window.addEventListener('storage',event=>{
  if(!entered&&(event.key==='jz-session-present'||event.key===null))location.reload();
 });
 window.addEventListener('pageshow',event=>{if(event.persisted&&!entered)location.reload();});
 document.addEventListener('jz-session-ended',()=>setSessionState('signed-out'));
 function showManagementShell(){
  entered=true;stopCmsVideos();preview.hidden=true;document.body.classList.remove('jz-preview-mode');dialog.close();
  portalMain.prepend(login);portalMain.prepend(loading);document.title='제주집사 | 건물주 전용 관리 서비스';
 }
 window.addEventListener('popstate',event=>{
  if(!isManagementEntry()){
   if(entered){
    entered=false;entering=false;preview.hidden=false;document.body.classList.add('jz-preview-mode');
    document.title=publicTitle;host.append(loading,login);
    document.dispatchEvent(new Event('jz-leave-management'));
   }
   if(event.state?.jzLogin){if(!dialog.open)dialog.showModal();}
   else if(dialog.open){dialog.close();if(!busy()){by('password').value='';by('auth-otp').value='';by('auth-new-password').value='';by('auth-confirm-password').value='';if(!by('auth-challenge').hidden)by('auth-cancel').click();}}
   route();
  }else if(!entered){showManagementShell();}
 });
 window.addEventListener('hashchange',route);if(isManagementEntry())showManagementShell();else route();initializeAuth();preview.dataset.jzReady="1";
})();

