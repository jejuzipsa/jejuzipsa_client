import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import portal from '../backend/portal.cjs';
const {createHandler}=portal;
const content=()=>Object.fromEntries(['home','trust','cleaning','facility'].map(key=>[key,{title:key,headline:'제주집사',description:'설명'}]));
const adminRoute='/api/session/homepage-cms', publicRoute='/api/session/homepage-content';
function fixture(){
 const items=new Map(),images=new Map(),reportImages=new Map(),id=({pk,sk})=>pk+'/'+sk;
 for(const [sub,role,active] of [['root','site_admin',true],['staff','company_admin',true],['owner','owner',true],['deputy','sub_admin',true],['disabled','site_admin',false]])items.set('ACCOUNT/'+sub,{role,active});
 const store={
  get:k=>structuredClone(items.get(id(k))),
  async insertOnce(item){if(items.has(id(item)))return false;items.set(id(item),structuredClone(item));return true;},
  async writeSchedule(entries,receipt,checks){
   if(items.has(id(receipt))||entries.some(e=>(items.get(id(e.item))?.revision??0)!==e.previous)||checks.some(e=>(items.get(id(e.key))?.revision??0)!==e.revision))return false;
   for(const {item} of entries)items.set(id(item),structuredClone(item));
   items.set(id(receipt),structuredClone(receipt));return true;
  }
 };
 const handler=createHandler(store,()=> '2026-12-25T15:35:00Z',null,null,null,undefined,undefined,{cmsUpload:async(id,bytes)=>images.set(id,bytes),cmsRead:async id=>images.get(id),cmsReportImage:async(b,p,id)=>reportImages.get(b+"/"+p+"/"+id)});
 async function call(route,sub,body,origin='https://jejuzipsa.kr',token_use='access',extra={}){
  const r=await handler({routeKey:route,...extra,headers:{origin},body:JSON.stringify(body),requestContext:sub?{authorizer:{jwt:{claims:{sub,token_use,auth_time:100}}}}:{}});
  assert.equal(r.headers['cache-control'],'no-store');
  return [r.statusCode,r.isBase64Encoded?Buffer.from(r.body,'base64'):JSON.parse(r.body)];
 }
 return {call,items,images,reportImages};
}
const get=(f,sub='root')=>f.call('GET '+adminRoute,sub);
const read=f=>f.call('GET '+publicRoute);
const post=(f,body,sub='root',origin)=>f.call('POST '+adminRoute,sub,body,origin);
const save=(expectedVersion=0,draftRevision=0,c=content())=>({action:'save-draft',expectedVersion,draftRevision,content:c});
const publish=(expectedVersion=0,draftRevision=1)=>({action:'publish',expectedVersion,draftRevision,confirm:true});
test('actual AWS handler blocks unauthorized and revoked CMS requests',async()=>{
 const f=fixture();
 for(const sub of ['staff','owner','deputy','disabled','unknown']){
  assert.equal((await get(f,sub))[0],403);
  assert.equal((await post(f,save(),sub))[0],403);
 }
 assert.equal((await f.call('GET '+adminRoute))[0],401);
 assert.equal((await f.call('GET '+adminRoute,'root',undefined,undefined,'id'))[0],401);
 assert.equal((await post(f,save(),'root','https://untrusted.example'))[0],403);
 f.items.set('AUTH/GLOBAL_CUTOFF',{revision:100});
 assert.equal((await get(f))[0],401);
 assert.equal((await post(f,save()))[0],401);
 assert.deepEqual(await read(f),[200,{version:0,content:null}]);
});
test('drafts are not public; publication and restore advance immutable versions',async()=>{
 const f=fixture();
 assert.equal((await post(f,save()))[0],200);
 assert.deepEqual(await read(f),[200,{version:0,content:null}]);
 assert.equal((await get(f))[1].draft.revision,1);
 assert.equal((await post(f,{...publish(),confirm:false}))[0],400);
 assert.equal((await post(f,publish()))[0],200);
 const c=content();c.home.title='새 제목';
 assert.equal((await post(f,save(1,1,c)))[0],200);
 assert.equal((await read(f))[1].content.home.title,'home');
 assert.equal((await post(f,publish(1,2)))[0],200);
 assert.equal((await read(f))[1].content.home.title,'새 제목');
 assert.equal((await post(f,{action:'restore',version:1,expectedVersion:2,confirm:true}))[0],200);
 assert.deepEqual(await read(f),[200,{version:3,content:content()}]);
 assert.equal(f.items.get('CMS#HOMEPAGE/VERSION#1').content.home.title,'home');
 assert.equal(f.items.get('CMS#HOMEPAGE/VERSION#2').content.home.title,'새 제목');
 assert.equal(f.items.get('CMS#HOMEPAGE/VERSION#3').restoredFrom,1);
 assert.equal(f.items.get('CMS#HOMEPAGE/VERSION#3').actor,'root');
 assert.equal((await get(f))[1].draft.content.home.title,'새 제목');
});
test('concurrent draft saves and publications reject stale revisions',async()=>{
 const f=fixture();
 const a=await Promise.all([post(f,save()),post(f,save())]);
 assert.deepEqual(a.map(r=>r[0]).sort(),[200,409]);
 const b=await Promise.all([post(f,publish()),post(f,publish())]);
 assert.deepEqual(b.map(r=>r[0]).sort(),[200,409]);
 assert.equal((await post(f,save(0,1)))[0],409);
 assert.equal((await post(f,publish(1,2)))[0],409);
 assert.equal((await read(f))[1].version,1);
});
test('malformed content and unsupported actions do not mutate storage',async()=>{
 const f=fixture(),c=content();c.home.html='<script>';
 assert.equal((await post(f,save(0,0,c)))[0],400);
 assert.equal((await post(f,{...save(),expectedVersion:'0'}))[0],400);
 assert.equal((await post(f,{action:'unknown',expectedVersion:0,confirm:true}))[0],400);
 assert.equal((await post(f,{action:'restore',version:0,expectedVersion:0,confirm:true}))[0],400);
 assert.equal([...f.items.keys()].filter(k=>k.startsWith('CMS#')).length,0);
});
test('CloudFormation routes preserve JWT for admin and public projection is read-only',async()=>{
 const j=JSON.parse(await readFile(new URL('../infrastructure/backend.json',import.meta.url)));
 for(const name of ['HomepageCmsRead','HomepageCmsWrite']){
  const p=j.Resources[name].Properties;
  assert.equal(p.AuthorizationType,'JWT');assert.deepEqual(p.AuthorizationScopes,['aws.cognito.signin.user.admin']);
 }
 assert.equal(j.Resources.HomepageContent.Properties.RouteKey,'GET '+publicRoute);
 assert.equal(j.Resources.HomepageContent.Properties.AuthorizationType,'NONE');
});

