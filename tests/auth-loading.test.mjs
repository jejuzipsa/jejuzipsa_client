import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const a=(await read('public/app.js')).replace(/\r\n/g,'\n'),h=await read('public/index.html');
function boot(search,{fail=false,role='site_admin',restore=false,preview=false}={}){
 const nodes=new Map(),events=[];let resolve;
 const gate=new Promise(r=>resolve=r);
 const $=id=>{if(!nodes.has(id))nodes.set(id,{hidden:id!=='#auth-loading',textContent:''});return nodes.get(id);};
 const start=a.indexOf('(async()=>{\n const ticket=epoch;');
 const end=a.indexOf('\n})();',start)+5;
 const ctx=vm.createContext({$,document:{body:{classList:{contains:name=>preview&&name==='jz-preview-mode'}},dispatchEvent:event=>events.push(event.type)},Event,Date,lastSessionCheck:0,epoch:0,awsPortalConfig:{},location:{search},URLSearchParams,account:null,sessionFeatures:null,rememberedSession:false,siteAdminEntry:new URLSearchParams(search).get('site-admin')==='1',restoreRememberedSession:async()=>restore,rememberCurrentSession:async()=>{},restoreSignedOutHome:()=>{events.push('admin-login');},
  completeAwsLogin:async()=>{events.push('callback');await gate;if(fail)throw Error('login failed');return true;},
  request:async()=>({account:{role}}),
  showOperations:async()=>{events.push('operations');$('#auth-loading').hidden=true;},
  showBuildings:async()=>{events.push('buildings');$('#auth-loading').hidden=true;},
  resetLogin:message=>{events.push(message);$('#auth-loading').hidden=true;$('#login').hidden=false;}});
 const done=vm.runInContext(a.slice(start,end),ctx);
 return {$,events,resolve,done};
}
test('initial screen is visible and login form initially hidden',()=>{
 assert.match(h,/<section id="auth-loading" class="auth-loading"/);
 assert.match(h,/<section id="login" class="login-shell" hidden>/);
});
test('normal visit reveals regular login immediately',async()=>{
 const f=boot('');await f.done;assert.equal(f.$('#login').hidden,false);assert.equal(f.$('#auth-loading').hidden,true);assert.deepEqual(f.events,[]);
});
test('OAuth callback does not reveal login form before admin screen',async()=>{
 const f=boot('?code=example&state=test');
 assert.equal(f.$('#login').hidden,true);assert.equal(f.$('#auth-loading').hidden,false);
 f.resolve();await f.done;assert.deepEqual(f.events,['callback','operations']);assert.equal(f.$('#login').hidden,true);
});
test('callback failure restores usable login form',async()=>{
 const f=boot('?code=example',{fail:true});f.resolve();await f.done;assert.equal(f.$('#login').hidden,false);assert.equal(f.$('#auth-loading').hidden,true);assert.deepEqual(f.events,['callback','login failed']);
});

test('loading uses the approved brand icon and indeterminate segmented bar',async()=>{
 const c=await read('public/style.css');
 const loading=h.split('<section id="auth-loading"')[1].split('</section>')[0];
 assert.match(loading,/class="auth-brand-mark" src="\.\/assets\/brand\/dolhareubang-head\.svg"/);
 assert.match(loading,/class="auth-pulse-bar" aria-hidden="true"/);
 assert.equal((loading.match(/<span><\/span>/g)||[]).length,8);
 assert.ok(!loading.includes('auth-spinner'));
 assert.match(c,/\.auth-loading-card h2\{font-family:'Jeju Gothic'/);
 assert.match(c,/@keyframes jz-auth-pulse-8/);
 assert.match(c,/prefers-reduced-motion:reduce/);
});


test('desktop shortcut restores existing site administrator or displays administrator login',async()=>{
 const signed=boot('?site-admin=1',{restore:true});await signed.done;assert.deepEqual(signed.events,['operations']);
 const guest=boot('?site-admin=1');await guest.done;assert.deepEqual(guest.events,['admin-login']);assert.equal(guest.$('#login').hidden,false);
 const other=boot('?site-admin=1',{restore:true,role:'company_admin'});await other.done;assert.match(other.events[0],/다른 계정/);assert.equal(other.$('#login').hidden,false);
});
test('preview restores a server-verified session without showing a management view',async()=>{
 for(const role of ['owner','company_admin','site_admin']){
  const f=boot('',{restore:true,role,preview:true});await f.done;
  assert.deepEqual(f.events,['jz-session-ready']);
  assert.equal(f.$('#login').hidden,true);assert.equal(f.$('#auth-loading').hidden,true);
 }
});
test('preview with no valid restore retains the login form',async()=>{
 const f=boot('',{preview:true});await f.done;
 assert.deepEqual(f.events,[]);assert.equal(f.$('#login').hidden,false);
});
