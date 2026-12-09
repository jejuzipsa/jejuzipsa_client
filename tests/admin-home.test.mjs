import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const a=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const h=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
function fixture(role,token='token'){
 const nodes=new Map();
 const $=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,textContent:''});return nodes.get(id);};
 const ctx=vm.createContext({$,awsPortalConfig:{},awsAccessToken:token,account:role?{role,roleLabel:role}:null,epoch:0,clearCleaningDetail(){}});
 vm.runInContext(a.slice(a.indexOf('function updateFooterAccount()'),a.indexOf('function resetLogin(')),ctx);
 return {$,run:s=>vm.runInContext(s,ctx)};
}
test('footer uses verified active administrator role, not just a login button click',()=>{
 const f=fixture('site_admin');
 f.run('updateFooterAccount()');assert.equal(f.$('#admin-login').textContent,'관리자페이지');assert.equal(f.$('#admin-login').hidden,false);
 f.run("awsAccessToken='';account=null;restoreSignedOutHome()");assert.equal(f.$('#admin-login').textContent,'관리자 로그인');
 assert.equal(f.$('#login-form').hidden,false);
 const g=fixture('owner');g.run('updateFooterAccount()');assert.equal(g.$('#admin-login').hidden,true);
});
test('authenticated home preserves token and hides login form',()=>{
 const f=fixture('site_admin');assert.equal(f.run('showSignedInHome()'),true);
 assert.equal(f.run('awsAccessToken'),'token');assert.equal(f.$('#login-form').hidden,true);
 assert.equal(f.$('#signed-in-home').hidden,false);assert.equal(f.$('#signed-in-continue').textContent,'관리자페이지');
 assert.equal(f.$('#operations').hidden,true);
 assert.equal(fixture(null,'').run('showSignedInHome()'),false);
 const g=fixture('company_admin');g.run('showSignedInHome()');assert.equal(g.$('#signed-in-continue').textContent,'건물 관리');
});
test('home and account switch controls are wired without forcing navigation',()=>{
 assert.ok(h.includes('id="brand-home"'));assert.ok(h.includes('id="signed-in-home"'));
 assert.ok(a.includes('if(showSignedInHome())event.preventDefault()'));
 assert.ok(a.includes("if(awsAccessToken&&account?.role==='site_admin'){await showOperations();return;}"));
 assert.ok(a.includes('if(authBusy||account||awsAccessToken)'));
 assert.ok(a.includes("$('#signed-in-logout').addEventListener('click',logout)"));
});
