import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import portal from '../backend/portal.cjs';
const {createHandler}=portal;
const content=()=>Object.fromEntries(['home','trust','cleaning','facility'].map(key=>[key,{title:key,headline:'제주집사',description:'설명'}]));
const adminRoute='/api/session/homepage-cms', publicRoute='/api/session/homepage-content';
function fixture(){
 const items=new Map(),id=({pk,sk})=>pk+'/'+sk;
 for(const [sub,role,active] of [['root','site_admin',true],['staff','company_admin',true],['owner','owner',true],['deputy','sub_admin',true],['disabled','site_admin',false]])items.set('ACCOUNT/'+sub,{role,active});
 const store={
  get:k=>structuredClone(items.get(id(k))),
  async writeSchedule(entries,receipt,checks){
   if(items.has(id(receipt))||entries.some(e=>(items.get(id(e.item))?.revision??0)!==e.previous)||checks.some(e=>(items.get(id(e.key))?.revision??0)!==e.revision))return false;
   for(const {item} of entries)items.set(id(item),structuredClone(item));
   items.set(id(receipt),structuredClone(receipt));return true;
  }
 };
 const handler=createHandler(store,()=> '2026-12-25T15:35:00Z');
 async function call(route,sub,body,origin='https://jejuzipsa.kr',token_use='access'){
  const r=await handler({routeKey:route,headers:{origin},body:JSON.stringify(body),requestContext:sub?{authorizer:{jwt:{claims:{sub,token_use,auth_time:100}}}}:{}});
  assert.equal(r.headers['cache-control'],'no-store');
  return [r.statusCode,JSON.parse(r.body)];
 }
 return {call,items};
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
