const {createHash,createHmac,randomBytes} = require('node:crypto');

const roles = {site_admin:'사이트 관리자', company_admin:'메인관리자', sub_admin:'부관리자', owner:'건물주'};
const idPattern = /^[A-Za-z0-9_-]{1,120}$/;
const idIsValid = value => typeof value === 'string' && idPattern.test(value);
const key = (pk, sk) => ({pk, sk});
const profileKey = sub => key('ACCOUNT', sub);
const buildingKey = id => key('BUILDING', id);
const recordKey = (id, kind) => key('BUILDING#' + id, 'RECORD#' + kind);
const reply = (statusCode, body) => ({
  statusCode,
  headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'},
  body:JSON.stringify(body)
});
const error = (status, code) => reply(status, {error:code});

const photoId=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const photoList=v=>Array.isArray(v)&&v.length<=20&&v.every(photoId)&&new Set(v).size===v.length;
const photoKey=(building,post,id,variant)=>['buildings',building,'reports',post,id,variant+'.webp'].join('/');
const stageKey=(actor,building,post,id,variant)=>'staging/'+actor+'/'+photoKey(building,post,id,variant);
const photoLimits={full:{bytes:768000,edge:2048},thumb:{bytes:61440,edge:480}};
const awsEncode=v=>encodeURIComponent(v).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
function mediaSign(bucket,region,credentials,at){
 const stamp=new Date(at).toISOString().replace(/[:-]|\.\d{3}/g,''),day=stamp.slice(0,8),scope=day+'/'+region+'/s3/aws4_request';
 const hmac=(k,v)=>createHmac('sha256',k).update(v).digest();
 const signing=hmac(hmac(hmac(hmac('AWS4'+credentials.secret,day),region),'s3'),'aws4_request');
 const sign=v=>createHmac('sha256',signing).update(v).digest('hex');
 const host=bucket+'.s3.'+region+'.amazonaws.com',url='https://'+host;
 return {
  post(key,limit){
   const fields={key,'Content-Type':'image/webp','x-amz-algorithm':'AWS4-HMAC-SHA256','x-amz-credential':credentials.access+'/'+scope,'x-amz-date':stamp};
   if(credentials.token)fields['x-amz-security-token']=credentials.token;
   const policy=Buffer.from(JSON.stringify({expiration:new Date(Date.parse(at)+300000).toISOString(),conditions:[{bucket},...Object.entries(fields).map(([k,v])=>({[k]:v})),['content-length-range',1,limit]]})).toString('base64');
   return {url,fields:{...fields,policy,'x-amz-signature':sign(policy)}};
  },
  get(key){
   const uri='/'+key.split('/').map(awsEncode).join('/');
   const params={'X-Amz-Algorithm':'AWS4-HMAC-SHA256','X-Amz-Credential':credentials.access+'/'+scope,'X-Amz-Date':stamp,'X-Amz-Expires':'300','X-Amz-SignedHeaders':'host'};
   if(credentials.token)params['X-Amz-Security-Token']=credentials.token;
   const query=Object.keys(params).sort().map(k=>awsEncode(k)+'='+awsEncode(params[k])).join('&');
   const canonical=['GET',uri,query,'host:'+host+'\n','host','UNSIGNED-PAYLOAD'].join('\n');
   const signature=sign(['AWS4-HMAC-SHA256',stamp,scope,createHash('sha256').update(canonical).digest('hex')].join('\n'));
   return url+uri+'?'+query+'&X-Amz-Signature='+signature;
  }
 };
}
function webpSize(buf){
 if(buf.length<30||buf.toString('ascii',0,4)!=='RIFF'||buf.toString('ascii',8,12)!=='WEBP')return null;
 const tag=buf.toString('ascii',12,16);
 if(tag==='VP8X')return [1+buf.readUIntLE(24,3),1+buf.readUIntLE(27,3)];
 if(tag==='VP8L'&&buf[20]===47){const n=buf.readUInt32LE(21);return [1+(n&16383),1+((n>>>14)&16383)];}
 if(tag==='VP8 '&&buf[23]===157&&buf[24]===1&&buf[25]===42)return [buf.readUInt16LE(26)&16383,buf.readUInt16LE(28)&16383];
 return null;
}
const cmsAssetKey=id=>'homepage-media/'+id+'.webp';
const cmsImageLimit=768000;
function cmsWebp(buf){
 if(!Buffer.isBuffer(buf)||buf.length<30||buf.length>cmsImageLimit||buf.toString('ascii',0,4)!=='RIFF'||buf.toString('ascii',8,12)!=='WEBP'||buf.readUInt32LE(4)+8!==buf.length)return false;
 let offset=12,image=false,extended=false,alpha=false,outer=null;
 while(offset+8<=buf.length){
  const tag=buf.toString('ascii',offset,offset+4),size=buf.readUInt32LE(offset+4),start=offset+8,end=start+size;
  if(!size||end>buf.length||end+(size%2)>buf.length)return false;
  if(size%2&&buf[end]!==0)return false;
  if(tag==='VP8X'){
   if(offset!==12||size!==10||(buf[start]&~16)||buf.readUIntLE(start+1,3)!==0)return false;
   extended=true;outer=[1+buf.readUIntLE(start+4,3),1+buf.readUIntLE(start+7,3)];
  }else if(tag==='ALPH'){
   if(!extended||image||alpha||!(buf[20]&16))return false;
   alpha=true;
  }else if(tag==='VP8 '||tag==='VP8L'){
   if(image)return false;
   let dimensions;
   if(tag==='VP8 '){
    if(size<10||buf[start]&1||buf[start+3]!==157||buf[start+4]!==1||buf[start+5]!==42)return false;
    dimensions=[buf.readUInt16LE(start+6)&16383,buf.readUInt16LE(start+8)&16383];
   }else{
    if(size<5||buf[start]!==47||alpha)return false;
    const n=buf.readUInt32LE(start+1);if(n>>>29)return false;dimensions=[1+(n&16383),1+((n>>>14)&16383)];
   }
   if(!dimensions.every(n=>n>0&&n<=2048)||outer&&dimensions.some((n,i)=>n!==outer[i]))return false;
   image=true;
  }else return false;
  offset=end+(size%2);
 }
 return image&&offset===buf.length;
}
// Report photos may have Chromium-generated ICCP or other metadata. Copy only
// recognized image chunks into a new buffer; never expose the report object itself.
function cmsSanitizeReportWebp(buf){
 if(!Buffer.isBuffer(buf)||buf.length<30||buf.length>cmsImageLimit||buf.toString('ascii',0,4)!=='RIFF'||buf.toString('ascii',8,12)!=='WEBP'||buf.readUInt32LE(4)+8!==buf.length)return null;
 const chunks=[];let offset=12;
 while(offset+8<=buf.length){
  const tag=buf.toString('ascii',offset,offset+4),size=buf.readUInt32LE(offset+4),end=offset+8+size+(size%2);
  if(!size||end>buf.length)return null;
  if(!['ICCP','EXIF','XMP '].includes(tag)){
   const chunk=Buffer.from(buf.subarray(offset,end));
   if(tag==='VP8X'&&size===10)chunk[8]&=~(0x20|0x08|0x04);
   chunks.push(chunk);
  }
  offset=end;
 }
 if(offset!==buf.length)return null;
 const out=Buffer.concat([buf.subarray(0,12),...chunks]);out.writeUInt32LE(out.length-8,4);
 return cmsWebp(out)?out:null;
}
function createMedia(bucket,region,credentials,client,commands){
 if(!bucket)return null;
 return {
  async cmsUpload(id,bytes){
   if(!photoId(id)||!cmsWebp(bytes))throw Error('INVALID_CMS_IMAGE');
   await client.send(new commands.PutObjectCommand({Bucket:bucket,Key:cmsAssetKey(id),Body:bytes,ContentType:'image/webp',CacheControl:'private, no-store',IfNoneMatch:'*'}));
  },
  async cmsRead(id){
   if(!photoId(id))return null;
   const obj=await client.send(new commands.GetObjectCommand({Bucket:bucket,Key:cmsAssetKey(id)}));
   if(obj.ContentType!=='image/webp'||!Number.isSafeInteger(obj.ContentLength)||obj.ContentLength>cmsImageLimit||obj.ContentLength<30)return null;
   const bytes=Buffer.from(await obj.Body.transformToByteArray());
   return bytes.length===obj.ContentLength&&cmsWebp(bytes)?bytes:null;
  },
  async cmsReportImage(building,post,id){
   if(!idIsValid(building)||!idIsValid(post)||!photoId(id))return null;
   // HEAD is unnecessary; bound the actual GET response before consuming it.
   const obj=await client.send(new commands.GetObjectCommand({Bucket:bucket,Key:photoKey(building,post,id,'full')}));
   if(obj.ContentType!=='image/webp'||!Number.isSafeInteger(obj.ContentLength)||obj.ContentLength>cmsImageLimit||obj.ContentLength<30)return null;
   const bytes=Buffer.from(await obj.Body.transformToByteArray());
   return bytes.length===obj.ContentLength?cmsSanitizeReportWebp(bytes):null;
  },
  async constructionUpload(site,log,id,bytes){
   if(!photoId(site)||!photoId(log)||!photoId(id)||!cmsWebp(bytes))throw Error('INVALID_CONSTRUCTION_IMAGE');
   await client.send(new commands.PutObjectCommand({Bucket:bucket,Key:'construction/'+site+'/'+log+'/'+id+'.webp',Body:bytes,ContentType:'image/webp',CacheControl:'private, no-store',IfNoneMatch:'*'}));
  },
  constructionLinks(site,log,photos,at){
   const signer=mediaSign(bucket,region,credentials(),at);
   return photos.map(p=>({...p,url:signer.get('construction/'+site+'/'+log+'/'+p.id+'.webp')}));
  },
  async constructionImage(site,log,id){
   if(!photoId(site)||!photoId(log)||!photoId(id))return null;
   const obj=await client.send(new commands.GetObjectCommand({Bucket:bucket,Key:'construction/'+site+'/'+log+'/'+id+'.webp'}));
   if(obj.ContentType!=='image/webp'||!Number.isSafeInteger(obj.ContentLength)||obj.ContentLength>cmsImageLimit||obj.ContentLength<30)return null;
   const bytes=Buffer.from(await obj.Body.transformToByteArray());return bytes.length===obj.ContentLength&&cmsWebp(bytes)?bytes:null;
  },
  prepare(actor,building,post,ids,at){
   const signer=mediaSign(bucket,region,credentials(),at);
   return ids.map(id=>({id,...Object.fromEntries(Object.entries(photoLimits).map(([v,l])=>[v,signer.post(stageKey(actor,building,post,id,v),l.bytes)]))}));
  },
  links(building,post,ids,at){
   const signer=mediaSign(bucket,region,credentials(),at);
   return ids.map(id=>({id,thumb:signer.get(photoKey(building,post,id,'thumb')),full:signer.get(photoKey(building,post,id,'full'))}));
  },
  async finalize(actor,building,post,ids){
   const jobs=ids.flatMap(id=>Object.entries(photoLimits).map(([v,l])=>({id,v,l})));
   for(let i=0;i<jobs.length;i+=6)await Promise.all(jobs.slice(i,i+6).map(async ({id,v,l})=>{
    const source=stageKey(actor,building,post,id,v),dest=photoKey(building,post,id,v);
    const obj=await client.send(new commands.GetObjectCommand({Bucket:bucket,Key:source,Range:'bytes=0-29'}));
    const buf=Buffer.from(await obj.Body.transformToByteArray()),size=webpSize(buf),total=Number(obj.ContentRange?.split('/').at(-1));
    if(!size||!size.every(n=>n>0&&n<=l.edge)||!Number.isSafeInteger(total)||total<30||total>l.bytes||obj.ContentType!=='image/webp'||!obj.ETag||buf.readUInt32LE(4)+8!==total)throw Error('Invalid photo');
    await client.send(new commands.CopyObjectCommand({Bucket:bucket,Key:dest,CopySource:bucket+'/'+source.split('/').map(awsEncode).join('/'),CopySourceIfMatch:obj.ETag,MetadataDirective:'REPLACE',ContentType:'image/webp',CacheControl:'private, max-age=300'}));
   }));
  }
 };
}

