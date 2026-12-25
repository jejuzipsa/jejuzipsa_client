import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import portal from '../backend/portal.cjs';
const {createHandler}=portal;
const content=()=>Object.fromEntries(['home','trust','cleaning','facility'].map(key=>[key,{title:key,headline:'제주집사',description:'설명'}]));
const adminRoute='/api/session/homepage-cms', publicRoute='/api/session/homepage-content';
function fixture(){
 const items=new Map(),images=new Map(),id=({pk,sk})=>pk+'/'+sk;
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
 const handler=createHandler(store,()=> '2026-12-25T15:35:00Z',null,null,null,undefined,undefined,{cmsUpload:async(id,bytes)=>images.set(id,bytes),cmsRead:async id=>images.get(id)});
 async function call(route,sub,body,origin='https://jejuzipsa.kr',token_use='access',extra={}){
  const r=await handler({routeKey:route,...extra,headers:{origin},body:JSON.stringify(body),requestContext:sub?{authorizer:{jwt:{claims:{sub,token_use,auth_time:100}}}}:{}});
  assert.equal(r.headers['cache-control'],'no-store');
  return [r.statusCode,r.isBase64Encoded?Buffer.from(r.body,'base64'):JSON.parse(r.body)];
 }
 return {call,items,images};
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