const catalogFixture=()=>[['common-regular',9],['common-special',11],['exterior',12],['room',14]].flatMap(([g,n])=>Array.from({length:n},(_,i)=>({id:g+'-'+String(i+1).padStart(2,'0'),name:'검수용 청소 '+(i+1),summary:'설명',note:'범위',oneTime:null,regular:null})));
test('catalog 46 stable IDs, explicit null prices, draft isolation, publish and restore',async()=>{
 const f=fixture(),c=content();c.catalog=catalogFixture();
 assert.equal((await post(f,save(0,0,c)))[0],200);
 assert.equal((await post(f,publish()))[0],200);
 const changed=structuredClone(c);changed.catalog[0].oneTime=25000;changed.catalog[0].regular=0;changed.catalog[0].name='변경 항목';
 assert.equal((await post(f,save(1,1,changed)))[0],200);
 assert.equal((await read(f))[1].content.catalog[0].oneTime,null);
 assert.equal((await post(f,publish(1,2)))[0],200);
 const published=(await read(f))[1].content.catalog;
 assert.equal(published.length,46);assert.equal(published[0].oneTime,25000);assert.equal(published[0].regular,0);assert.deepEqual(published.slice(1),c.catalog.slice(1));
 // Older clients sending only text cannot erase the saved catalog.
 assert.equal((await post(f,save(2,2,content())))[1].content.catalog[0].oneTime,25000);
 assert.equal((await post(f,{action:'restore',version:1,expectedVersion:2,confirm:true}))[0],200);
 assert.deepEqual((await read(f))[1].content.catalog,c.catalog);
});
test('catalog rejects missing, reordered, duplicated IDs, unknown fields and invalid prices',async()=>{
 const f=fixture();
 for(const mutate of [
  r=>r.pop(),r=>r.reverse(),r=>{r[1].id=r[0].id;},r=>{r[0].id='unknown';},r=>{r[0].oneTime=-1;},r=>{r[0].oneTime='25000';},r=>{r[0].regular=1.5;},r=>{r[0].regular=1000000001;},r=>{r[0].name=' ';},r=>{r[0].summary='x'.repeat(501);},r=>{r[0].internalCost=100;},r=>{delete r[0].regular;}
 ]){
  const c=content();c.catalog=catalogFixture();mutate(c.catalog);
  assert.equal((await post(f,save(0,0,c)))[0],400);
 }
 assert.equal([...f.items.keys()].filter(k=>k.startsWith('CMS#')).length,0);
});
test('restoring a legacy text-only publication returns the approved static catalog fallback',async()=>{
 const f=fixture();
 assert.equal((await post(f,save()))[0],200);assert.equal((await post(f,publish()))[0],200);
 const c=content();c.catalog=catalogFixture();c.catalog[0].oneTime=123;
 assert.equal((await post(f,save(1,1,c)))[0],200);assert.equal((await post(f,publish(1,2)))[0],200);
 assert.equal((await post(f,{action:'restore',version:1,expectedVersion:2,confirm:true}))[0],200);
 assert.equal(Object.hasOwn((await read(f))[1].content,'catalog'),false);
});