const reportFields=['day','kind','status','title','body','room','video','location'];
const reportCanWrite=p=>['company_admin','sub_admin'].includes(p.role);
function reportOwn(post,profile,claims){
 if(!reportCanWrite(profile))return false;
 // Legacy rows predate authenticated author IDs. Only the existing stored
 // exact username of an authorized company administrator may claim one.
 return post.author_id?post.author_id===claims.sub:profile.role==='company_admin'&&!!post.writer&&post.writer===(claims.username||claims.sub);
}
function reportView(payload,profile,claims){
 const posts=Array.isArray(payload?.posts)?payload.posts:[];
 return {payload:{posts:posts.map(({author_id,...p})=>p)},editableIds:posts.filter(p=>reportOwn(p,profile,claims)).map(p=>p.id)};
}
function reportValid(p){
 if(!p||!idIsValid(p.id)||typeof p.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(p.day)||!Number.isFinite(Date.parse(p.day))||new Date(p.day).toISOString().slice(0,10)!==p.day)return false;
 if(!['청소','시설·수리','시설 점검','시설 기타'].includes(p.kind)||!['예정','완료','취소'].includes(p.status))return false;
 for(const [k,max,required] of [['title',160,true],['body',10000,true],['room',40,false],['video',500,false],['location',80,false]]){
  if(k==='location'&&p[k]===undefined)continue;
  if(typeof p[k]!=='string'||p[k].length>max||(required&&!p[k].trim()))return false;
 }
 return (p.photos===undefined||photoList(p.photos))&&(!p.video||/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(p.video));
}
function reportUpdate(previous,incoming,profile,claims,at){
 if(!reportCanWrite(profile)||!Array.isArray(incoming?.posts)||Object.keys(incoming).length!==1)return null;
 const old=previous?.posts||[],byId=new Map(old.map(p=>[p.id,p])),seen=new Set(),posts=[];
 for(const p of incoming.posts){
  if(!reportValid(p)||seen.has(p.id))return null;seen.add(p.id);
  const prior=byId.get(p.id);
  const content=Object.fromEntries(reportFields.filter(k=>p[k]!==undefined).map(k=>[k,p[k]]));
  if(prior){
   if(p.writer!==prior.writer||p.created!==prior.created)return null;
   const photos=p.photos===undefined?(prior.photos||[]):p.photos;
   const changed=reportFields.some(k=>(p[k]??'')!==(prior[k]??''))||JSON.stringify(photos)!==JSON.stringify(prior.photos||[]);
   if(!changed){posts.push(prior);continue;}
   if(!reportOwn(prior,profile,claims))return null;
   posts.push({...prior,...content,...(p.photos!==undefined||prior.photos!==undefined?{photos}:{}),location:content.location??'',author_id:claims.sub,edited_at:at});
  }else{
   posts.push({id:p.id,...content,...(p.photos?.length?{photos:p.photos}:{}),writer:claims.username||claims.sub,author_id:claims.sub,created:at});
  }
 }
 if(old.some(p=>!seen.has(p.id)))return null;
 return {posts};
}


const scheduleMonth=m=>typeof m==='string'&&/^(20\d\d|2100)-(0[1-9]|1[0-2])$/.test(m);
const scheduleDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&scheduleMonth(d.slice(0,7))&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const scheduleClock=t=>typeof t==='string'&&(t===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(t));
function scheduleEvent(p){
 if(!p||!scheduleDay(p.day)||typeof p.title!=='string'||!p.title.trim()||p.title.length>100||!['기타 업무','청소','계약','시설·수리','방문·미팅','보고서','시설 점검','시설 기타'].includes(p.kind)||!['예정','완료','취소'].includes(p.status)||!scheduleClock(p.time)||!scheduleClock(p.end??'')||(p.end&&(!p.time||p.end<=p.time))||typeof p.memo!=='string'||p.memo.length>1000)return null;
 if(typeof (p.category??'')!=='string'||(p.category??'').length>40||typeof (p.room??'')!=='string'||(p.room??'').length>40)return null;
 return {day:p.day,title:p.title.trim(),kind:p.kind,status:p.status,time:p.time,end:p.end||'',memo:p.memo,category:p.category||'',room:p.room||''};
}
function scheduleDates(start,p){
 if(!scheduleDay(start)||!p||!['single','range','repeat'].includes(p.mode))return null;
 if(p.mode==='single')return [start];
 const first=new Date(start+'T00:00:00Z');let until,selected;
 if(p.mode==='range'){
  if(!scheduleDay(p.end))return null;
  until=new Date(p.end+'T00:00:00Z');until.setUTCDate(until.getUTCDate()+1);
 }else{
  if(!Number.isInteger(p.months)||p.months<1||p.months>12||!Array.isArray(p.weekdays)||!p.weekdays.length||p.weekdays.some(v=>!Number.isInteger(v)||v<0||v>6))return null;
  selected=new Set(p.weekdays);until=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+p.months,1));
  until.setUTCDate(Math.min(first.getUTCDate(),new Date(Date.UTC(until.getUTCFullYear(),until.getUTCMonth()+1,0)).getUTCDate()));
 }
 const n=(until-first)/86400000;if(n<1||n>366)return null;
 return Array.from({length:n},(_,i)=>new Date(first.getTime()+i*86400000)).filter(d=>!selected||selected.has(d.getUTCDay())).map(d=>d.toISOString().slice(0,10));
}
async function scheduleBuckets(store,id,months){
 const stored=await Promise.all(months.map(m=>store.get(recordKey(id,'schedule-month-'+m))));
 const missing=stored.some(x=>!x),legacy=missing?await store.get(recordKey(id,'work-calendar')):null;
 return {legacy,missing,buckets:months.map((month,i)=>stored[i]?{month,revision:stored[i].revision,events:stored[i].payload.events.map(p=>({...p}))}:{month,revision:0,events:(legacy?.payload?.events||[]).filter(p=>typeof p.day==='string'&&p.day.slice(0,7)===month).map(p=>({...p,end:p.end||'',category:p.category||'',room:p.room||'',version:0}))})};
}
async function scheduleWindow(store,id,event,claims,now){
 if(event.routeKey.startsWith('GET')){
  const months=[...new Set(String(event.queryStringParameters?.months||'').split(','))];
  if(months.length>3||months.some(m=>!scheduleMonth(m)))return error(400,'INVALID_SCHEDULE_RANGE');
  const {buckets}=await scheduleBuckets(store,id,months);
  const revisions=new Map(String(event.queryStringParameters?.known||'').split(',').map(x=>{const [m,v]=x.split(':');return [m,Number(v)];}));
  return reply(200,{buckets:buckets.map(b=>b.revision>0&&revisions.get(b.month)===b.revision?{month:b.month,revision:b.revision,unchanged:true}:{...b,events:b.events.filter(p=>!p.deleted)})});
 }
 const body=decodeBody(event),p=body?.payload;
 if(body?.schemaVersion!==1||body.baseRevision!==0||!idIsValid(body.requestId)||!p||!['create','edit','delete'].includes(p.op)||Buffer.byteLength(JSON.stringify(p))>16000)return error(400,'INVALID_SYNC_REQUEST');
 const marker=recordKey(id,'schedule-mode'),receipt=key(marker.pk,'REQUEST#schedule-window#'+body.requestId);
 const digest=createHash('sha256').update(JSON.stringify(p)).digest('hex'),prior=await store.get(receipt);
 const retry=r=>r?.actor===claims.sub&&r.digest===digest?reply(200,r.ack):error(409,'REVISION_CONFLICT');
 if(prior)return retry(prior);
 let dates=[],value=null,months;
 if(p.op==='create'){
  value=scheduleEvent(p.event);dates=value?scheduleDates(value.day,p.pattern):null;
  if(!dates?.length||dates.some(d=>!scheduleDay(d)))return error(400,'INVALID_SCHEDULE_RANGE');
  months=[...new Set(dates.map(d=>d.slice(0,7)))];
 }else{
  if(!scheduleDay(p.fromDay)||!idIsValid(p.id)||!Number.isSafeInteger(p.expected)||p.expected<0)return error(400,'INVALID_SCHEDULE');
  value=p.op==='edit'?scheduleEvent(p.event):null;
  if(p.op==='edit'&&!value)return error(400,'INVALID_SCHEDULE');
  months=[...new Set([p.fromDay.slice(0,7),...(value?[value.day.slice(0,7)]:[])])];
 }
 const [{buckets,legacy,missing},mode]=await Promise.all([scheduleBuckets(store,id,months),store.get(marker)]);
 const byMonth=new Map(buckets.map(b=>[b.month,b])),at=now();
 if(p.op==='create'){
  for(const day of dates){
   const b=byMonth.get(day.slice(0,7)),eid=body.requestId+'-'+day;
   if(!idIsValid(eid)||b.events.some(x=>x.id===eid))return error(409,'REVISION_CONFLICT');
   b.events.push({...value,day,id:eid,series:body.requestId,version:1,updated_at:at});
  }
 }else{
  const from=byMonth.get(p.fromDay.slice(0,7)),i=from.events.findIndex(x=>x.id===p.id&&x.day===p.fromDay&&!x.deleted);
  if(i<0||from.events[i].version!==p.expected)return error(409,'REVISION_CONFLICT');
  const old=from.events[i],version=old.version+1;
  if(p.op==='delete')from.events[i]={...old,deleted:true,version,updated_at:at};
  else{
   const dest=byMonth.get(value.day.slice(0,7)),next={...old,...value,version,updated_at:at};
   if(dest===from)from.events[i]=next;
   else{if(dest.events.some(x=>x.id===old.id&&!x.deleted))return error(409,'REVISION_CONFLICT');from.events.splice(i,1);dest.events.push(next);}
  }
 }
 const entries=buckets.map(b=>({item:{...recordKey(id,'schedule-month-'+b.month),revision:b.revision+1,schemaVersion:1,updated_at:at,payload:{events:b.events}},previous:b.revision}));
 if(entries.some(x=>Buffer.byteLength(JSON.stringify(x.item.payload))>120000))return error(413,'PAYLOAD_TOO_LARGE');
 const ack={months:buckets.map(b=>b.month),count:p.op==='create'?dates.length:1};
 const receiptItem={...receipt,actor:claims.sub,digest,ack,expires_at:Math.floor(Date.parse(at)/1000)+86400};
 const checks=missing?[{key:recordKey(id,'work-calendar'),revision:legacy?.revision||0}]:[];
 if(!mode)entries.push({item:{...marker,revision:1,updated_at:at,payload:{}},previous:0});
 if(await store.writeSchedule(entries,receiptItem,checks))return reply(200,ack);
 return retry(await store.get(receipt));
}

function canAccess(profile, building) {
  if (!building) return false;
  if (profile.role === 'site_admin') return true;
  if (profile.role === 'company_admin') return profile.companyIds?.includes(building.company_id) === true;
  return ['owner','sub_admin'].includes(profile.role) && profile.buildingIds?.includes(building.id) === true && (!profile.parentSub || profile.parentCompanyIds?.includes(building.company_id) === true);
}

function accountView(profile, claims) {
  return {username:claims.username || claims.sub, role:profile.role, roleLabel:roles[profile.role]};
}

function decodeBody(event) {
  try { return JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body); }
  catch { return null; }
}

