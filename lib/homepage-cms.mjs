// Pure CMS domain model. No storage or public routes are enabled here.
const pages = ['home','trust','cleaning','facility'];
const copy = value => structuredClone(value);
const fail = message => { throw new Error(message); };
const cmsCatalogGroups=[['common-regular',9],['common-special',11],['exterior',12],['room',14]];
const cmsCatalogIds=cmsCatalogGroups.flatMap(([group,n])=>Array.from({length:n},(_,i)=>group+'-'+String(i+1).padStart(2,'0')));
// Legacy publications have exactly the original 46 rows. Extended catalogs explicitly
// carry a boolean hidden field on every row. Explicit editable mode permits deletion
// while stable IDs and group-prefixed random additions remain validated.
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
function cmsCatalog(input,editable=false){
  if(!Array.isArray(input)||(!editable&&input.length<cmsCatalogIds.length)||input.length>200)return null;
  const extended=editable||input.some(row=>row&&Object.hasOwn(row,'hidden'));
  if(!extended&&input.length!==cmsCatalogIds.length)return null;
  const rows=[],seen=new Set();
  for(const [i,row] of input.entries()){
    if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==(extended?7:6)+(Object.hasOwn(row,'perPyeong')?1:0)+(Object.hasOwn(row,'priceOptions')?1:0)||typeof row.id!=='string'||seen.has(row.id))return null;
    if(extended){
      if(typeof row.hidden!=='boolean'||(!cmsCatalogIds.includes(row.id)&&!cmsCatalogGroups.some(([group])=>new RegExp('^'+group+'-new-[a-f0-9]{32}$').test(row.id))))return null;
    }else if(row.id!==cmsCatalogIds[i])return null;
    seen.add(row.id);
    const clean={id:row.id};
    for(const [field,max] of [['name',120],['summary',500],['note',500]]){
      if(typeof row[field]!=='string'||row[field].length>max||(field==='name'&&!row[field].trim()))return null;
      clean[field]=row[field];
    }
    for(const field of ['oneTime','regular']){
      const price=row[field];
      if(price!==null&&(!Number.isSafeInteger(price)||price<0||price>1000000000))return null;
      clean[field]=price;
    }
    if(Object.hasOwn(row,'perPyeong')){if(typeof row.perPyeong!=='boolean')return null;clean.perPyeong=row.perPyeong;}
    if(Object.hasOwn(row,'priceOptions')){const options=cmsPriceOptions(row.priceOptions);if(!options)return null;clean.priceOptions=options;}
    if(extended)clean.hidden=row.hidden;
    rows.push(clean);
  }
  if(!editable&&!cmsCatalogIds.every(id=>seen.has(id)))return null;
  return rows;
}
function publicCatalog(rows){
  return rows.filter(row=>row.hidden!==true).map(({hidden,...row})=>{
    if(!row.priceOptions)return row;
    const options=structuredClone(row.priceOptions);
    for(const key of ['oneTime','regular','contract'])if(!options[key].enabled){
      options[key].condition='';
      if(key==='contract')options[key].amount=null;else row[key]=null;
    }
    return {...row,priceOptions:options};
  });
}
function cmsMedia(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==4)return null;
 const result={},seen=new Set();
 const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
 for(const page of ['home','trust','cleaning','facility']){
  const value=input[page];
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['hero','sections','heroPortrait','heroPosition','portraitPosition'].includes(k))||!(value.hero===null||validId(value.hero))||!Array.isArray(value.sections)||value.sections.length>(page==='home'?0:6))return null;
  if(Object.hasOwn(value,'heroPortrait')&&value.heroPortrait!==null&&!validId(value.heroPortrait))return null;
  const positionValid=p=>p===null||p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===2&&['x','y'].every(k=>Number.isInteger(p[k])&&p[k]>=0&&p[k]<=100);
  if(['heroPosition','portraitPosition'].some(k=>Object.hasOwn(value,k)&&!positionValid(value[k])))return null;
  const sections=[];
  for(const row of value.sections){
   if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==5||!validId(row.id)||seen.has(row.id)||!['photo','video','text'].includes(row.type)||typeof row.title!=='string'||row.title.length>120||typeof row.caption!=='string'||row.caption.length>1000)return null;
   if(row.type==='photo'?!validId(row.asset):row.type==='video'?!/^[A-Za-z0-9_-]{11}$/.test(row.asset)||typeof row.asset!=='string':row.asset!==''||!(row.title.trim()||row.caption.trim()))return null;
   seen.add(row.id);sections.push({id:row.id,type:row.type,title:row.title,caption:row.caption,asset:row.asset});
  }
  result[page]={hero:value.hero,sections,...Object.fromEntries(['heroPortrait','heroPosition','portraitPosition'].filter(k=>Object.hasOwn(value,k)).map(k=>[k,value[k]]))};
 }
 return result;
}
function cmsCards(input,catalog){
 const groups=cmsCatalogGroups.map(([id])=>id);
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3||!Array.isArray(input.order)||input.order.length!==4||new Set(input.order).size!==4||!input.order.every(id=>groups.includes(id)))return null;
 const result={order:[...input.order],services:{},items:{}};
 for(const [key,allowed] of [['services',['trust','cleaning','facility']],['items',(catalog||[]).map(r=>r.id)]]){
  const values=input[key];if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).length>allowed.length)return null;
  for(const [id,value] of Object.entries(values)){
   if(!allowed.includes(id)||!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==4||typeof value.asset!=='string'||!/^[a-f0-9]{32}$/.test(value.asset)||!Number.isInteger(value.x)||value.x<0||value.x>100||!Number.isInteger(value.y)||value.y<0||value.y>100||typeof value.flip!=='boolean')return null;
   result[key][id]={asset:value.asset,x:value.x,y:value.y,flip:value.flip};
  }
 }
 return result;
}
function filterCmsCards(content){
 if(content.cards&&content.catalog){const visible=new Set(content.catalog.map(r=>r.id));content.cards.items=Object.fromEntries(Object.entries(content.cards.items).filter(([id])=>visible.has(id)));}
}
function cmsGroupText(input){
 const ids=cmsCatalogGroups.map(([id])=>id);
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==ids.length)return null;
 const result={};
 for(const id of ids){
  const value=input[id];
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==2||typeof value.name!=='string'||!value.name.trim()||value.name.length>60||typeof value.description!=='string'||value.description.length>500)return null;
  result[id]={name:value.name,description:value.description};
 }
 return result;
}
export function validateContent(content) {
  if (!content || typeof content !== 'object' || Array.isArray(content)) fail('INVALID_CONTENT');
  if (Object.keys(content).some(key => !pages.includes(key)&&key!=='catalog'&&key!=='media'&&key!=='cards'&&key!=='groupText'&&key!=='catalogMode')) fail('UNKNOWN_PAGE');
  for (const key of pages) {
    const page = content[key];
    if (!page || typeof page !== 'object' || Array.isArray(page)) fail('MISSING_PAGE');
    if (Object.keys(page).some(key => !['title','headline','description'].includes(key))) fail('UNKNOWN_FIELD');
    for (const [field,max] of [['title',120],['headline',240],['description',2000]]) {
      if (typeof page[field] !== 'string' || page[field].length > max || (field !== 'description' && !page[field].trim())) fail('INVALID_TEXT');
    }
  }
  if(Object.hasOwn(content,'catalogMode')&&(content.catalogMode!=='editable'||!Object.hasOwn(content,'catalog')))fail('INVALID_CATALOG');
  if(Object.hasOwn(content,'catalog')&&!cmsCatalog(content.catalog,content.catalogMode==='editable'))fail('INVALID_CATALOG');
  if(Object.hasOwn(content,'media')&&!cmsMedia(content.media))fail('INVALID_MEDIA');
  if(Object.hasOwn(content,'cards')&&!cmsCards(content.cards,content.catalog))fail('INVALID_CARDS');
  if(Object.hasOwn(content,'groupText')&&!cmsGroupText(content.groupText))fail('INVALID_GROUP_TEXT');
  if(new TextEncoder().encode(JSON.stringify(content)).length>300000)fail('INVALID_CONTENT');
  return copy(content);
}
export function createPublication({content, previousVersion=0, expectedVersion, actor, timestamp, restoredFrom=null}) {
  if (!Number.isSafeInteger(previousVersion) || previousVersion < 0 || previousVersion >= Number.MAX_SAFE_INTEGER || expectedVersion !== previousVersion) fail('VERSION_CONFLICT');
  if (typeof actor !== 'string' || !actor.trim() || typeof timestamp !== 'string' || !Number.isFinite(Date.parse(timestamp))) fail('INVALID_AUDIT');
  if (restoredFrom !== null && (!Number.isSafeInteger(restoredFrom) || restoredFrom < 1 || restoredFrom > previousVersion)) fail('INVALID_RESTORE');
  return {version:previousVersion+1,content:validateContent(content),actor,timestamp,restoredFrom};
}
// The persistence adapter must enforce site_admin and atomic compare-and-swap.
// Render text with textContent, never innerHTML. Audit metadata stays private.
export function publicContent(publication) {
  const content=validateContent(publication.content);
  if(content.catalog)content.catalog=publicCatalog(content.catalog);
  delete content.catalogMode;
  filterCmsCards(content);
  return {version:publication.version,content};
}