test('media upload, draft privacy, atomic publication, legacy save and restoration',async()=>{
 const f=fixture(),bytes=await readFile(new URL('../public/test-page-cleaning.webp',import.meta.url));
 const upload={action:'upload-image',approved:true,image:bytes.toString('base64')};
 assert.equal(portal.cmsWebp(bytes),true);
 assert.equal((await post(f,upload,'owner'))[0],403);
 assert.equal((await post(f,{...upload,approved:false}))[0],400);
 assert.equal((await post(f,{...upload,image:Buffer.from('not webp').toString('base64')}))[0],400);
 assert.equal((await post(f,save()))[0],200);assert.equal((await post(f,publish()))[0],200);
 const [status,asset]=await post(f,upload);assert.equal(status,201);
 const id=asset.id,fetchImage=()=>f.call('GET /api/session/homepage-media/{id}',undefined,undefined,undefined,undefined,{pathParameters:{id}});
 assert.equal((await fetchImage())[0],404);
 assert.equal((await f.call('GET '+adminRoute,'owner',undefined,undefined,undefined,{queryStringParameters:{image:id}}))[0],403);
 assert.equal((await f.call('GET '+adminRoute,'root',undefined,undefined,undefined,{queryStringParameters:{image:id}}))[1].image,upload.image);
 const c=content();c.media=Object.fromEntries(Object.keys(c).map(p=>[p,{hero:null,sections:[]}]));
 c.media.cleaning.sections=[{id:'a'.repeat(32),type:'photo',title:'검수',caption:'',asset:'b'.repeat(32)}];
 assert.equal((await post(f,save(1,1,c)))[0],400);
 c.media.cleaning.sections[0].asset=id;c.media.home.hero=id;
 c.media.cleaning.sections.push({id:'c'.repeat(32),type:'video',title:'영상',caption:'',asset:'AbCdEfGhIjK'});
 assert.equal((await post(f,save(1,1,c)))[0],200);assert.equal((await fetchImage())[0],404);
 assert.equal((await post(f,save(1,2,content())))[1].content.media.home.hero,id);
 assert.equal((await post(f,publish(1,3)))[0],200);
 assert.deepEqual(await fetchImage(),[200,bytes]);
 assert.equal((await read(f))[1].content.media.cleaning.sections.length,2);
 assert.equal((await post(f,{action:'restore',version:1,expectedVersion:2,confirm:true}))[0],200);
 assert.equal((await fetchImage())[0],404);assert.equal(Object.hasOwn((await read(f))[1].content,'media'),false);
});
test('WebP envelope rejects truncation, unknown metadata and oversized dimensions',async()=>{
 const bytes=await readFile(new URL('../public/test-page-cleaning.webp',import.meta.url));
 assert.equal(portal.cmsWebp(bytes.subarray(0,-1)),false);
 const metadata=Buffer.concat([bytes,Buffer.from('EXIF'),Buffer.from([2,0,0,0,1,2])]);metadata.writeUInt32LE(metadata.length-8,4);
 assert.equal(portal.cmsWebp(metadata),false);
 const oversized=Buffer.from(bytes),offset=oversized.indexOf('VP8 ');assert.ok(offset>=0);oversized.writeUInt16LE(2049,offset+14);
 assert.equal(portal.cmsWebp(oversized),false);
});