// Building address only; tenant/owner addresses, room numbers and client coordinates are not accepted.
function addressInput(value){
 if(!value||Array.isArray(value)||typeof value!=='object'||Object.keys(value).some(k=>!['road','jibun','building_id'].includes(k)))return null;
 const result={};
 for(const k of ['road','jibun','building_id']){
  const raw=value[k]??'';
  if(typeof raw!=='string'||raw.length>250||/[\x00-\x1f\x7f]/.test(raw))return null;
  result[k]=raw.normalize('NFC').trim().replace(/\s+/g,' ');
 }
 if(!(result.road||result.jibun)||result.building_id&&!/^\d{25}$/.test(result.building_id))return null;
 return result;
}
const normalizedAddress=s=>String(s||'').normalize('NFC').replace(/\s*\([^)]*\)\s*$/,'').replace(/\s+/g,'').trim();
function addressSearchInput(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['keyword','page'].includes(k)))return null;
 if(typeof body.keyword!=='string'||/[\x00-\x1f\x7f]/.test(body.keyword))return null;
 const keyword=body.keyword.normalize('NFC').trim();
 if(keyword.length<2||keyword.length>150||!Number.isSafeInteger(body.page)||body.page<1||body.page>1000)return null;
 return {keyword,page:body.page};
}
function createAddressSearch({searchKey='',fetcher=globalThis.fetch}={}){
 return async ({keyword,page})=>{
  if(!searchKey)return error(503,'ADDRESS_SEARCH_NOT_CONFIGURED');
  try{
   const params=new URLSearchParams({confmKey:searchKey,currentPage:String(page),countPerPage:'10',keyword,resultType:'json',hstryYn:'N'});
   const response=await fetcher('https://business.juso.go.kr/addrlink/addrLinkApi.do',{method:'POST',body:params,signal:AbortSignal.timeout(6500),redirect:'error'});
   if(!response.ok)return error(502,'ADDRESS_SEARCH_PROVIDER_ERROR');
   const raw=await response.text();
   if(raw.length>2000000)return error(502,'ADDRESS_SEARCH_PROVIDER_ERROR');
   const body=JSON.parse(raw),common=body?.results?.common;
   if(String(common?.errorCode)!=='0')return error(502,'ADDRESS_SEARCH_PROVIDER_ERROR');
   const total=Number(common.totalCount),items=body.results.juso??[];
   if(!Number.isSafeInteger(total)||total<0||!Array.isArray(items)||items.length>10)return error(502,'ADDRESS_SEARCH_PROVIDER_ERROR');
   const clean=(v,max=250)=>typeof v==='string'&&!/[\x00-\x1f\x7f]/.test(v)?v.slice(0,max):'';
   const rows=items.filter(x=>x&&typeof x==='object').map(x=>({
    road:clean(x.roadAddr||x.roadAddrPart1),jibun:clean(x.jibunAddr),postal:clean(x.zipNo,5),
    building_name:clean(x.bdNm),building_id:typeof x.bdMgtSn==='string'&&/^\d{25}$/.test(x.bdMgtSn)?x.bdMgtSn:'',
    admin_code:typeof x.admCd==='string'&&/^\d{10}$/.test(x.admCd)?x.admCd:''
   })).filter(x=>x.road||x.jibun);
   return reply(200,{total,rows});
  }catch{return error(502,'ADDRESS_SEARCH_PROVIDER_ERROR');}
 };
}
function createAddressResolver({searchKey='',coordinateKey='',fetcher=globalThis.fetch}={}){
 async function query(endpoint,params){
  const response=await fetcher('https://business.juso.go.kr/addrlink/'+endpoint+'?'+new URLSearchParams(params),{signal:AbortSignal.timeout(4500),redirect:'error'});
  if(!response.ok)throw Error('provider_http');
  const body=await response.json();
  if(String(body?.results?.common?.errorCode)!=='0')throw Error('provider_response');
  if(!Array.isArray(body.results.juso))return [];
  const count=Number(body.results.common.totalCount);
  if(!Number.isSafeInteger(count)||count<0||count>body.results.juso.length)return null;
  return body.results.juso;
 }
 return async address=>{
  const pending=status=>({address,status});
  if(!searchKey||!coordinateKey)return pending('not_configured');
  try{
   let match=null;
   for(const [field,keyword] of [['road',address.road],['jibun',address.jibun]]){
    if(!keyword)continue;
    const list=await query('addrLinkApi.do',{confmKey:searchKey,currentPage:'1',countPerPage:'100',keyword,resultType:'json',hstryYn:'N'});
    if(list===null)return pending('ambiguous');
    const exact=list.filter(row=>{
     if(!/^\d{25}$/.test(String(row.bdMgtSn||'')))return false;
     if(address.building_id&&address.building_id!==row.bdMgtSn)return false;
     const road=normalizedAddress(row.roadAddrPart1||row.roadAddr),jibun=normalizedAddress(row.jibunAddr);
     if(field==='road'&&road!==normalizedAddress(keyword)||field==='jibun'&&jibun!==normalizedAddress(keyword))return false;
     return (!address.road||road===normalizedAddress(address.road))&&(!address.jibun||jibun===normalizedAddress(address.jibun));
    });
    const unique=[...new Map(exact.map(x=>[x.bdMgtSn,x])).values()];
    if(unique.length>1)return pending('ambiguous');
    if(unique.length===1){match=unique[0];break;}
   }
   if(!match)return pending('not_found');
   const params={};for(const k of ['admCd','rnMgtSn','udrtYn','buldMnnm','buldSlno'])params[k]=String(match[k]??'');
   if(!/^\d{10}$/.test(params.admCd)||!/^\d{12}$/.test(params.rnMgtSn)||!/^[01]$/.test(params.udrtYn)||!/^\d{1,5}$/.test(params.buldMnnm)||!/^\d{1,5}$/.test(params.buldSlno))return pending('not_found');
   const coords=await query('addrCoordApi.do',{...params,confmKey:coordinateKey,resultType:'json'});
   if(coords===null)return pending('ambiguous');
   const matches=coords.filter(row=>row.bdMgtSn===match.bdMgtSn&&Object.keys(params).every(k=>String(row[k]??'')===params[k]));
   if(matches.length!==1)return pending(matches.length?'ambiguous':'not_found');
   const row=matches[0],e=Number(row.entX),n=Number(row.entY);
   if(!String(row.entX??'').trim()||!String(row.entY??'').trim()||!Number.isFinite(e)||!Number.isFinite(n)||e<500000||e>1500000||n<1200000||n>2400000)return pending('not_found');
   return {address,status:'resolved',source:'juso',e,n,building_id:match.bdMgtSn};
  }catch{return pending('provider_unavailable');}
 };
}
function mapLocation(record){
 const p=record?.payload;
 return p?.source==='juso'&&Number.isFinite(p.e)&&Number.isFinite(p.n)&&p.e>=500000&&p.e<=1500000&&p.n>=1200000&&p.n<=2400000?{source:'juso',e:p.e,n:p.n}:null;
}
function serviceMask(value){return Number.isInteger(value)&&value>=1&&value<=7?(value&4?7:value):null;}
function summaryOf(building, record) {
  const p = record?.payload || {}, mask=serviceMask(p.service_mask), rent=mask===null||Boolean(mask&2);
  const finite = value => Number.isFinite(value) ? value : 0;
  return {
    id:building.id, building_name:building.building_name, source:'aws', service_mask:mask,
    updated_at:record?.updated_at || building.updated_at,
    units:rent&&Array.isArray(p.units) ? p.units.map(u => ({
      number:String(u?.number ?? ''), ...(typeof u?.label==='string'?{label:u.label.slice(0,60)}:{}), status:String(u?.status ?? ''),
      rent_unpaid:finite(u?.rent_unpaid), fee_unpaid:finite(u?.fee_unpaid)
    })) : [],
    cleaning:Array.isArray(p.cleaning) ? p.cleaning.map(c => ({
      id:String(c?.id ?? ''), day:String(c?.day ?? ''), category:String(c?.category ?? ''),
      status:String(c?.status ?? ''), room:String(c?.room ?? ''), memo:String(c?.memo ?? ''),
      scheduled_time:c?.scheduled_time ?? null, scheduled_end:c?.scheduled_end ?? null, completed_at:c?.completed_at ?? null
    })) : [],
    rent_received:rent?finite(p.rent_received):0, fee_received:rent?finite(p.fee_received):0,
    rent_unpaid:rent?finite(p.rent_unpaid):0, fee_unpaid:rent?finite(p.fee_unpaid):0,
    monthly:rent&&Array.isArray(p.monthly) ? p.monthly.map(finite) : []
  };
}


const dayKst = timestamp => new Date(Date.parse(timestamp)+9*3600000).toISOString().slice(0,10);
const dayUTC = timestamp => new Date(timestamp).toISOString().slice(0,10);
const recentDays = (day,n=7) => Array.from({length:n},(_,i)=>dayUTC(Date.parse(day+'T00:00:00Z')-(n-1-i)*86400000));
const moneyValue = v => v && v.Amount!=null && Number.isFinite(Number(v.Amount)) ? {amount:Number(v.Amount),unit:String(v.Unit||'USD')} : null;
const available = value => ({status:'ok',value});
const unavailable = () => ({status:'unavailable',value:null});
async function readSection(fn){
  try{return available(await fn());}catch{return unavailable();}
}
function createOperations(store,now){
 let warmCache=null,pending=null;
 async function plan(){
  const {FreeTierClient,GetAccountPlanStateCommand}=require('@aws-sdk/client-freetier');
  const data=await new FreeTierClient({region:'us-east-1',maxAttempts:1}).send(new GetAccountPlanStateCommand({}),{abortSignal:AbortSignal.timeout(4500)});
  const c=data.accountPlanRemainingCredits;
  return {type:data.accountPlanType||null,state:data.accountPlanStatus||null,expires:data.accountPlanExpirationDate?.toISOString()||null,credits:c&&Number.isFinite(c.amount)?{amount:c.amount,unit:c.unit}:null};
 }
 async function budgets(){
  const {BudgetsClient,DescribeBudgetsCommand}=require('@aws-sdk/client-budgets');
  const data=await new BudgetsClient({region:'us-east-1',maxAttempts:1}).send(new DescribeBudgetsCommand({AccountId:process.env.PORTAL_AWS_ACCOUNT,MaxResults:100}),{abortSignal:AbortSignal.timeout(4500)});
  return {items:(data.Budgets||[]).filter(x=>x.BudgetType==='COST').map(x=>({name:x.BudgetName,period:x.TimeUnit,limit:moneyValue(x.BudgetLimit),actual:moneyValue(x.CalculatedSpend?.ActualSpend),forecast:moneyValue(x.CalculatedSpend?.ForecastedSpend)})),partial:!!data.NextToken};
 }
 async function costs(timestamp){
  const day=dayUTC(timestamp),cacheKey=key('OPS#COST',day),old=await store.get(cacheKey);
  if(old?.result)return old.result;
  // A persistent one-day claim prevents each browser refresh or Lambda instance from making a paid CE request.
  if(!await store.insertOnce({...cacheKey,expires_at:Math.floor(Date.parse(timestamp)/1000)+3*86400,claimed:true}))return {status:'pending',value:null};
  const result=await readSection(async()=>{
   const {CostExplorerClient,GetCostAndUsageCommand}=require('@aws-sdk/client-cost-explorer');
   const data=await new CostExplorerClient({region:'us-east-1',maxAttempts:1}).send(new GetCostAndUsageCommand({
     TimePeriod:{Start:day.slice(0,7)+'-01',End:dayUTC(Date.parse(day+'T00:00:00Z')+86400000)},Granularity:'MONTHLY',Metrics:['UnblendedCost'],GroupBy:[{Type:'DIMENSION',Key:'SERVICE'}]
   }),{abortSignal:AbortSignal.timeout(4500)});
   const items=(data.ResultsByTime||[]).flatMap(row=>(row.Groups||[]).map(g=>({service:g.Keys?.[0]||'기타',cost:moneyValue(g.Metrics?.UnblendedCost)})));
   return {items,partial:!!data.NextPageToken,estimated:(data.ResultsByTime||[]).some(x=>x.Estimated),month:day.slice(0,7)};
  });
  await store.put({...cacheKey,expires_at:Math.floor(Date.parse(timestamp)/1000)+3*86400,result});
  return result;
 }
 async function traffic(timestamp){
  const {CloudWatchClient,GetMetricStatisticsCommand}=require('@aws-sdk/client-cloudwatch');
  if(!process.env.PORTAL_DISTRIBUTION_ID)throw Error('missing distribution');
  const client=new CloudWatchClient({region:'us-east-1',maxAttempts:1});
  const dates=recentDays(dayUTC(timestamp)),params={Namespace:'AWS/CloudFront',Dimensions:[{Name:'DistributionId',Value:process.env.PORTAL_DISTRIBUTION_ID},{Name:'Region',Value:'Global'}],StartTime:new Date(dates[0]+'T00:00:00Z'),EndTime:new Date(timestamp),Period:86400};
  const collect=async(MetricName,stat)=>{
   const r=await client.send(new GetMetricStatisticsCommand({...params,MetricName,Statistics:[stat]}),{abortSignal:AbortSignal.timeout(4500)});
   return Object.fromEntries((r.Datapoints||[]).map(x=>[dayUTC(x.Timestamp),Number.isFinite(x[stat])?x[stat]:null]));
  };
  const [requests,bytes,errors]=await Promise.all([collect('Requests','Sum'),collect('BytesDownloaded','Sum'),collect('TotalErrorRate','Average')]);
  return {timezone:'UTC',days:dates.map(date=>({date,requests:requests[date]??null,bytes:bytes[date]??null,errorRate:errors[date]??null}))};
 }
 async function active(timestamp){
  const date=dayKst(timestamp),days=recentDays(date);
  const meta=await store.get(key('OPS#ACTIVE_META','start'));
  return {timezone:'KST',days:await Promise.all(days.map(async day=>({date:day,count:!meta?.started||day<meta.started?null:await store.count('OPS#ACTIVE#'+day)}))),definition:'인증된 세션 API를 이용한 고유 계정 수; 비로그인 순방문자 아님'};
 }
 async function fetchOverview(){
  const timestamp=now();
  const [credit,budget,trafficData,activity,cost]=await Promise.all([readSection(plan),readSection(budgets),readSection(()=>traffic(timestamp)),readSection(()=>active(timestamp)),costs(timestamp).catch(unavailable)]);
  return {asOf:timestamp,credit,budget,traffic:trafficData,activity,cost,
    assets:[{domain:'jejuzipsa.kr',registrar:'가비아',dns:'AWS Route 53',hosting:'AWS CloudFront / S3',purchased:null,expires:null,purchaseCost:null,renewalCost:null,autoRenew:null}],
    region:'ap-southeast-2',visitorStatus:'not_collected'};
 }
 return async()=>{
  if(warmCache&&Date.parse(now())-Date.parse(warmCache.asOf)<300000)return warmCache;
  if(!pending)pending=fetchOverview().then(result=>(warmCache=result)).finally(()=>{pending=null;});
  return pending;
 };
}


