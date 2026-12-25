// Pure CMS domain model. No storage or public routes are enabled here.
const pages = ['home','trust','cleaning','facility'];
const copy = value => structuredClone(value);
const fail = message => { throw new Error(message); };
const cmsCatalogGroups=[['common-regular',9],['common-special',11],['exterior',12],['room',14]];
const cmsCatalogIds=cmsCatalogGroups.flatMap(([group,n])=>Array.from({length:n},(_,i)=>group+'-'+String(i+1).padStart(2,'0')));
function cmsCatalog(input){
  if(!Array.isArray(input)||input.length!==cmsCatalogIds.length)return null;
  const rows=[];
  for(const [i,row] of input.entries()){
    if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==6||row.id!==cmsCatalogIds[i])return null;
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
    rows.push(clean);
  }
  return rows;
}
export function validateContent(content) {
  if (!content || typeof content !== 'object' || Array.isArray(content)) fail('INVALID_CONTENT');
  if (Object.keys(content).some(key => !pages.includes(key)&&key!=='catalog')) fail('UNKNOWN_PAGE');
  for (const key of pages) {
    const page = content[key];
    if (!page || typeof page !== 'object' || Array.isArray(page)) fail('MISSING_PAGE');
    if (Object.keys(page).some(key => !['title','headline','description'].includes(key))) fail('UNKNOWN_FIELD');
    for (const [field,max] of [['title',120],['headline',240],['description',2000]]) {
      if (typeof page[field] !== 'string' || page[field].length > max || (field !== 'description' && !page[field].trim())) fail('INVALID_TEXT');
    }
  }
  if(Object.hasOwn(content,'catalog')&&!cmsCatalog(content.catalog))fail('INVALID_CATALOG');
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
  return {version:publication.version,content:validateContent(publication.content)};
}