test('explicit site admin report image import stays private until publication; source audit never public',async()=>{
 const f=fixture(),bytes=await readFile(new URL('../public/test-page-cleaning.webp',import.meta.url)),source='a'.repeat(32);
 const input={action:'import-report-image',approved:true,buildingId:'site1',postId:'job1',photoId:source,reportRevision:2};
 f.items.set('BUILDING/site1',{id:'site1',company_id:'c1'});
 const record={revision:2,payload:{posts:[{id:'job1',photos:[source],title:'PRIVATE TITLE',body:'PRIVATE BODY',writer:'PRIVATE WRITER'}]}};
 f.items.set('BUILDING#site1/RECORD#facility-reports',record);f.reportImages.set('site1/job1/'+source,bytes);
 for(const sub of ['staff','owner','deputy','disabled'])assert.equal((await post(f,input,sub))[0],403);
 assert.equal((await post(f,input,'root','https://untrusted.example'))[0],403);
 assert.equal((await post(f,{...input,approved:false}))[0],400);
 assert.equal((await post(f,{...input,buildingId:'missing'}))[0],404);
 assert.equal((await post(f,{...input,postId:'missing'}))[0],404);
 assert.equal((await post(f,{...input,photoId:'b'.repeat(32)}))[0],404);
 assert.equal((await post(f,{...input,reportRevision:1}))[0],409);
 assert.equal((await post(f,{...input,url:'https://untrusted.example'}))[0],400);
 assert.equal(f.images.size,0);
 const [code,created]=await post(f,input);assert.equal(code,201);assert.notEqual(created.id,source);
 const id=created.id,fetchImage=()=>f.call('GET /api/session/homepage-media/{id}',undefined,undefined,undefined,undefined,{pathParameters:{id}});
 assert.deepEqual(Object.keys(created),['id']);assert.deepEqual(f.images.get(id),bytes);
 assert.deepEqual(f.items.get('CMS#HOMEPAGE/ASSET#'+id).source,{buildingId:'site1',postId:'job1',photoId:source,reportRevision:2});
 assert.equal((await fetchImage())[0],404);assert.equal((await read(f))[1].content,null);
 const c=content();c.media=Object.fromEntries(Object.keys(c).map(p=>[p,{hero:null,sections:[]}]));
 c.media.facility.sections=[{id:'c'.repeat(32),type:'photo',title:'작업 전',caption:'공개 설명',asset:id}];
 assert.equal((await post(f,save(0,0,c)))[0],200);assert.equal((await fetchImage())[0],404);
 assert.equal((await post(f,publish()))[0],200);assert.deepEqual(await fetchImage(),[200,bytes]);
 const result=JSON.stringify((await read(f))[1]);for(const secret of ['site1','job1',source,'PRIVATE','reportRevision'])assert.equal(result.includes(secret),false);
 assert.deepEqual(f.items.get('BUILDING#site1/RECORD#facility-reports'),record);
 // Removing a photo from the source does not modify the explicitly approved copy.
 f.items.set('BUILDING#site1/RECORD#facility-reports',{revision:3,payload:{posts:[]}});
 assert.equal((await post(f,input))[0],404);assert.equal((await fetchImage())[0],200);
 c.media.facility.sections=[];assert.equal((await post(f,save(1,1,c)))[0],200);assert.equal((await post(f,publish(1,2)))[0],200);assert.equal((await fetchImage())[0],404);
});
test('private report copy reads only the selected full object and strips metadata before independent upload',async()=>{
 const bytes=await readFile(new URL('../public/test-page-cleaning.webp',import.meta.url));
 const meta=Buffer.concat([bytes,Buffer.from('EXIF'),Buffer.from([4,0,0,0,1,2,3,4])]);meta.writeUInt32LE(meta.length-8,4);
 assert.equal(portal.cmsWebp(meta),false);assert.deepEqual(portal.cmsSanitizeReportWebp(meta),bytes);assert.equal(portal.cmsSanitizeReportWebp(meta.subarray(0,-1)),null);
 const calls=[];class GetObjectCommand{constructor(input){this.input=input;}}class PutObjectCommand{constructor(input){this.input=input;}}
 const client={async send(command){calls.push(command.input);return {ContentType:'image/webp',ContentLength:meta.length,Body:{transformToByteArray:async()=>meta}};}};
 const media=portal.createMedia('fixture-bucket','ap-southeast-2',()=>({}),client,{GetObjectCommand,PutObjectCommand});
 const source='a'.repeat(32),id='b'.repeat(32);const copied=await media.cmsReportImage('site1','job1',source);assert.deepEqual(copied,bytes);
 await media.cmsUpload(id,copied);assert.deepEqual(calls.map(c=>c.Key),['buildings/site1/reports/job1/'+source+'/full.webp','homepage-media/'+id+'.webp']);
 assert.equal(calls[1].IfNoneMatch,'*');assert.equal(calls[1].CacheControl,'private, no-store');assert.equal(await media.cmsReportImage('../private','job1',source),null);
});