const cutoffKey=key('AUTH','GLOBAL_CUTOFF');
const lifetime=30*86400;
const sec=iso=>Math.floor(Date.parse(iso)/1000);
const originOK=e=>['https://jejuzipsa.kr','https://www.jejuzipsa.kr'].includes(e.headers?.origin||e.headers?.Origin);
const authTime=c=>Number.isSafeInteger(Number(c?.auth_time))&&Number(c.auth_time)>0?Number(c.auth_time):0;
const userCutoffKey=sub=>key('AUTH#USER_CUTOFF',sub);
async function isRevoked(store,claims){
 const [global,personal]=await Promise.all([store.get(cutoffKey),idIsValid(claims?.sub)?store.get(userCutoffKey(claims.sub)):null]);
 return [global,personal].some(c=>Number.isSafeInteger(c?.revision)&&authTime(claims)<=c.revision);
}
const cookieName='__Host-jz-session';
const cookieHandle=e=>{
 const v=[...(e.cookies||[]),e.headers?.cookie||''].join(';').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 return /^[a-f0-9]{64}$/.test(v||'')?v:null;
};
const sessionKey=h=>key('AUTH#SESSION',createHash('sha256').update(h).digest('hex'));
const cookieReply=(r,h='',age=0)=>({...r,cookies:[cookieName+'='+h+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+Math.max(0,Math.floor(age))]});
function matchesToken(token,claims){
 try{
  // Only called on the response from the fixed, trusted Cognito token endpoint.
  const c=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));
  return c.token_use==='access'&&c.sub===claims.sub&&authTime(c)===authTime(claims)&&!!c.origin_jti&&c.origin_jti===claims.origin_jti;
 }catch{return false;}
}
function createSessionService(store,now,exchange,revoke){
 return {
 async persist(event,claims){
  if(!originOK(event))return error(403,'ORIGIN_DENIED');
  const body=decodeBody(event),refresh=body?.refreshToken;
  if(typeof refresh!=='string'||refresh.length<16||refresh.length>8192||!authTime(claims)||!claims.origin_jti)return error(400,'INVALID_SESSION');
  const result=await exchange(refresh);
  if(!result||!matchesToken(result.access_token,claims)||await isRevoked(store,claims))return error(401,'SESSION_REVOKED');
  const expires=authTime(claims)+lifetime,age=expires-sec(now());
  if(age<=0)return error(401,'LOGIN_REQUIRED');
  const old=cookieHandle(event);
  if(old){const k=sessionKey(old),s=await store.get(k);if(s)await store.put({...k,revoked:true,expires_at:s.expires_at||expires});}
  const h=randomBytes(32).toString('hex');
  await store.put({...sessionKey(h),sub:claims.sub,auth_time:authTime(claims),origin_jti:claims.origin_jti,refresh,hosted:body.hosted===true,expires_at:expires});
  return cookieReply(reply(200,{remembered:true}),h,age);
 },
 async restore(event){
  if(!originOK(event))return error(403,'ORIGIN_DENIED');
  const denied=code=>cookieReply(error(401,code));
  const h=cookieHandle(event);
  if(!h)return denied('LOGIN_REQUIRED');
  const k=sessionKey(h),s=await store.get(k);
  if(!s||s.revoked||s.expires_at<=sec(now())||!s.refresh)return denied('LOGIN_REQUIRED');
  const profile=await store.get(profileKey(s.sub));
  if(profile?.active!==true||!Object.hasOwn(roles,profile.role)||profileRevoked(profile,s)||await isRevoked(store,s))return denied('SESSION_REVOKED');
  if(profile.parentSub){const parent=await parentFor(store,profile);if(!parent||profileRevoked(parent,s))return denied('SESSION_REVOKED');}
  const result=await exchange(s.refresh);
  if(!result)return denied('LOGIN_REQUIRED');
  const latest=await store.get(k);
  if(!latest||latest.revoked||!matchesToken(result.access_token,s)||await isRevoked(store,s))return denied('SESSION_REVOKED');
  return reply(200,{accessToken:result.access_token,hosted:s.hosted===true});
 },
 async end(event){
  if(!originOK(event))return error(403,'ORIGIN_DENIED');
  const h=cookieHandle(event);
  if(h){
   const k=sessionKey(h),s=await store.get(k);
   if(s){
    await store.put({...k,revoked:true,expires_at:s.expires_at||sec(now())+lifetime});
    if(s.refresh)try{await revoke(s.refresh);}catch{/* stored session is already disabled */}
   }
  }
  return cookieReply(reply(200,{loggedOut:true}));
 }
 };
}
async function refreshEndpoint(refresh,op='token'){
 const url=new URL('/oauth2/'+op,process.env.PORTAL_LOGIN_ORIGIN);
 const body=new URLSearchParams(op==='token'?{grant_type:'refresh_token',client_id:process.env.PORTAL_CLIENT_ID,refresh_token:refresh}:{client_id:process.env.PORTAL_CLIENT_ID,token:refresh});
 const r=await fetch(url,{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(6000)});
 if(op==='revoke'){if(!r.ok)throw Error('revocation unavailable');return;}
 const data=await r.json();
 if(!r.ok){if(data.error==='invalid_grant')return null;throw Error('refresh unavailable');}
 return data;
}



