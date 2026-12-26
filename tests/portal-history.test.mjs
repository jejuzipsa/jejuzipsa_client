import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
function fixture(src=source){
 const nodes=new Map(),events={},calls=[],entries=[{external:true},null];let index=1,preview=false;
 const $=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,open:false});return nodes.get(id);};
 const hist={get state(){return entries[index]},replaceState(s){entries[index]=s},pushState(s){entries.splice(++index);entries.push(s)},back(){if(index>0)--index;return events.popstate({state:entries[index]})},forward(){if(index<entries.length-1)++index;return events.popstate({state:entries[index]})}};
 const ctx=vm.createContext({$,account:{role:'owner'},awsPortalConfig:{},epoch:0,buildingRows:[{id:"b"}],Date,Math,history:hist,location:{pathname:'/',search:'',origin:'https://fixture.invalid'},document:{body:{classList:{contains:()=>preview}},addEventListener:(type,fn)=>events[type]=fn},window:{addEventListener:(type,fn)=>events[type]=fn},facilityBoard:null,cleanView:null,canManageMembers:()=>true,clearCleaningDetail:()=>calls.push('close-dialog'),hideConstruction:()=>{$('#construction-view').hidden=true;calls.push('hide-construction');},constructionAllowed:()=>['company_admin','site_admin','sub_admin'].includes(ctx.account?.role),showConstruction:async(restore,id)=>{calls.push('construction:'+(id||'list'));$('#construction-view').hidden=false;$('#operations').hidden=true;},showBuildings:async()=>{calls.push('list');$('#building-list').hidden=false;$('#dashboard').hidden=true;$('#profile').hidden=true;$('#operations').hidden=true;$('#members-view').hidden=true;},renderBuildingPage:p=>calls.push('page:'+p),showOperations:async()=>{calls.push('operations');$('#operations').hidden=false;$('#building-list').hidden=true;$('#members-view').hidden=true;},showMemberDirectory:async()=>{calls.push('members');$('#members-view').hidden=false;$('#operations').hidden=true;},showProfile:async()=>{calls.push('profile');$('#profile').hidden=false;$('#dashboard').hidden=true;},openBuilding:async id=>{calls.push('building:'+id);vm.runInContext('navBuilding='+JSON.stringify(id),ctx);$('#dashboard').hidden=false;$('#building-list').hidden=true;$('#overview').hidden=false;$('#profile').hidden=true;},tab:name=>{calls.push('tab:'+name);for(const t of ['overview','units','cleaning','reports'])$('#'+t).hidden=t!==name;}});
 vm.runInContext(src.slice(src.indexOf("let navSession="),src.indexOf("function make(")),ctx);
 return {ctx,run:s=>vm.runInContext(s,ctx),hist,calls,entries,$,setPreview:v=>preview=v};
}
test('records list, pagination, building and profile; restores back/forward with same authenticated session',async()=>{
 const f=fixture();
 f.run("portalHistory('list',{page:1});portalHistory('list',{page:2});portalHistory('building',{id:'b',tab:'overview'});portalHistory('profile')");
 assert.equal(f.entries.length,5);
 await f.hist.back();assert.ok(f.calls.includes('building:b'));
 await f.hist.back();assert.ok(f.calls.includes('list'));
 await f.hist.forward();assert.equal(f.hist.state.id,'b');
 await f.hist.forward();assert.ok(f.calls.includes('profile'));
});
test('site administrator operations and member directory are restorable; foreign session cannot open protected target',async()=>{
 const f=fixture();
 f.run("account.role='site_admin';portalHistory('operations');portalHistory('members')");
 await f.hist.back();assert.ok(f.calls.includes('operations'));
 await f.hist.forward();assert.ok(f.calls.includes('members'));
 f.run("history.pushState({jz:'foreign',view:'building',id:'private'});history.pushState({jz:'foreign',view:'members'})");
 await f.hist.back();assert.ok(!f.calls.includes('building:private'));
 f.run('account=null');const count=f.calls.length;await f.hist.forward();assert.equal(f.calls.length,count);
});
test('preview preserves earlier entry and reserved dialog is replaced by portal, not brochure',()=>{
 const f=fixture();f.setPreview(true);f.$('#jz-login-dialog').open=true;
 f.hist.replaceState({brochure:true});f.hist.pushState({jzLogin:true});
 f.run("portalHistory('list',{page:1})");
 assert.equal(f.entries.length,3);assert.equal(f.entries[1].brochure,true);assert.equal(f.entries[2].view,'list');
});
test('nested map menu, report and task state store only opaque identifiers',()=>{
 const f=fixture();f.run("portalHistory('building',{id:'b',tab:'cleaning'});portalOverlay({reportId:'report'});portalOverlay({taskIndex:0});portalOverlay({mapMenu:{kind:'navigation',id:'b'}})");
 assert.equal(f.entries[2].reportId,'report');assert.equal(f.entries[3].taskIndex,0);assert.equal(f.entries[4].mapMenu.id,'b');assert.equal(f.entries[4].reportId,undefined);
});

test('construction history restores authorized view and site ID, never a foreign login',async()=>{
 const f=fixture();f.run("account.role='site_admin';portalHistory('operations');portalHistory('construction');portalHistory('construction',{siteId:'site-id'})");
 await f.hist.back();assert.ok(f.calls.includes('construction:list'));
 await f.hist.forward();assert.ok(f.calls.includes('construction:site-id'));
 await f.hist.back();await f.hist.back();assert.equal(f.$('#construction-view').hidden,true);assert.ok(f.calls.includes('operations'));
 f.run("account.role='owner'");await f.hist.forward();assert.equal(f.$('#construction-view').hidden,true);
});