test('extended cleaning catalog preserves original rows, supports additions, hides from public projection and restores old versions',async()=>{
 const f=fixture(),c=content();c.catalog=catalogFixture();
 assert.equal((await post(f,save(0,0,c)))[0],200);
 assert.equal((await post(f,publish()))[0],200);
 const extended=structuredClone(c);extended.catalog=extended.catalog.map(row=>({...row,hidden:false}));
 const id=extended.catalog[0].id,newId='common-regular-new-'+'f'.repeat(32);
 extended.catalog[0].hidden=true;extended.catalog[0].name='비공개 항목';
 extended.catalog.splice(1,0,{id:newId,name:'새 항목',summary:'설명',note:'',oneTime:12000,regular:null,hidden:false});
 [extended.catalog[1],extended.catalog[2]]=[extended.catalog[2],extended.catalog[1]];
 assert.equal((await post(f,save(1,1,extended)))[0],200);
 assert.deepEqual((await read(f))[1].content.catalog,c.catalog);
 assert.equal((await post(f,publish(1,2)))[0],200);
 const publicRows=(await read(f))[1].content.catalog;
 assert.equal(publicRows.length,46);assert.equal(publicRows[0].id,c.catalog[1].id);assert.equal(publicRows[1].id,newId);
 assert.ok(!publicRows.some(row=>row.id===id||Object.hasOwn(row,'hidden')||row.name==='비공개 항목'));
 const admin=(await get(f))[1];assert.deepEqual(admin.published.content.catalog,extended.catalog);
 assert.deepEqual(admin.draft.content.catalog,extended.catalog);
 assert.equal((await post(f,save(2,2,c)))[0],409); // old client cannot discard extensions
 const missing=structuredClone(extended);missing.catalog.splice(missing.catalog.findIndex(r=>r.id===newId),1);
 assert.equal((await post(f,save(2,2,missing)))[0],409);
 const visible=structuredClone(extended);visible.catalog[0].hidden=false;
 assert.equal((await post(f,save(2,2,visible)))[0],200);assert.equal((await post(f,publish(2,3)))[0],200);
 assert.equal((await read(f))[1].content.catalog.length,47);
 assert.equal((await post(f,{action:'restore',version:1,expectedVersion:3,confirm:true}))[0],200);
 assert.deepEqual((await read(f))[1].content.catalog,c.catalog);
 assert.equal((await post(f,{action:'restore',version:2,expectedVersion:4,confirm:true}))[0],200);
 assert.deepEqual((await read(f))[1].content.catalog,publicRows);
 assert.equal((await get(f))[1].published.content.catalog.length,47);
});