const infoKey=sub=>key('MEMBER_INFO',sub);
const validContact=value=>typeof value==='string'&&value.length<=40&&/^[+\d(). -]+$/.test(value)&&value.replace(/\D/g,'').length>=7&&value.replace(/\D/g,'').length<=15;
const validInitialPassword=p=>typeof p==='string'&&p.length>=8&&p.length<=256&&!/\s/.test(p)&&/[A-Za-z]/.test(p)&&/\d/.test(p)&&/[!-/:-@[-\x60{-~]/.test(p);
async function ownInfo(store,sub,profile){
 const info=await store.get(infoKey(sub));
 return {contact:info?.contact??profile.contact??'',email:info?.email??'',address:info?.address??''};
}
async function saveOwnInfo(store,event,sub,profile,now){
 if(!originOK(event))return error(403,'ORIGIN_DENIED');
 const body=decodeBody(event);
 if(!body||Object.keys(body).some(k=>!['action','contact','email','address'].includes(k)))return error(400,'INVALID_MY_INFO');
 const {contact,email,address}=body;
 if(typeof contact!=='string'||(contact!==''&&!validContact(contact))||typeof email!=='string'||email.length>254||(email!==''&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||typeof address!=='string'||address.length>500||/[\u0000-\u001f\u007f]/.test(address))return error(400,'INVALID_MY_INFO');
 await store.put({...infoKey(sub),contact,email,address,updated_at:now()});
 return reply(200,{info:{contact,email,address}});
}

const childRoles=['sub_admin','owner'];
const memberRolesFor=profile=>profile.role==='site_admin'?['company_admin']:childRoles;
const memberAttr=(user,name)=>(user.Attributes||user.UserAttributes||[]).find(x=>x.Name===name)?.Value;
const membershipView=(user,profile,info=null,buildingCount=null)=>({
 username:user.Username,sub:memberAttr(user,'sub'),email:memberAttr(user,'email')||'',
 contact:info?.contact??profile?.contact??'',buildingCount,
 status:user.UserStatus||'',enabled:user.Enabled===true,created:user.UserCreateDate?.toISOString?.()||null,
 role:profile?.role||null,roleLabel:roles[profile?.role]||'미지정',active:profile?.active===true,
 companyIds:profile?.companyIds||[],buildingIds:profile?.buildingIds||[],
 parentSub:profile?.parentSub||null,parentUsername:profile?.parentUsername||null
});
const profileRevoked=(profile,claims)=>Number(profile?.revokedBefore||0)>0&&authTime(claims)<=profile.revokedBefore;
async function parentFor(store,profile){
 if(!childRoles.includes(profile.role)||!idIsValid(profile.parentSub))return null;
 const parent=await store.get(profileKey(profile.parentSub));
 return parent?.role==='company_admin'&&parent.active===true?parent:null;
}
function createMembers(store,now,cognito){
 async function scopes(actor){
  const rows=[];let cursor;
  do{const page=await store.buildings(cursor);rows.push(...page.items);cursor=page.next;}while(cursor&&rows.length<1000);
  return {buildings:rows.filter(x=>canAccess(actor,x)).map(x=>({id:x.id,name:x.building_name,companyId:x.company_id})),partial:!!cursor};
 }
 async function validate(body,actor,sub,name,old=null){
  if(!body||!memberRolesFor(actor).includes(body.role)||!Array.isArray(body.scope)||body.scope.length>100||!body.scope.every(idIsValid))return null;
  const scope=[...new Set(body.scope)],catalog=await scopes(actor);
  if(body.role==='company_admin'){
   const known=new Set([...catalog.buildings.map(x=>x.companyId),...(old?.companyIds||[])]);
   if(scope.some(x=>!known.has(x)))return null;
   return {role:body.role,companyIds:scope.length?scope:old?.companyIds?.length?old.companyIds:['company-'+randomBytes(12).toString('hex')],buildingIds:[],parentSub:null,parentUsername:null};
  }
  const known=new Set(catalog.buildings.map(x=>x.id));
  if(scope.some(x=>!known.has(x)))return null;
  return {role:body.role,companyIds:[],buildingIds:scope,parentSub:sub,parentUsername:name};
 }
 function manageable(actor,sub,old){
  return actor.role==='site_admin'?(!old||old.role==='company_admin'):
    !!old&&childRoles.includes(old.role)&&old.parentSub===sub;
 }
 return {
 async selfPassword(event,claims){
  if(!originOK(event))return error(403,'ORIGIN_DENIED');
  const body=decodeBody(event);
  if(!body||Object.keys(body).some(k=>!['action','currentPassword','newPassword'].includes(k)))return error(400,'INVALID_PASSWORD_REQUEST');
  if(typeof body.currentPassword!=='string'||!body.currentPassword.length||body.currentPassword.length>256)return error(400,'INVALID_CURRENT_PASSWORD');
  if(!validInitialPassword(body.newPassword))return error(400,'INVALID_INITIAL_PASSWORD');
  if(body.currentPassword===body.newPassword)return error(400,'PASSWORD_UNCHANGED');
  const token=(event.headers?.authorization||event.headers?.Authorization||'').match(/^Bearer ([A-Za-z0-9_.-]+)$/i)?.[1];
  if(!token||!authTime(claims))return error(401,'LOGIN_REQUIRED');
  try{await cognito.changePassword(token,body.currentPassword,body.newPassword);}
  catch(e){
   if(e.name==='NotAuthorizedException')return error(400,'INVALID_CURRENT_PASSWORD');
   if(e.name==='InvalidPasswordException'||e.name==='PasswordHistoryPolicyViolationException')return error(400,'INVALID_INITIAL_PASSWORD');
   if(['TooManyRequestsException','LimitExceededException'].includes(e.name))return error(429,'TOO_MANY_ATTEMPTS');
   return error(503,'PASSWORD_CHANGE_UNCONFIRMED');
  }
  // Never report the change as failed after Cognito has confirmed it.
  let cutoff=false,signout=false;
  try{await store.setCutoff({...userCutoffKey(claims.sub),revision:sec(now()),updated_at:now()});cutoff=true;}catch{}
  try{await cognito.signOut(token);signout=true;}catch{}
  return cookieReply(reply(200,{changed:true,sessionsRevoked:cutoff&&signout,applicationSessionsRevoked:cutoff}));
 },
 async list(event,actor,sub){
  const p=event.queryStringParameters||{},prefix=(p.prefix||'').trim(),cursor=p.cursor;
  if(prefix&&!/^[A-Za-z0-9_.@+-]{1,100}$/.test(prefix)||cursor&&(typeof cursor!=='string'||cursor.length>8192))return error(400,'INVALID_MEMBER_QUERY');
  const result=await cognito.list(prefix,cursor);
  const catalog=await scopes(actor);
  const profiles=await Promise.all(result.users.map(async user=>({user,profile:await store.get(profileKey(memberAttr(user,'sub')))})));
  const visible=profiles.filter(({profile})=>actor.role==='site_admin'||(childRoles.includes(profile?.role)&&profile.parentSub===sub));
  const users=await Promise.all(visible.map(async ({user,profile})=>{
   const id=memberAttr(user,'sub'),info=await store.get(infoKey(id));
   let effective=profile;
   if(profile?.parentSub){
    const parent=await parentFor(store,profile);
    effective=parent?{...profile,parentCompanyIds:parent.companyIds||[]}:null;
   }
   const count=(!profile||catalog.partial)?null:effective&&profile.active===true&&user.Enabled===true?catalog.buildings.filter(x=>canAccess(effective,{id:x.id,company_id:x.companyId})).length:0;
   return membershipView(user,profile,info,count);
  }));
  return reply(200,{users,next:result.next||null,...catalog});
 },
 async change(event,sub,actor,name){
  if(!originOK(event))return error(403,'ORIGIN_DENIED');
  const body=decodeBody(event),username=body?.username?.trim?.();
  if(typeof username!=='string'||!/^[A-Za-z0-9_.@+-]{1,100}$/.test(username))return error(400,'INVALID_MEMBER');
  const action=body.action;
  if(action==='create'){
   const fields=await validate(body,actor,sub,name),contact=typeof body.contact==='string'?body.contact.trim():null,password=body.password;
   if(!fields||!validContact(contact))return error(400,'INVALID_MEMBER');
   if(!validInitialPassword(password))return error(400,'INVALID_INITIAL_PASSWORD');
   let user;
   try{user=await cognito.create(username,password);}catch(e){if(e.name==='UsernameExistsException')return error(409,'MEMBER_EXISTS');if(e.name==='InvalidPasswordException')return error(400,'INVALID_INITIAL_PASSWORD');throw e;}
   const target=memberAttr(user,'sub');
   if(!idIsValid(target))return error(503,'MEMBER_MAPPING_REQUIRED');
   if(!await store.insertOnce({...profileKey(target),...fields,contact,active:true,created_at:now(),updated_at:now(),updated_by:sub}))return error(409,'MEMBER_MAPPING_REQUIRED');
   return reply(201,{member:membershipView(user,{...fields,contact,active:true})});
  }
  if(!['update','disable','enable'].includes(action))return error(400,'INVALID_MEMBER');
  let user;try{user=await cognito.get(username);}catch(e){if(e.name==='UserNotFoundException')return error(404,'MEMBER_NOT_FOUND');throw e;}
  if(!user)return error(404,'MEMBER_NOT_FOUND');
  const target=memberAttr(user,'sub');
  if(!idIsValid(target)||target===sub)return error(403,'MEMBER_PROTECTED');
  const old=await store.get(profileKey(target));
  if(!manageable(actor,sub,old))return error(403,'MEMBER_PROTECTED');
  if(action==='update'){
   const fields=await validate(body,actor,sub,name,old);
   if(!fields)return error(400,'INVALID_MEMBER_SCOPE');
   if(Object.hasOwn(body,'password')){
    if(user.UserStatus!=='FORCE_CHANGE_PASSWORD')return error(400,'PASSWORD_NOT_PENDING');
    if(!validInitialPassword(body.password))return error(400,'INVALID_INITIAL_PASSWORD');
    try{await cognito.setPermanent(username,body.password);}catch(e){if(e.name==='InvalidPasswordException')return error(400,'INVALID_INITIAL_PASSWORD');throw e;}
   }
   await store.put({...profileKey(target),...old,...fields,active:old?old.active===true:user.Enabled===true,revokedBefore:Math.max(old?.revokedBefore||0,sec(now())),updated_at:now(),updated_by:sub});
   return reply(200,{ok:true});
  }
  if(!old)return error(400,'MEMBER_MAPPING_REQUIRED');
  const next={...profileKey(target),...old,active:false,revokedBefore:Math.max(old.revokedBefore||0,sec(now())),updated_at:now(),updated_by:sub};
  await store.put(next);
  if(action==='disable'){await cognito.disable(username);return reply(200,{ok:true});}
  await cognito.enable(username);
  await store.put({...next,active:true});
  return reply(200,{ok:true});
 }
 };
}
function memberDirectory(){
 const sdk=require('@aws-sdk/client-cognito-identity-provider');
 const client=new sdk.CognitoIdentityProviderClient({maxAttempts:1});
 const call=(name,args)=>client.send(new sdk[name+'Command']({UserPoolId:process.env.PORTAL_POOL,...args}),{abortSignal:AbortSignal.timeout(6000)});
 return {
 async list(prefix,cursor){
  const r=await call('ListUsers',{Limit:20,...(prefix?{Filter:'username ^= "'+prefix+'"'}:{}),...(cursor?{PaginationToken:cursor}:{})});
  return {users:r.Users||[],next:r.PaginationToken};
 },
 async create(username,password){
  const r=await call('AdminCreateUser',{Username:username,TemporaryPassword:password,MessageAction:'SUPPRESS'});
  await call('AdminSetUserPassword',{Username:username,Password:password,Permanent:true});
  return {...r.User,UserStatus:'CONFIRMED'};
 },
 setPermanent: (username,password)=>call('AdminSetUserPassword',{Username:username,Password:password,Permanent:true}),
 async changePassword(token,currentPassword,newPassword){
  return client.send(new sdk.ChangePasswordCommand({AccessToken:token,PreviousPassword:currentPassword,ProposedPassword:newPassword}),{abortSignal:AbortSignal.timeout(6000)});
 },
 async signOut(token){return client.send(new sdk.GlobalSignOutCommand({AccessToken:token}),{abortSignal:AbortSignal.timeout(4000)});},
 get:username=>call('AdminGetUser',{Username:username}),
 disable:username=>call('AdminDisableUser',{Username:username}),
 enable:username=>call('AdminEnableUser',{Username:username})
 };
}

// Homepage CMS uses an isolated partition; never accepts account IDs from a request.
const cmsKey=sk=>key('CMS#HOMEPAGE',sk);
const cmsPages=['home','trust','cleaning','facility'];
const cmsRevision=v=>Number.isSafeInteger(v)&&v>=0;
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
function cmsValidate(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!cmsPages.includes(k)&&k!=='catalog'&&k!=='media'&&k!=='cards'&&k!=='groupText'&&k!=='catalogMode'))return null;
  const content={};
  for(const page of cmsPages){
    const value=input[page];
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==3)return null;
    content[page]={};
    for(const [field,max] of [['title',120],['headline',240],['description',2000]]){
      const text=value[field];
      if(typeof text!=='string'||text.length>max||(field!=='description'&&!text.trim()))return null;
      content[page][field]=text;
    }
  }
  if(Object.hasOwn(input,'catalogMode')){
    if(input.catalogMode!=='editable'||!Object.hasOwn(input,'catalog'))return null;
    content.catalogMode='editable';
  }
  if(Object.hasOwn(input,'catalog')){
    const catalog=cmsCatalog(input.catalog,content.catalogMode==='editable');
    if(!catalog)return null;
    content.catalog=catalog;
  }
  if(Object.hasOwn(input,'media')){
    const media=cmsMedia(input.media);
    if(!media)return null;
    content.media=media;
  }
  if(Object.hasOwn(input,'cards')){const cards=cmsCards(input.cards,content.catalog);if(!cards)return null;content.cards=cards;}
  if(Object.hasOwn(input,'groupText')){const groupText=cmsGroupText(input.groupText);if(!groupText)return null;content.groupText=groupText;}
  return Buffer.byteLength(JSON.stringify(content),'utf8')<=300000?content:null;
}
function cmsPublic(active,admin=false){
  if(!active)return {version:0,content:null};
  const content=cmsValidate(active.content);
  if(!content||!cmsRevision(active.revision)||active.revision===0)throw Error('CMS_STORAGE_INVALID');
  if(!admin){if(content.catalog)content.catalog=publicCatalog(content.catalog);delete content.catalogMode;filterCmsCards(content);}
  return {version:active.revision,content};
}
function cmsAssetIds(content){
 return [...new Set(Object.values(content?.media||{}).flatMap(p=>[p.hero,p.heroPortrait,...p.sections.filter(r=>r.type==='photo').map(r=>r.asset)]).concat(Object.values(content?.cards?.services||{}).map(p=>p.asset),Object.values(content?.cards?.items||{}).map(p=>p.asset)).filter(Boolean))];
}
async function cmsAssetsExist(store,content){
 const ids=cmsAssetIds(content);
 const results=await Promise.all(ids.map(id=>store.get(cmsKey('ASSET#'+id))));
 return results.every((asset,i)=>asset?.id===ids[i]&&asset.kind==='homepage-image');
}
async function cmsAdmin(store,event,sub,now,media){

  const activeKey=cmsKey('ACTIVE'),draftKey=cmsKey('DRAFT');
  if(event.routeKey==='GET /api/session/homepage-cms'){
    if(event.queryStringParameters?.image!==undefined){
      const id=event.queryStringParameters.image;
      if(!photoId(id)||!await cmsAssetsExist(store,{media:{home:{hero:id,sections:[]}}}))return error(404,'IMAGE_NOT_FOUND');
      if(!media)return error(503,'MEDIA_NOT_CONFIGURED');
      const bytes=await media.cmsRead(id);
      return bytes?reply(200,{image:bytes.toString('base64')}):error(404,'IMAGE_NOT_FOUND');
    }
    const [active,draft]=await Promise.all([store.get(activeKey),store.get(draftKey)]);
    return reply(200,{published:cmsPublic(active,true),draft:draft?{revision:draft.revision,content:cmsValidate(draft.content),updatedAt:draft.updated_at}:null});
  }
  if(!originOK(event))return error(403,'ORIGIN_DENIED');
  // Bound the encoded payload before decoding. Only a site administrator reaches this code.
  if(typeof event.body!=='string'||event.body.length>1500000)return error(413,'CMS_BODY_TOO_LARGE');
  const body=decodeBody(event);
  if(body?.action==='upload-image'){
    if(!media)return error(503,'MEDIA_NOT_CONFIGURED');
    if(body.approved!==true||typeof body.image!=='string'||body.image.length>1024000||body.image.length%4!==0||/[^A-Za-z0-9+/=]/.test(body.image))return error(400,'INVALID_CMS_IMAGE');
    const bytes=Buffer.from(body.image,'base64');
    if(bytes.toString('base64')!==body.image||!cmsWebp(bytes))return error(400,'INVALID_CMS_IMAGE');
    const id=randomBytes(16).toString('hex');
    await media.cmsUpload(id,bytes);
    if(!await store.insertOnce({...cmsKey('ASSET#'+id),id,kind:'homepage-image',actor:sub,updated_at:now()}))return error(409,'IMAGE_CONFLICT');
    return reply(201,{id});
  }
  if(body?.action==='import-report-image'){
    if(!media?.cmsReportImage)return error(503,'MEDIA_NOT_CONFIGURED');
    const {buildingId,postId,photoId:sourceId,reportRevision,approved}=body;
    if(Object.keys(body).length!==6||approved!==true||!idIsValid(buildingId)||!idIsValid(postId)||!photoId(sourceId)||!cmsRevision(reportRevision)||reportRevision===0)return error(400,'INVALID_CMS_IMPORT');
    const building=await store.get(buildingKey(buildingId));
    if(!canAccess({role:'site_admin'},building))return error(404,'BUILDING_NOT_FOUND');
    const reportKey=recordKey(buildingId,'facility-reports');
    const report=await store.get(reportKey);
    const hasPhoto=r=>Array.isArray(r?.payload?.posts)&&r.payload.posts.some(p=>p.id===postId&&Array.isArray(p.photos)&&p.photos.includes(sourceId));
    if(!hasPhoto(report))return error(404,'IMAGE_NOT_FOUND');
    if(report.revision!==reportRevision)return error(409,'VERSION_CONFLICT');
    let bytes;
    try{bytes=await media.cmsReportImage(buildingId,postId,sourceId);}catch(e){return e?.name==='NoSuchKey'||e?.name==='NotFound'?error(404,'IMAGE_NOT_FOUND'):error(503,'MEDIA_STORAGE_UNAVAILABLE');}
    if(!cmsWebp(bytes))return error(400,'INVALID_CMS_IMAGE');
    const latest=await store.get(reportKey);
    if(latest?.revision!==reportRevision||!hasPhoto(latest))return error(409,'VERSION_CONFLICT');
    const id=randomBytes(16).toString('hex');
    await media.cmsUpload(id,bytes);
    // Source identity is audit-only and never included in the public projection.
    if(!await store.insertOnce({...cmsKey('ASSET#'+id),id,kind:'homepage-image',actor:sub,updated_at:now(),source:{buildingId,postId,photoId:sourceId,reportRevision}}))return error(409,'IMAGE_CONFLICT');
    return reply(201,{id});
  }
  if(body?.action==='import-construction-image'){
    const {siteId,logId,photoId:sourceId,siteRevision,logRevision,approved}=body;
    if(Object.keys(body).length!==7||approved!==true||![siteId,logId,sourceId].every(photoId)||!cmsRevision(siteRevision)||!cmsRevision(logRevision)||!siteRevision||!logRevision)return error(400,'INVALID_CMS_IMPORT');
    if(!media?.constructionImage)return error(503,'MEDIA_NOT_CONFIGURED');
    const sk=constructionKey(siteId),lk=constructionLogKey(siteId,logId);
    const verify=(site,log)=>site?.status==='완료'&&site.revision===siteRevision&&log?.revision===logRevision&&log.photos.some(p=>p.id===sourceId);
    const [site,log]=await Promise.all([store.get(sk),store.get(lk)]);
    if(!site||!log||!log.photos?.some(p=>p.id===sourceId))return error(404,'IMAGE_NOT_FOUND');
    if(!verify(site,log))return error(409,'VERSION_CONFLICT');
    let bytes;try{bytes=await media.constructionImage(siteId,logId,sourceId);}catch(e){return e?.name==='NoSuchKey'?error(404,'IMAGE_NOT_FOUND'):error(503,'MEDIA_STORAGE_UNAVAILABLE');}
    if(!cmsWebp(bytes))return error(400,'INVALID_CMS_IMAGE');
    if(!verify(await store.get(sk),await store.get(lk)))return error(409,'VERSION_CONFLICT');
    const id=randomBytes(16).toString('hex');await media.cmsUpload(id,bytes);
    if(!await store.insertOnce({...cmsKey('ASSET#'+id),id,kind:'homepage-image',actor:sub,updated_at:now(),source:{siteId,logId,photoId:sourceId,siteRevision,logRevision}}))return error(409,'IMAGE_CONFLICT');
    return reply(201,{id});
  }
  if(!body||!cmsRevision(body.expectedVersion)||body.expectedVersion===Number.MAX_SAFE_INTEGER)return error(400,'INVALID_CMS_REQUEST');
  const active=await store.get(activeKey);
  if((active?.revision??0)!==body.expectedVersion)return error(409,'VERSION_CONFLICT');
  const timestamp=now();
  if(body.action==='save-draft'){
    const content=cmsValidate(body.content);
    if(!content||!cmsRevision(body.draftRevision)||body.draftRevision===Number.MAX_SAFE_INTEGER)return error(400,'INVALID_CMS_CONTENT');
    const currentDraft=await store.get(draftKey);
    const previousContent=Object.hasOwn(currentDraft?.content||{},'catalog')?currentDraft.content:active?.content;
    const previousCatalog=previousContent?.catalog;
    const previousMode=previousContent?.catalogMode;
    if(Object.hasOwn(content,'catalog')&&content.catalogMode!=='editable'){
      // Older editors cannot accidentally discard deleted/extended catalog state.
      if(previousMode==='editable'||(previousCatalog?.some(row=>Object.hasOwn(row,'hidden'))&&
        (!content.catalog.every(row=>Object.hasOwn(row,'hidden'))||previousCatalog.some(row=>!content.catalog.some(next=>next.id===row.id)))))return error(409,'VERSION_CONFLICT');
    }
    if(!Object.hasOwn(content,'catalog')){
      if(previousCatalog!==undefined){
        const catalog=cmsCatalog(previousCatalog,previousMode==='editable');
        if(!catalog)return error(503,'CMS_STORAGE_INVALID');
        content.catalog=catalog;
        if(previousMode==='editable')content.catalogMode='editable';
      }
    }
    // Older editors may omit a price unit; preserve it for existing IDs unless explicitly reset.
    if(content.catalog&&previousCatalog){const previousById=new Map(previousCatalog.map(row=>[row.id,row]));for(const row of content.catalog){const previous=previousById.get(row.id);if(previous)for(const field of ['perPyeong','priceOptions'])if(!Object.hasOwn(row,field)&&Object.hasOwn(previous,field))row[field]=previous[field];}}
    if(!Object.hasOwn(content,'media')){
      const previousMedia=currentDraft?.content?.media??active?.content?.media;
      if(previousMedia!==undefined){
        const savedMedia=cmsMedia(previousMedia);
        if(!savedMedia)return error(503,'CMS_STORAGE_INVALID');
        content.media=savedMedia;
      }
    }
    // Older editors may omit orientation fields; preserve existing values unless explicitly reset.
    const previousMedia=currentDraft?.content?.media??active?.content?.media;
    if(content.media&&previousMedia)for(const page of Object.keys(content.media)){
     for(const k of ['heroPortrait','heroPosition','portraitPosition'])if(!Object.hasOwn(content.media[page],k)&&Object.hasOwn(previousMedia[page]||{},k))content.media[page][k]=previousMedia[page][k];
    }
    if(!Object.hasOwn(content,'cards')){const previousCards=currentDraft?.content?.cards??active?.content?.cards;if(previousCards!==undefined){const cards=cmsCards(previousCards,content.catalog);if(!cards)return error(409,'VERSION_CONFLICT');content.cards=cards;}}
    if(!Object.hasOwn(content,'groupText')){const previous=currentDraft?.content?.groupText??active?.content?.groupText;if(previous!==undefined){const groupText=cmsGroupText(previous);if(!groupText)return error(503,'CMS_STORAGE_INVALID');content.groupText=groupText;}}
    if(!cmsValidate(content))return error(400,'INVALID_CMS_CONTENT');
    if(!await cmsAssetsExist(store,content))return error(400,'INVALID_CMS_IMAGE_REFERENCE');
    const revision=body.draftRevision+1;
    const item={...draftKey,revision,content,actor:sub,updated_at:timestamp};
    const audit={...cmsKey('DRAFT_AUDIT#'+revision),actor:sub,updated_at:timestamp};
    // Check the active version as part of the transaction, not just the prior read.
    if(!await store.writeSchedule([{item,previous:body.draftRevision}],audit,[{key:activeKey,revision:body.expectedVersion}]))return error(409,'VERSION_CONFLICT');
    return reply(200,{revision,content,updatedAt:timestamp});
  }
  if(!['publish','restore'].includes(body.action)||body.confirm!==true)return error(400,'CONFIRM_REQUIRED');
  let content,restoredFrom=null,checks=[];
  if(body.action==='publish'){
    if(!cmsRevision(body.draftRevision)||body.draftRevision===0)return error(400,'INVALID_CMS_REQUEST');
    const draft=await store.get(draftKey);
    if(draft?.revision!==body.draftRevision)return error(409,'VERSION_CONFLICT');
    content=cmsValidate(draft.content);
    checks=[{key:draftKey,revision:body.draftRevision}];
  }else{
    if(!cmsRevision(body.version)||body.version===0||body.version>body.expectedVersion)return error(400,'INVALID_RESTORE');
    const previous=await store.get(cmsKey('VERSION#'+body.version));
    if(!previous||previous.revision!==body.version)return error(404,'VERSION_NOT_FOUND');
    content=cmsValidate(previous.content);restoredFrom=body.version;
  }
  if(!content)return error(400,'INVALID_CMS_CONTENT');
  if(!await cmsAssetsExist(store,content))return error(400,'INVALID_CMS_IMAGE_REFERENCE');
  const revision=body.expectedVersion+1;
  const publication={revision,content,actor:sub,updated_at:timestamp,restoredFrom};
  const saved=await store.writeSchedule([{item:{...activeKey,...publication},previous:body.expectedVersion}],{...cmsKey('VERSION#'+revision),...publication},checks);
  if(!saved)return error(409,'VERSION_CONFLICT');
  return reply(200,cmsPublic(publication,true));
}

