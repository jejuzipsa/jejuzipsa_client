import test from 'node:test';
import assert from 'node:assert/strict';
import {createCmsService} from '../lib/homepage-cms-service.mjs';
const admin={id:'fixture-admin',role:'site_admin'};
const content=()=>Object.fromEntries(['home','trust','cleaning','facility'].map(key=>[key,{title:key,headline:'제주집사',description:''}]));
function fixture(){
 const versions=[];
 const store={async readActive(){return versions.at(-1)??null;},async readVersion(v){return versions[v-1]??null;},async commit(p,expected){if(versions.length!==expected)throw new Error('VERSION_CONFLICT');versions.push(structuredClone(p));}};
 return createCmsService({store,clock:()=> '2026-12-25T00:00:00Z'});
}
test('non-site-admin cannot read admin, publish or restore',async()=>{
 const s=fixture(),owner={id:'fixture-owner',role:'owner'};
 await assert.rejects(s.readAdmin(owner),/FORBIDDEN/);
 await assert.rejects(s.publish(owner,content(),0),/FORBIDDEN/);
 await assert.rejects(s.restore(owner,1,0),/FORBIDDEN/);
 assert.equal(await s.readPublic(),null);
});
test('publish and restore preserve versions and private audit',async()=>{
 const s=fixture();await s.publish(admin,content(),0);
 const c=content();c.home.title='new';await s.publish(admin,c,1);
 const p=await s.restore(admin,1,2);
 assert.equal(p.version,3);assert.equal(p.content.home.title,'home');assert.equal(p.actor,undefined);
 assert.equal((await s.readAdmin(admin)).restoredFrom,1);
});
test('concurrent writes cannot both commit',async()=>{
 const s=fixture();const results=await Promise.allSettled([s.publish(admin,content(),0),s.publish(admin,content(),0)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await s.readPublic()).version,1);
});