test('extended catalog validates immutable baseline IDs, new group IDs and boolean visibility, all-hidden is valid',async()=>{
 const f=fixture();
 const make=()=>{const c=content();c.catalog=catalogFixture().map(row=>({...row,hidden:true}));return c;};
 for(const mutate of [
  r=>r.pop(),r=>{r[1].id=r[0].id;},r=>{r[0].hidden='true';},r=>{delete r[0].hidden;},
  r=>{r.push({...r[0],id:'unknown-new-'+'c'.repeat(32)});},
  r=>{r[0].id='room-new-'+'c'.repeat(32);},r=>{r[0].internalCost=1;}
 ]){const c=make();mutate(c.catalog);assert.equal((await post(f,save(0,0,c)))[0],400);}
 const c=make();assert.equal((await post(f,save(0,0,c)))[0],200);
 assert.equal((await post(f,publish()))[0],200);assert.deepEqual((await read(f))[1].content.catalog,[]);
 assert.equal((await get(f))[1].published.content.catalog.length,46);
});

test('card image settings and category order publish atomically, hidden photos stay private',async()=>{
 const f=fixture(),c=content();c.catalog=catalogFixture().map(r=>({...r,hidden:false}));
 const one='1'.repeat(32),two='2'.repeat(32),three='3'.repeat(32);
 for(const id of [one,two,three])f.items.set('CMS#HOMEPAGE/ASSET#'+id,{id,kind:'homepage-image'});
 c.cards={order:['room','exterior','common-regular','common-special'],services:{cleaning:{asset:one,x:20,y:80,flip:true}},items:{[c.catalog[0].id]:{asset:two,x:50,y:50,flip:false},[c.catalog[1].id]:{asset:three,x:50,y:50,flip:false}}};
 c.catalog[1].hidden=true;
 const invalid=structuredClone(c);invalid.cards.order[0]='exterior';assert.equal((await post(f,save(0,0,invalid)))[0],400);
 const unknown=structuredClone(c);unknown.cards.items.invalid={asset:one,x:50,y:50,flip:false};assert.equal((await post(f,save(0,0,unknown)))[0],400);
 const badAsset=structuredClone(c);badAsset.cards.services.cleaning.asset='4'.repeat(32);assert.equal((await post(f,save(0,0,badAsset)))[0],400);
 assert.equal((await post(f,save(0,0,c)))[0],200);assert.equal((await read(f))[1].content,null);
 assert.equal((await post(f,publish()))[0],200);
 const published=(await read(f))[1].content;assert.deepEqual(published.cards.order,c.cards.order);assert.deepEqual(published.cards.services,c.cards.services);assert.equal(published.cards.items[c.catalog[0].id].asset,two);assert.equal(published.cards.items[c.catalog[1].id],undefined);
 assert.equal((await f.call('GET /api/session/homepage-media/{id}',undefined,undefined,undefined,undefined,{pathParameters:{id:three}}))[0],404);
 const legacy=structuredClone(c);delete legacy.cards;assert.deepEqual((await post(f,save(1,1,legacy)))[1].content.cards,c.cards);
});

test('editable category copy preserves stable IDs, drafts, old clients and history',async()=>{
 const f=fixture(),c=content();c.catalog=catalogFixture();
 assert.equal((await post(f,save(0,0,c)))[0],200);assert.equal((await post(f,publish()))[0],200);
 const next=structuredClone(c);
 next.groupText=Object.fromEntries(['common-regular','common-special','exterior','room'].map(id=>[id,{name:id,description:''}]));
 next.groupText.room={name:'주택 맞춤 청소',description:'생활 공간에 맞춘 청소 <텍스트>'};
 for(const mutate of [
  t=>{delete t.room;},t=>{t.unknown=t.room;},t=>{t.room.name=' ';},t=>{t.room.name='가'.repeat(61);},t=>{t.room.description='가'.repeat(501);},t=>{t.room.html='<script>';},t=>{t.room.description=5;}
 ]){const invalid=structuredClone(next);mutate(invalid.groupText);assert.equal((await post(f,save(1,1,invalid)))[0],400);}
 assert.equal((await post(f,save(1,1,next)))[0],200);assert.equal((await read(f))[1].content.groupText,undefined);
 assert.deepEqual((await get(f))[1].draft.content.groupText,next.groupText);
 assert.equal((await post(f,publish(1,2)))[0],200);assert.deepEqual((await read(f))[1].content.groupText,next.groupText);
 assert.deepEqual((await read(f))[1].content.catalog,c.catalog);
 assert.deepEqual((await post(f,save(2,2,c)))[1].content.groupText,next.groupText);
 assert.equal((await post(f,{action:'restore',version:1,expectedVersion:2,confirm:true}))[0],200);
 assert.equal((await read(f))[1].content.groupText,undefined);
 assert.deepEqual((await post(f,{action:'restore',version:2,expectedVersion:3,confirm:true}))[1].content.groupText,next.groupText);
});