// Independent construction records; never use BUILDING or facility-reports keys.
const constructionKey=id=>key('CONSTRUCTION',id);
const constructionLogKey=(id,log)=>key('CONSTRUCTION#'+id,log);
const constructionStates=['예정','진행 중','완료','보류'];
function constructionAccess(profile,sub,site){
 if(!site)return false;
 if(profile.role==='site_admin')return true;
 if(profile.role==='company_admin')return profile.companyIds?.includes(site.companyId)===true;
 return profile.role==='sub_admin'&&profile.parentSub===site.manager&&profile.parentCompanyIds?.includes(site.companyId)===true&&site.workers?.includes(sub)===true;
}
const constructionManage=(profile,sub,site)=>profile.role==='company_admin'&&constructionAccess(profile,sub,site)&&site.manager===sub;
const constructionWrite=(profile,sub,site)=>constructionManage(profile,sub,site)||profile.role==='sub_admin'&&constructionAccess(profile,sub,site);
const constructionText=(x,max,required=true)=>typeof x==='string'&&x.length<=max&&(!required||x.trim().length>0);
const constructionView=(site,profile,sub)=>({id:site.id,companyId:constructionManage(profile,sub,site)?site.companyId:null,name:site.name,address:site.address,location:mapLocation({payload:site.location}),locationStatus:site.location?.status,status:site.status,workers:constructionManage(profile,sub,site)?site.workers:[],revision:site.revision,updatedAt:site.updated_at,canManage:constructionManage(profile,sub,site),canWrite:constructionWrite(profile,sub,site)});
async function constructionApi(store,event,profile,claims,now,resolveAddress,media){
 const sub=claims.sub,q=event.queryStringParameters||{};
 if(!['site_admin','company_admin','sub_admin'].includes(profile.role))return error(403,'FORBIDDEN');
 if(event.routeKey.startsWith('GET')){
  if(q.after!==undefined&&!photoId(q.after))return error(400,'INVALID_CURSOR');
  if(q.site===undefined){
   const page=await store.constructionPage('CONSTRUCTION',q.after);
   return reply(200,{sites:page.items.filter(s=>constructionAccess(profile,sub,s)).map(s=>constructionView(s,profile,sub)),next:page.next||null,companies:profile.role==='company_admin'?(profile.companyIds||[]):[]});
  }
  if(!photoId(q.site))return error(400,'INVALID_SITE');
  const site=await store.get(constructionKey(q.site));
  if(!constructionAccess(profile,sub,site))return error(404,'SITE_NOT_FOUND');
  if(q.log!==undefined){
   if(!photoId(q.log))return error(400,'INVALID_LOG');
   const log=await store.get(constructionLogKey(site.id,q.log));
   if(!log)return error(404,'LOG_NOT_FOUND');
   if(!media?.constructionLinks)return error(503,'MEDIA_NOT_CONFIGURED');
   return reply(200,{photos:media.constructionLinks(site.id,log.id,log.photos||[],now())});
  }
  const page=await store.constructionPage('CONSTRUCTION#'+site.id,q.after);
  return reply(200,{site:constructionView(site,profile,sub),logs:page.items.map(l=>({id:l.id,day:l.day,title:l.title,body:l.body,writer:l.writer,revision:l.revision,photos:l.photos||[],updatedAt:l.updated_at,canEdit:constructionWrite(profile,sub,site)&&(constructionManage(profile,sub,site)||l.actor===sub)})),next:page.next||null});
 }
 if(!originOK(event))return error(403,'ORIGIN_DENIED');
 if(typeof event.body!=='string'||event.body.length>1500000)return error(413,'PAYLOAD_TOO_LARGE');
 const b=decodeBody(event);if(!b||!constructionText(b.action,40))return error(400,'INVALID_REQUEST');
 const at=now();
 if(b.action==='create'||b.action==='update'){
  if(profile.role!=='company_admin')return error(403,'FORBIDDEN');
  const address=addressInput(b.address),workers=b.workers;
  if(!address||!constructionText(b.name,160)||!constructionStates.includes(b.status)||!Array.isArray(workers)||workers.length>50||new Set(workers).size!==workers.length||!workers.every(idIsValid)||!idIsValid(b.companyId)||!profile.companyIds?.includes(b.companyId))return error(400,'INVALID_SITE');
  const old=b.action==='update'&&photoId(b.site)?await store.get(constructionKey(b.site)):null;
  if(b.action==='update'&&(!constructionManage(profile,sub,old)||old.companyId!==b.companyId))return error(404,'SITE_NOT_FOUND');
  if(b.action==='update'&&b.revision!==old.revision)return error(409,'VERSION_CONFLICT');
  const targets=await Promise.all(workers.map(id=>store.get(profileKey(id))));
  if(targets.some(p=>!p||p.active!==true||p.role!=='sub_admin'||p.parentSub!==sub))return error(400,'INVALID_WORKERS');
  const loc=old?.location?.status==='resolved'&&JSON.stringify(old.address)===JSON.stringify(address)?old.location:await resolveAddress(address);
  const id=old?.id||randomBytes(16).toString('hex'),revision=(old?.revision||0)+1;
  const item={...constructionKey(id),id,companyId:b.companyId,manager:sub,name:b.name.trim(),address,location:loc,status:b.status,workers,revision,updated_at:at};
  const audit={...key('CONSTRUCTION_AUDIT#'+id,'SITE#'+revision),actor:sub,updated_at:at};
  if(!await store.writeSchedule([{item,previous:old?.revision||0}],audit,[]))return error(409,'VERSION_CONFLICT');
  return reply(old?200:201,{site:constructionView(item,profile,sub)});
 }
 if(!photoId(b.site))return error(400,'INVALID_SITE');
 const site=await store.get(constructionKey(b.site));
 if(!constructionAccess(profile,sub,site))return error(404,'SITE_NOT_FOUND');
 if(!constructionWrite(profile,sub,site))return error(403,'FORBIDDEN');
 if(site.revision!==b.siteRevision)return error(409,'VERSION_CONFLICT');
 const creating=b.action==='create-log';
 if(!creating&&!photoId(b.log))return error(400,'INVALID_LOG');
 const old=creating?null:await store.get(constructionLogKey(site.id,b.log));
 if(!creating&&!old)return error(404,'LOG_NOT_FOUND');
 if(old&&!constructionManage(profile,sub,site)&&old.actor!==sub)return error(403,'FORBIDDEN');
 if(old&&old.revision!==b.revision)return error(409,'VERSION_CONFLICT');
 const id=old?.id||randomBytes(16).toString('hex'),revision=(old?.revision||0)+1;
 let item;
 if(creating||b.action==='update-log'){
  if(!scheduleDay(b.day)||!constructionText(b.title,160)||!constructionText(b.body,10000))return error(400,'INVALID_LOG');
  item={...constructionLogKey(site.id,id),id,day:b.day,title:b.title.trim(),body:b.body.trim(),actor:old?.actor||sub,writer:old?.writer||claims.username||sub,photos:old?.photos||[],revision,updated_at:at};
 }else if(b.action==='add-photo'){
  if(!media?.constructionUpload)return error(503,'MEDIA_NOT_CONFIGURED');
  if(!['작업 전','작업 후','작업 중'].includes(b.stage)||!constructionText(b.caption,300,false)||typeof b.image!=='string'||b.image.length>1024000||b.image.length%4||/[^A-Za-z0-9+/=]/.test(b.image)||old.photos.length>=20)return error(400,'INVALID_PHOTO');
  const bytes=Buffer.from(b.image,'base64');if(bytes.toString('base64')!==b.image||!cmsWebp(bytes))return error(400,'INVALID_PHOTO');
  const pid=randomBytes(16).toString('hex');await media.constructionUpload(site.id,id,pid,bytes);
  item={...old,photos:[...old.photos,{id:pid,stage:b.stage,caption:b.caption.trim()}],revision,updated_at:at};
 }else if(b.action==='remove-photo'){
  if(!photoId(b.photo)||!old.photos.some(p=>p.id===b.photo))return error(404,'IMAGE_NOT_FOUND');
  item={...old,photos:old.photos.filter(p=>p.id!==b.photo),revision,updated_at:at};
 }else return error(400,'INVALID_REQUEST');
 const audit={...key('CONSTRUCTION_AUDIT#'+site.id,'LOG#'+id+'#'+revision),actor:sub,action:b.action,updated_at:at};
 if(!await store.writeSchedule([{item,previous:old?.revision||0}],audit,[{key:constructionKey(site.id),revision:site.revision}]))return error(409,'VERSION_CONFLICT');
 return reply(creating?201:200,{id,revision});
}

