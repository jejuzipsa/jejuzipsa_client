import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const a=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const h=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
function fixture(role,token='token',aws=true){
 const nodes=new Map(),calls=[];
 const $=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,textContent:'',classList:{values:new Set(),contains(name){return this.values.has(name);},add(name){this.values.add(name);},remove(name){this.values.delete(name);}}});return nodes.get(id);};
 const ctx=vm.createContext({$,siteAdminEntry:false,awsPortalConfig:aws?{}:null,awsAccessToken:token,account:role?{role,roleLabel:role}:null,showOperations(){calls.push('operations');$('#operations').hidden=false;$('#operations').classList.remove('cms-active');},showBuildings(){calls.push('buildings');$('#building-list').hidden=false;}});
 vm.runInContext(a.slice(a.indexOf('function updateFooterAccount()'),a.indexOf('function resetLogin(')),ctx);
 return {$,calls,run:s=>vm.runInContext(s,ctx)};
}
test('footer uses verified active administrator role, not just a login button click',()=>{
 const f=fixture('site_admin');
 f.run('updateFooterAccount()');assert.equal(f.$('#admin-login').textContent,'관리자페이지');assert.equal(f.$('#admin-login').hidden,false);
 f.run("awsAccessToken='';account=null;restoreSignedOutHome()");assert.equal(f.$('#admin-login').textContent,'관리자 로그인');
 assert.equal(f.$('#login-form').hidden,false);
 const g=fixture('owner');g.run('updateFooterAccount()');assert.equal(g.$('#admin-login').hidden,true);
});
test('logo routes active administrator directly to operations without reloading',()=>{
 const f=fixture('site_admin');assert.equal(f.run('navigateAccountHome()'),true);
 assert.equal(f.run('awsAccessToken'),'token');assert.deepEqual(f.calls,['operations']);
 assert.equal(f.$('#login').hidden,true);
 f.run('navigateAccountHome()');assert.deepEqual(f.calls,['operations']);
 f.$('#operations').classList.add('cms-active');f.run('navigateAccountHome()');assert.deepEqual(f.calls,['operations','operations']);assert.equal(f.$('#operations').classList.contains('cms-active'),false);
});
test('all ordinary roles route to building list; unauthenticated users retain login link',()=>{
 for(const role of ['company_admin','sub_admin','owner']){
  const f=fixture(role);assert.equal(f.run('navigateAccountHome()'),true);assert.deepEqual(f.calls,['buildings']);
  f.run('navigateAccountHome()');assert.deepEqual(f.calls,['buildings']);
 }
 const g=fixture(null,'');assert.equal(g.run('navigateAccountHome()'),false);assert.deepEqual(g.calls,[]);
 assert.equal(fixture('site_admin','').run('navigateAccountHome()'),false);
 const legacy=fixture('site_admin','',false);assert.equal(legacy.run('navigateAccountHome()'),true);assert.deepEqual(legacy.calls,['buildings']);
});
test('logo uses account home and intermediate signed-in login card is removed',()=>{
 assert.ok(h.includes('id="brand-home"'));assert.ok(!h.includes('id="signed-in-home"'));
 assert.ok(a.includes('if(navigateAccountHome())event.preventDefault()'));
 assert.ok(a.includes("if(awsAccessToken&&account?.role==='site_admin'){await showOperations();return;}"));
 assert.ok(a.includes('if(authBusy||account||awsAccessToken)'));
 assert.ok(!a.includes('showSignedInHome'));
});

test('footer shortcut is redundant on operations dashboard and returns on other admin screens',()=>{
 const f=fixture('site_admin');
 f.run('updateFooterAccount()');assert.equal(f.$('#admin-login').hidden,false);
 f.$('#operations').hidden=false;f.run('updateFooterAccount()');assert.equal(f.$('#admin-login').hidden,true);
 f.$('#operations').hidden=true;f.run('updateFooterAccount()');assert.equal(f.$('#admin-login').hidden,false);
 assert.match(a,/\$\('#operations'\)\.hidden=false;updateFooterAccount\(\)/);
});