test('portrait hero asset is validated, stays private until publish and survives older editor saves',async()=>{
 const f=fixture(),bytes=await readFile(new URL('../public/test-page-cleaning.webp',import.meta.url));
 const [status,asset]=await post(f,{action:'upload-image',approved:true,image:bytes.toString('base64')});assert.equal(status,201);
 const id=asset.id,fetchImage=()=>f.call('GET /api/session/homepage-media/{id}',undefined,undefined,undefined,undefined,{pathParameters:{id}});
 const c=content();c.media=Object.fromEntries(Object.keys(c).map(p=>[p,{hero:null,sections:[]}]));
 c.media.cleaning.heroPortrait='b'.repeat(32);assert.equal((await post(f,save(0,0,c)))[0],400);
 c.media.cleaning.heroPortrait=id;c.media.cleaning.portraitPosition={x:101,y:50};assert.equal((await post(f,save(0,0,c)))[0],400);
 c.media.cleaning.portraitPosition={x:55,y:65};c.media.cleaning.heroPosition={x:25,y:80};
 assert.equal((await post(f,save(0,0,c)))[0],200);assert.equal((await fetchImage())[0],404);
 const old=structuredClone(c);delete old.media.cleaning.heroPortrait;delete old.media.cleaning.heroPosition;delete old.media.cleaning.portraitPosition;
 const [code,saved]=await post(f,save(0,1,old));assert.equal(code,200);assert.equal(saved.content.media.cleaning.heroPortrait,id);
 assert.equal((await post(f,publish(0,2)))[0],200);assert.deepEqual(await fetchImage(),[200,bytes]);
 assert.deepEqual((await read(f))[1].content.media.cleaning.portraitPosition,{x:55,y:65});
 c.media.cleaning.heroPortrait=null;c.media.cleaning.portraitPosition=null;
 assert.equal((await post(f,save(1,2,c)))[0],200);assert.equal((await post(f,publish(1,3)))[0],200);
 assert.equal((await fetchImage())[0],404);
});

test('explicit catalog deletion removes original and added rows, revokes image publication and restores immutable versions',async()=>{
 const f=fixture(),c=content();c.catalog=catalogFixture().map(r=>({...r,hidden:false}));
 const deleted=c.catalog[0].id,added='common-regular-new-'+'e'.repeat(32),asset='a'.repeat(32);
 c.catalog.push({...c.catalog[0],id:added,name:'추가 항목'});
 f.items.set('CMS#HOMEPAGE/ASSET#'+asset,{id:asset,kind:'homepage-image'});f.images.set(asset,Buffer.from('fixture'));
 c.cards={order:['common-regular','common-special','exterior','room'],services:{},items:{[deleted]:{asset,x:50,y:50,flip:false},[added]:{asset,x:50,y:50,flip:false}}};
 assert.equal((await post(f,save(0,0,c)))[0],200);assert.equal((await post(f,publish()))[0],200);
 const next=structuredClone(c);next.catalogMode='editable';next.catalog=next.catalog.filter(r=>![deleted,added].includes(r.id));delete next.cards.items[deleted];delete next.cards.items[added];
 const accidental=structuredClone(next);delete accidental.catalogMode;assert.equal((await post(f,save(1,1,accidental)))[0],400);
 const dangling=structuredClone(next);dangling.cards.items[deleted]=c.cards.items[deleted];assert.equal((await post(f,save(1,1,dangling)))[0],400);
 assert.equal((await post(f,save(1,1,next),'staff'))[0],403);
 assert.equal((await post(f,save(1,1,next)))[0],200);
 assert.ok((await read(f))[1].content.catalog.some(r=>r.id===deleted));
 assert.equal((await post(f,publish(1,2)))[0],200);
 const projected=(await read(f))[1].content;assert.equal(projected.catalog.length,45);assert.equal(projected.catalogMode,undefined);assert.ok(!projected.catalog.some(r=>[deleted,added].includes(r.id)));assert.deepEqual(projected.cards.items,{});
 assert.equal((await f.call('GET /api/session/homepage-media/{id}',undefined,undefined,undefined,undefined,{pathParameters:{id:asset}}))[0],404);assert.ok(f.images.has(asset));
 assert.equal((await post(f,save(2,2,c)))[0],409);
 const preserved=(await post(f,save(2,2,content())))[1].content;assert.equal(preserved.catalogMode,'editable');assert.deepEqual(preserved.catalog,next.catalog);
 const empty=structuredClone(preserved);empty.catalog=[];assert.equal((await post(f,save(2,3,empty)))[0],200);assert.equal((await post(f,publish(2,4)))[0],200);
 assert.deepEqual((await read(f))[1].content.catalog,[]);
 assert.equal((await post(f,{action:'restore',version:1,expectedVersion:3,confirm:true}))[0],200);
 assert.equal((await read(f))[1].content.catalog.length,47);assert.equal((await read(f))[1].content.cards.items[deleted].asset,asset);
 assert.equal((await post(f,{action:'restore',version:2,expectedVersion:4,confirm:true}))[0],200);
 assert.equal((await read(f))[1].content.catalog.length,45);
});