function createHandler(store, now = () => new Date().toISOString(), operations = null, sessions = null, members = null, resolveAddress = createAddressResolver(), searchAddress = createAddressSearch(), media = null) {
  return async event => {
    try {
      if(event.routeKey==='POST /api/session/restore')return sessions?await sessions.restore(event):error(503,'AUTH_STORAGE_UNAVAILABLE');
      if(event.routeKey==='POST /api/session/end')return sessions?await sessions.end(event):error(503,'AUTH_STORAGE_UNAVAILABLE');
      if(event.routeKey==='GET /api/session/homepage-content'){const result=reply(200,cmsPublic(await store.get(cmsKey('ACTIVE'))));result.headers['x-jz-catalog-pricing']='tiers-v1';return result;}
      if(event.routeKey==='GET /api/session/homepage-media/{id}'){
        const id=event.pathParameters?.id;
        if(!photoId(id))return error(404,'IMAGE_NOT_FOUND');
        const active=await store.get(cmsKey('ACTIVE'));
        if(!active||!cmsAssetIds(cmsPublic(active).content).includes(id))return error(404,'IMAGE_NOT_FOUND');
        if(!media)return error(503,'MEDIA_NOT_CONFIGURED');
        const bytes=await media.cmsRead(id);
        return bytes?{statusCode:200,headers:{'content-type':'image/webp','cache-control':'no-store','x-content-type-options':'nosniff'},isBase64Encoded:true,body:bytes.toString('base64')}:error(404,'IMAGE_NOT_FOUND');
      }
      const claims = event.requestContext?.authorizer?.jwt?.claims;
      if (claims?.token_use !== 'access' || !idIsValid(claims.sub)) return error(401,'LOGIN_REQUIRED');
      if(await isRevoked(store,claims))return error(401,'SESSION_REVOKED');
      let profile = await store.get(profileKey(claims.sub));
      if (profile?.active !== true || !Object.hasOwn(roles, profile.role)) return error(403,'FORBIDDEN');
      if(profileRevoked(profile,claims))return error(401,'SESSION_REVOKED');
      if(profile.parentSub){const parent=await parentFor(store,profile);if(!parent)return error(403,'FORBIDDEN');if(profileRevoked(parent,claims))return error(401,'SESSION_REVOKED');profile={...profile,parentCompanyIds:parent.companyIds||[]};}
      const account = accountView(profile, claims);
      if(['GET /api/session/homepage-cms','POST /api/session/homepage-cms'].includes(event.routeKey)){
        if(profile.role!=='site_admin')return error(403,'FORBIDDEN');
        return await cmsAdmin(store,event,claims.sub,now,media);
      }
      if(['GET /api/session/construction','POST /api/session/construction'].includes(event.routeKey))return await constructionApi(store,event,profile,claims,now,resolveAddress,media);
      if(event.routeKey==='POST /api/address/search'){
        if(profile.role!=='company_admin')return error(403,'FORBIDDEN');
        const input=addressSearchInput(decodeBody(event));
        if(!input)return error(400,'INVALID_ADDRESS_SEARCH');
        return await searchAddress(input);
      }
      if(event.routeKey==='GET /api/session'&&event.queryStringParameters?.view==='myinfo')return reply(200,{info:await ownInfo(store,claims.sub,profile)});
      if(event.routeKey==='POST /api/session/members'&&decodeBody(event)?.action==='self-password')return members?await members.selfPassword(event,claims):error(503,'MEMBER_DIRECTORY_UNAVAILABLE');
      if(event.routeKey==='POST /api/session/members'&&decodeBody(event)?.action==='self-info')return saveOwnInfo(store,event,claims.sub,profile,now);
      if(event.routeKey==='POST /api/session/members'||(event.routeKey==='GET /api/session'&&event.queryStringParameters?.view==='members')){
        if(!['site_admin','company_admin'].includes(profile.role))return error(403,'FORBIDDEN');
        if(!members)return error(503,'MEMBER_DIRECTORY_UNAVAILABLE');
        return event.routeKey.startsWith('POST')?await members.change(event,claims.sub,profile,claims.username||claims.sub):await members.list(event,profile,claims.sub);
      }
      if(event.routeKey==='POST /api/session/persist')return sessions?await sessions.persist(event,claims):error(503,'AUTH_STORAGE_UNAVAILABLE');
      if(event.routeKey==='POST /api/session/logout-all'){
        if(profile.role!=='site_admin'||!originOK(event))return error(403,'FORBIDDEN');
        if(decodeBody(event)?.confirm!==true)return error(400,'CONFIRM_REQUIRED');
        const at=sec(now());
        await store.setCutoff({...cutoffKey,revision:at,actor:claims.sub,updated_at:now()});
        return reply(200,{loggedOutAll:true,cutoff:at});
      }
      if (event.routeKey === 'GET /api/session') {
        if(event.queryStringParameters?.view==='operations'){
          if(profile.role!=='site_admin')return error(403,'FORBIDDEN');
          return operations?reply(200,await operations()):error(503,'OPERATIONS_UNAVAILABLE');
        }
        if(store.markActive){
          try{await store.markActive(claims.sub,now());}catch{/* statistics must not interrupt authentication */}
        }
        return reply(200,{account,sessionFeatures:{globalLogout:!!sessions,persistent:!!sessions,myInfo:true,changePassword:!!members,members:!!members&&['site_admin','company_admin'].includes(profile.role)}});
      }
      if (event.routeKey === 'GET /api/buildings') {
        const last = event.queryStringParameters?.after;
        if (last !== undefined && !idIsValid(last)) return error(400,'INVALID_CURSOR');
        const page = await store.buildings(last);
        const visible=page.items.filter(b=>canAccess(profile,b));
        const buildings=[];
        // Read summaries of all authorized buildings, including legacy registrations.
        for(let i=0;i<visible.length;i+=8){
          buildings.push(...await Promise.all(visible.slice(i,i+8).map(async b=>{
            const base={id:b.id,building_name:b.building_name,source:'aws',updated_at:b.updated_at,total_units:b.total_units??0,vacant_units:b.vacant_units??0,unpaid:b.unpaid??0};
            const addressRecord=await store.get(recordKey(b.id,'official-address-location'));
            const location=mapLocation(addressRecord);
            if(location)base.location=location;
            if(addressRecord?.payload?.address){base.address=addressRecord.payload.address.road||addressRecord.payload.address.jibun;base.locationStatus=addressRecord.payload.status;}
            const record=await store.get(recordKey(b.id,'portal-summary'));
            if(!record||!b.pc_registered&&!serviceMask(record.payload?.service_mask))return base;
            const summary=summaryOf(b,record);
            return {...base,service_mask:summary.service_mask,updated_at:summary.updated_at,total_units:summary.units.length,vacant_units:summary.units.filter(u=>u.status==='공실').length,unpaid:summary.rent_unpaid+summary.fee_unpaid};
          })));
        }
        return reply(200, {account, buildings, next:page.next ?? null});
      }
      const id = event.pathParameters?.buildingId ?? event.queryStringParameters?.id;
      if (!idIsValid(id)) return error(400,'INVALID_BUILDING');
      // Reserved operation on the existing authenticated PUT route, so no new
      // infrastructure permissions or public route are needed for registration.
      if(event.routeKey==='PUT /api/v1/buildings/{buildingId}/records/{kind}'&&event.pathParameters?.kind==='portal-registration'){
        if(profile.role!=='company_admin')return error(403,'FORBIDDEN');
        const companies=[...new Set(profile.companyIds||[])].filter(idIsValid);
        if(companies.length!==1)return error(409,'COMPANY_SELECTION_REQUIRED');
        const body=decodeBody(event),name=body?.payload?.building_name;
        if(!/^pc-[a-f0-9]{32}$/.test(id)||body?.baseRevision!==0||body?.schemaVersion!==1||!idIsValid(body?.requestId)||typeof name!=='string'||!name.trim()||name.trim().length>200||Object.keys(body.payload).length!==1)return error(400,'INVALID_BUILDING');
        const item={...buildingKey(id),id,company_id:companies[0],building_name:name.trim(),registered_by:claims.sub,pc_registered:true,updated_at:now()};
        const created=await store.insertOnce(item);
        const current=created?item:await store.get(buildingKey(id));
        if(!current||!canAccess(profile,current)||current.registered_by!==claims.sub||current.pc_registered!==true)return error(409,'BUILDING_CONFLICT');
        if(current.building_name!==name.trim())return error(409,'BUILDING_NAME_CONFLICT');
        return reply(200,{id,building_name:current.building_name,revision:0,updated_at:current.updated_at});
      }
      const building = await store.get(buildingKey(id));
      if (!canAccess(profile, building)) return error(404,'BUILDING_NOT_FOUND');
      if (event.routeKey === 'GET /api/building') {
        return reply(200, {building:summaryOf(building, await store.get(recordKey(id,'portal-summary')))});
      }
      const kind = event.pathParameters?.kind;
      if (!idIsValid(kind)) return error(400,'INVALID_RECORD_TYPE');
      // The official record is reserved: clients submit the registration address only.
      if(kind==='official-address-location'||kind==='schedule-mode'||kind.startsWith('schedule-month-'))return error(403,'FORBIDDEN');
      if(kind==='schedule-window'){
        if(profile.role!=='company_admin')return error(403,'FORBIDDEN');
        return await scheduleWindow(store,id,event,claims,now);
      }
      if(kind==='facility-media'){
        if(!media)return error(503,'MEDIA_NOT_CONFIGURED');
        const existing=await store.get(recordKey(id,'facility-reports')),posts=existing?.payload?.posts||[];
        if(event.routeKey.startsWith('GET')){
          const post=posts.find(p=>p.id===event.queryStringParameters?.postId);
          if(!post)return error(404,'RECORD_NOT_FOUND');
          return reply(200,{photos:media.links(id,post.id,post.photos||[],now())});
        }
        if(!event.routeKey.startsWith('PUT')||!reportCanWrite(profile))return error(403,'FORBIDDEN');
        const input=decodeBody(event);
        if(!idIsValid(input?.postId)||!photoList(input?.ids)||!input.ids.length)return error(400,'INVALID_PHOTO');
        const post=posts.find(p=>p.id===input.postId);
        if(post&&(!reportOwn(post,profile,claims)||input.ids.some(pid=>post.photos?.includes(pid))))return error(403,'FORBIDDEN');
        return reply(200,{uploads:media.prepare(claims.sub,id,input.postId,input.ids,now())});
      }
      if(kind==='facility-reports'){if(event.routeKey.startsWith('PUT')&&!reportCanWrite(profile))return error(403,'FORBIDDEN');}
      else if (['owner','sub_admin'].includes(profile.role)) return error(403,'FORBIDDEN');
      const record = recordKey(id,kind==='portal-address'?'official-address-location':kind);
      if (event.routeKey === 'GET /api/v1/buildings/{buildingId}/records/{kind}') {
        const previous = await store.get(record);
        if (!previous) return error(404,'RECORD_NOT_FOUND');
        const {revision, updated_at, schemaVersion, payload} = previous;
        return reply(200,{revision,updated_at,schemaVersion,...(kind==='facility-reports'?reportView(payload,profile,claims):{payload})});
      }
      if (event.routeKey !== 'PUT /api/v1/buildings/{buildingId}/records/{kind}') return error(404,'NOT_FOUND');
      const body = decodeBody(event);
      if (!body || !idIsValid(body.requestId) || !Number.isSafeInteger(body.baseRevision) ||
          body.baseRevision < 0 || body.baseRevision >= Number.MAX_SAFE_INTEGER ||
          !Number.isSafeInteger(body.schemaVersion) || body.schemaVersion < 1 ||
          !body.payload || typeof body.payload !== 'object') return error(400,'INVALID_SYNC_REQUEST');
      if (body.requestId.length > 120 || Buffer.byteLength(JSON.stringify(body.payload)) > 350000) return error(413,'PAYLOAD_TOO_LARGE');
      if(kind==='portal-summary'&&Object.hasOwn(body.payload,'service_mask')&&serviceMask(body.payload.service_mask)===null)return error(400,'INVALID_SERVICE_MASK');
      const address=kind==='portal-address'?addressInput(body.payload):null;
      if(kind==='portal-address'&&(!address||body.schemaVersion!==1))return error(400,'INVALID_ADDRESS');
      const receipt = key(record.pk, 'REQUEST#' + kind + '#' + body.requestId);
      const digest = createHash('sha256').update(JSON.stringify([body.baseRevision,body.schemaVersion,body.payload])).digest('hex');
      const updated_at = now();
      const revision = body.baseRevision + 1;
      const ack = {revision,updated_at};
      const retryAck = previous => previous?.actor === claims.sub && previous?.digest === digest ? reply(200,previous.ack) : error(409,'REVISION_CONFLICT');
      const prior = await store.get(receipt);
      if (prior) return retryAck(prior);
      let payload=body.payload;
      if(kind==='facility-reports'){
        const previous=await store.get(record);
        if((previous?.revision||0)!==body.baseRevision)return error(409,'REVISION_CONFLICT');
        if(body.schemaVersion!==1)return error(400,'INVALID_SYNC_REQUEST');
        payload=reportUpdate(previous?.payload,payload,profile,claims,updated_at);
        if(!payload)return error(403,'FORBIDDEN');
        if(Buffer.byteLength(JSON.stringify(payload))>350000)return error(413,'PAYLOAD_TOO_LARGE');
        const oldPosts=new Map((previous?.payload?.posts||[]).map(p=>[p.id,p]));
        for(const p of payload.posts){
          const added=(p.photos||[]).filter(pid=>!oldPosts.get(p.id)?.photos?.includes(pid));
          if(added.length){
            if(!media)return error(503,'MEDIA_NOT_CONFIGURED');
            if(!reportOwn(p,profile,claims))return error(403,'FORBIDDEN');
            try{await media.finalize(claims.sub,id,p.id,added);}catch{return error(400,'INVALID_PHOTO');}
          }
        }
      }
      if(kind==='portal-address'){
        const previous=await store.get(record);
        if((previous?.revision||0)!==body.baseRevision)return error(409,'REVISION_CONFLICT');
        payload=previous?.payload?.status==='resolved'&&JSON.stringify(previous.payload.address)===JSON.stringify(address)?previous.payload:await resolveAddress(address);
        ack.locationStatus=payload.status;
      }
      const item = {...record,revision,updated_at,schemaVersion:body.schemaVersion,payload};
      const marker = {...receipt,actor:claims.sub,digest,ack,expires_at:Math.floor(Date.parse(updated_at)/1000)+86400};
      const guard=kind==='work-calendar'?recordKey(id,'schedule-mode'):null;
      if(guard&&await store.get(guard))return error(409,'REVISION_CONFLICT');
      if (await store.write(item,marker,body.baseRevision,guard)) return reply(200,ack);
      return retryAck(await store.get(receipt));
    } catch {
      return error(503,'AUTH_STORAGE_UNAVAILABLE');
    }
  };
}

