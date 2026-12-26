import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import portal from '../backend/portal.cjs';
const route='/api/session/construction',cms='/api/session/homepage-cms';
function fixture(){
 const items=new Map(),images=new Map(),published=new Map(),id=k=>k.pk+'/'+k.sk;
 for(const [sub,profile] of Object.entries({root:{role:'site_admin'},boss:{role:'company_admin',companyIds:['company-a']},other:{role:'company_admin',companyIds:['company-b']},worker:{role:'sub_admin',parentSub:'boss'},unassigned:{role:'sub_admin',parentSub:'boss'},foreign:{role:'sub_admin',parentSub:'other'},owner:{role:'owner',parentSub:'boss'}}))items.set('ACCOUNT/'+sub,{active:true,...profile});
 const store={get:k=>structuredClone(items.get(id(k))),async constructionPage(pk,after){const rows=[...items.values()].filter(x=>x.pk===pk&&(!after||x.sk>after)).sort((a,b)=>a.sk.localeCompare(b.sk));return {items:rows.slice(0,50),next:rows.length>50?rows[49].sk:null};},async insertOnce(item){if(items.has(id(item)))return false;items.set(id(item),structuredClone(item));return true;},async writeSchedule(entries,audit,checks){if(items.has(id(audit))||entries.some(({item,previous})=>(items.get(id(item))?.revision||0)!==previous)||checks.some(c=>(items.get(id(c.key))?.revision||0)!==c.revision))return false;for(const {item} of entries)items.set(id(item),structuredClone(item));items.set(id(audit),structuredClone(audit));return true;}};
 const media={constructionUpload:async(s,l,p,bytes)=>images.set(s+'/'+l+'/'+p,bytes),constructionLinks:(s,l,photos)=>photos.map(p=>({...p,url:'private-fixture/'+s+'/'+l+'/'+p.id})),constructionImage:async(s,l,p)=>images.get(s+'/'+l+'/'+p),cmsUpload:async(id,b)=>published.set(id,b),cmsRead:async id=>published.get(id)};
 const handler=portal.createHandler(store,()=> '2026-12-26T09:00:00Z',null,null,null,async address=>({address,status:'resolved',source:'juso',e:900000,n:1500000}),undefined,media);
 async function call(sub,body,q={},path=route,origin='https://jejuzipsa.kr'){const r=await handler({routeKey:(body?'POST ':'GET ')+path,headers:{origin},body:JSON.stringify(body),queryStringParameters:q,requestContext:sub?{authorizer:{jwt:{claims:{sub,token_use:'access',auth_time:100}}}}:{}});return [r.statusCode,r.isBase64Encoded?Buffer.from(r.body,'base64'):JSON.parse(r.body)];}
 return {call,items,images,published};
}
const create={action:'create',name:'공사 테스트',status:'진행 중',address:{road:'검수용 주소'},companyId:'company-a',workers:['worker']};
test('construction separate site storage, role assignment, revisions and official location',async()=>{
 const f=fixture();assert.equal((await f.call(null))[0],401);assert.equal((await f.call('owner'))[0],403);assert.equal((await f.call('worker',create))[0],403);assert.equal((await f.call('root',create))[0],403);
 assert.equal((await f.call('boss',{...create,workers:['foreign']}))[0],400);assert.equal((await f.call('other',create))[0],400);assert.equal((await f.call('boss',{...create,address:{road:'a',e:1}}))[0],400);
 assert.equal((await f.call('boss',create,{},route,'https://other.example'))[0],403);
 const [status,{site}]=await f.call('boss',create);assert.equal(status,201);assert.equal(site.revision,1);assert.equal(site.location.source,'juso');assert.equal(site.canManage,true);
 assert.equal([...f.items.keys()].some(k=>k.startsWith('BUILDING')),false);
 for(const who of ['other','unassigned','foreign']){assert.deepEqual((await f.call(who))[1].sites,[]);assert.equal((await f.call(who,null,{site:site.id}))[0],404);}
 assert.equal((await f.call('worker',null,{site:site.id}))[1].site.canWrite,true);assert.equal((await f.call('root',null,{site:site.id}))[1].site.canWrite,false);
 const edit={...create,action:'update',site:site.id,revision:1,workers:[],status:'완료'};
 assert.equal((await f.call('boss',edit))[0],200);assert.equal((await f.call('boss',edit))[0],409);assert.equal((await f.call('worker',null,{site:site.id}))[0],404);
});
test('construction log and classified photo access, stale protection, completed-site CMS import',async()=>{
 const f=fixture(),{site}=(await f.call('boss',create))[1],id=site.id;
 const createLog={action:'create-log',site:id,siteRevision:1,day:'2026-12-26',title:'검수 일지',body:'비공개 작업 내용'};
 assert.equal((await f.call('unassigned',createLog))[0],404);assert.equal((await f.call('root',createLog))[0],403);
 const [code,log]=await f.call('worker',createLog);assert.equal(code,201);assert.equal(log.revision,1);
 const bossLog=(await f.call('boss',createLog))[1];
 assert.equal((await f.call('worker',{...createLog,action:'update-log',log:bossLog.id,revision:1}))[0],403);
 const bytes=await readFile(new URL('../public/test-page-cleaning.webp',import.meta.url));
 const photo={action:'add-photo',site:id,siteRevision:1,log:log.id,revision:1,stage:'작업 전',caption:'검수',image:bytes.toString('base64')};
 assert.equal((await f.call('worker',{...photo,stage:'임의'}))[0],400);
 assert.equal((await f.call('worker',photo))[0],200);assert.equal((await f.call('worker',photo))[0],409);
 const detail=(await f.call('worker',null,{site:id}))[1],row=detail.logs.find(x=>x.id===log.id),pid=row.photos[0].id;
 assert.equal(row.photos[0].stage,'작업 전');assert.equal((await f.call('unassigned',null,{site:id,log:log.id}))[0],404);assert.equal((await f.call('worker',null,{site:id,log:log.id}))[1].photos[0].id,pid);
 const importPhoto={action:'import-construction-image',approved:true,siteId:id,logId:log.id,photoId:pid,siteRevision:1,logRevision:2};
 assert.equal((await f.call('root',importPhoto,{},cms))[0],409);assert.equal((await f.call('boss',importPhoto,{},cms))[0],403);
 assert.equal((await f.call('boss',{...create,action:'update',site:id,revision:1,status:'완료'}))[0],200);
 const [imp,asset]=await f.call('root',{...importPhoto,siteRevision:2},{},cms);assert.equal(imp,201);assert.notEqual(asset.id,pid);assert.deepEqual(f.published.get(asset.id),bytes);
 assert.deepEqual((await f.call(null,null,{},'/api/session/homepage-content'))[1],{version:0,content:null});
 assert.equal((await f.call('worker',{...photo,action:'remove-photo',siteRevision:2,revision:2,photo:pid}))[0],200);
 assert.equal((await f.call('worker',null,{site:id,log:log.id}))[1].photos.length,0);assert.equal((await f.call('root',{...importPhoto,siteRevision:2},{},cms))[0],404);
});
test('construction routes use JWT and private independent S3 keys',async()=>{
 const config=JSON.parse(await readFile(new URL('../infrastructure/backend.json',import.meta.url)));
 for(const name of ['ConstructionRead','ConstructionWrite'])assert.equal(config.Resources[name].Properties.AuthorizationType,'JWT');
 assert.ok(JSON.stringify(config).includes('/construction/*'));
 const input=[];class PutObjectCommand{constructor(v){this.input=v;}}
 const media=portal.createMedia('fixture','ap-southeast-2',()=>({access:'TEST',secret:'TEST'}),{send:async c=>input.push(c.input)},{PutObjectCommand});const bytes=await readFile(new URL('../public/test-page-cleaning.webp',import.meta.url)),id='a'.repeat(32);
 await media.constructionUpload(id,id,id,bytes);assert.equal(input[0].Key,'construction/'+id+'/'+id+'/'+id+'.webp');assert.equal(input[0].IfNoneMatch,'*');
 assert.ok(media.constructionLinks(id,id,[{id,stage:'작업 전'}],'2026-12-26T09:00:00Z')[0].url.includes('/construction/'));
});