test('optional per-pyeong price remains private until publication, survives old editor omission, and can reset',async()=>{
 const f=fixture(),c=content();c.catalog=catalogFixture();c.catalog[0].oneTime=12000;
 assert.equal((await post(f,save(0,0,c)))[0],200);assert.equal((await post(f,publish()))[0],200);
 const next=structuredClone(c);next.catalog[0].perPyeong=true;
 const invalid=structuredClone(next);invalid.catalog[0].perPyeong='true';assert.equal((await post(f,save(1,1,invalid)))[0],400);
 assert.equal((await post(f,save(1,1,next)))[0],200);
 assert.equal((await read(f))[1].content.catalog[0].perPyeong,undefined);
 assert.equal((await post(f,publish(1,2)))[0],200);
 assert.equal((await read(f))[1].content.catalog[0].perPyeong,true);
 assert.equal((await read(f))[1].content.catalog[0].oneTime,12000);
 assert.equal((await post(f,save(2,2,c)))[1].content.catalog[0].perPyeong,true);
 next.catalog[0].perPyeong=false;assert.equal((await post(f,save(2,3,next)))[0],200);
 assert.equal((await post(f,publish(2,4)))[0],200);
 assert.equal((await read(f))[1].content.catalog[0].perPyeong,false);
 assert.equal((await post(f,{action:'restore',version:2,expectedVersion:3,confirm:true}))[0],200);
 assert.equal((await read(f))[1].content.catalog[0].perPyeong,true);
});

test('pricing tiers survive old editors, publish only enabled prices and restore',async()=>{
 const f=fixture(),c=content();c.catalog=catalogFixture();c.catalog[0].oneTime=50000;c.catalog[0].regular=40000;
 assert.equal((await post(f,save(0,0,c)))[0],200);assert.equal((await post(f,publish()))[0],200);
 const next=structuredClone(c);next.catalog[0].priceOptions={
  contract:{enabled:true,label:'연간 정기계약',unit:'회당',condition:'1년 계약',amount:30000},
  oneTime:{enabled:false,label:'1회 청소',unit:'회당',condition:'비공개'},
  regular:{enabled:true,label:'정기 청소',unit:'회당',condition:''}
 };
 const invalid=structuredClone(next);invalid.catalog[0].priceOptions.contract.amount=-1;
 assert.equal((await post(f,save(1,1,invalid)))[0],400);
 assert.equal((await post(f,save(1,1,next)))[0],200);
 assert.equal((await read(f))[1].content.catalog[0].oneTime,50000);
 assert.equal((await post(f,publish(1,2)))[0],200);
 let row=(await read(f))[1].content.catalog[0];assert.equal(row.oneTime,null);assert.equal(row.priceOptions.oneTime.condition,'');assert.equal(row.priceOptions.contract.amount,30000);
 const saved=(await post(f,save(2,2,c)))[1].content.catalog[0];assert.equal(saved.oneTime,50000);assert.deepEqual(saved.priceOptions,next.catalog[0].priceOptions);
 assert.equal((await post(f,{action:'restore',version:1,expectedVersion:2,confirm:true}))[0],200);
 row=(await read(f))[1].content.catalog[0];assert.equal(row.oneTime,50000);assert.equal(row.priceOptions,undefined);
});