module.exports = {createHandler, createMedia, cmsWebp, cmsSanitizeReportWebp, mediaSign, webpSize, photoKey, canAccess, createSessionService, createMembers, createAddressResolver, createAddressSearch, addressInput};

let handler;
module.exports.handler = async event => {
  if (!handler) {
    const {DynamoDBClient, GetItemCommand, QueryCommand, PutItemCommand, TransactWriteItemsCommand} = require('@aws-sdk/client-dynamodb');
    const client = new DynamoDBClient({});
    const TableName = process.env.PORTAL_TABLE;
    const marshall = item => {
      const {pk,sk,revision,expires_at,...data} = item;
      return {pk:{S:pk},sk:{S:sk},data:{S:JSON.stringify(data)},
        ...(revision === undefined ? {} : {revision:{N:String(revision)}}),
        ...(expires_at === undefined ? {} : {expires_at:{N:String(expires_at)}})};
    };
    const unmarshal = i => i && {...JSON.parse(i.data.S), ...(i.revision ? {revision:Number(i.revision.N)} : {}), ...(i.expires_at ? {expires_at:Number(i.expires_at.N)} : {})};
    const store = {
      async get(k) {
        const {Item} = await client.send(new GetItemCommand({TableName,Key:{pk:{S:k.pk},sk:{S:k.sk}},ConsistentRead:true}));
        return unmarshal(Item);
      },
      async put(item){
        await client.send(new PutItemCommand({TableName,Item:marshall(item)}));
      },
      async setCutoff(item){
        try{await client.send(new PutItemCommand({TableName,Item:marshall(item),ConditionExpression:'attribute_not_exists(revision) OR revision < :cutoff',ExpressionAttributeValues:{':cutoff':{N:String(item.revision)}}}));}
        catch(err){if(err.name!=='ConditionalCheckFailedException')throw err;}
      },
      async insertOnce(item){
        try{await client.send(new PutItemCommand({TableName,Item:marshall(item),ConditionExpression:'attribute_not_exists(pk)'}));return true;}
        catch(err){if(err.name==='ConditionalCheckFailedException')return false;throw err;}
      },
      async markActive(sub,timestamp){
        await this.insertOnce({pk:'OPS#ACTIVE_META',sk:'start',started:dayKst(timestamp)});
        await this.insertOnce({pk:'OPS#ACTIVE#'+dayKst(timestamp),sk:createHash('sha256').update(sub).digest('hex'),expires_at:Math.floor(Date.parse(timestamp)/1000)+32*86400});
      },
      async count(pk){
        let total=0,last;
        do{const r=await client.send(new QueryCommand({TableName,KeyConditionExpression:'pk = :pk',ExpressionAttributeValues:{':pk':{S:pk}},Select:'COUNT',...(last?{ExclusiveStartKey:last}:{})}));total+=r.Count||0;last=r.LastEvaluatedKey;}while(last);
        return total;
      },
      async constructionPage(pk,after){
        const response=await client.send(new QueryCommand({TableName,KeyConditionExpression:'pk = :pk',ExpressionAttributeValues:{':pk':{S:pk}},ConsistentRead:true,Limit:50,...(after?{ExclusiveStartKey:{pk:{S:pk},sk:{S:after}}}:{})}));
        return {items:(response.Items||[]).map(unmarshal),next:response.LastEvaluatedKey?.sk.S};
      },
      async buildings(after) {
        const response = await client.send(new QueryCommand({
          TableName, KeyConditionExpression:'pk = :pk', ExpressionAttributeValues:{':pk':{S:'BUILDING'}},
          ConsistentRead:true, Limit:100,
          ...(after ? {ExclusiveStartKey:{pk:{S:'BUILDING'},sk:{S:after}}} : {})
        }));
        return {items:(response.Items || []).map(unmarshal),next:response.LastEvaluatedKey?.sk.S};
      },
      async writeSchedule(entries,receipt,checks){
        const condition=revision=>revision===0?{ConditionExpression:'attribute_not_exists(pk)'}:{ConditionExpression:'revision = :previous',ExpressionAttributeValues:{':previous':{N:String(revision)}}};
        try{
          await client.send(new TransactWriteItemsCommand({TransactItems:[
            ...entries.map(({item,previous})=>({Put:{TableName,Item:marshall(item),...condition(previous)}})),
            ...checks.map(({key,revision})=>({ConditionCheck:{TableName,Key:{pk:{S:key.pk},sk:{S:key.sk}},...condition(revision)}})),
            {Put:{TableName,Item:marshall(receipt),ConditionExpression:'attribute_not_exists(pk)'}}
          ]}));
          return true;
        }catch(err){if(err.name==='TransactionCanceledException'&&err.CancellationReasons?.some(x=>x.Code==='ConditionalCheckFailed'))return false;throw err;}
      },
      async write(item,receipt,previous,guard=null) {
        try {
          await client.send(new TransactWriteItemsCommand({TransactItems:[
            {Put:{TableName,Item:marshall(item),
              ...(previous === 0 ? {ConditionExpression:'attribute_not_exists(pk)'} :
                {ConditionExpression:'revision = :previous',ExpressionAttributeValues:{':previous':{N:String(previous)}}})}},
            {Put:{TableName,Item:marshall(receipt),ConditionExpression:'attribute_not_exists(pk)'}},
            ...(guard?[{ConditionCheck:{TableName,Key:{pk:{S:guard.pk},sk:{S:guard.sk}},ConditionExpression:'attribute_not_exists(pk)'}}]:[])
          ]}));
          return true;
        } catch (err) {
          if (err.name === 'TransactionCanceledException' &&
              err.CancellationReasons?.some(reason => reason.Code === 'ConditionalCheckFailed')) return false;
          throw err;
        }
      }
    };
    const now=()=>new Date().toISOString();
    const s3Commands=require('@aws-sdk/client-s3');
    const media=createMedia(process.env.PORTAL_MEDIA_BUCKET,process.env.AWS_REGION,()=>({access:process.env.AWS_ACCESS_KEY_ID,secret:process.env.AWS_SECRET_ACCESS_KEY,token:process.env.AWS_SESSION_TOKEN}),new s3Commands.S3Client({}),s3Commands);
    handler=createHandler(store,now,createOperations(store,now),createSessionService(store,now,refresh=>refreshEndpoint(refresh),refresh=>refreshEndpoint(refresh,'revoke')),createMembers(store,now,memberDirectory()),createAddressResolver({searchKey:process.env.JUSO_SEARCH_KEY,coordinateKey:process.env.JUSO_COORD_KEY}),createAddressSearch({searchKey:process.env.JUSO_SEARCH_KEY}),media);
  }
  return handler(event);
};

