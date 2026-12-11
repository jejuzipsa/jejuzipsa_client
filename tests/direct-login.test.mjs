import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const source=await read('public/app.js');
function fixture(responses,{siteAdmin=false,role='owner'}={}){
 const els=new Map(),calls=[],shown=[],resets=[];
 const $=key=>{if(!els.has(key))els.set(key,{value:'',textContent:'',hidden:false,disabled:false,required:false,reset(){},focus(){}});return els.get(key);};
 const ctx=vm.createContext({$,location:{search:siteAdmin?'?site-admin=1':''},URLSearchParams,awsPortalConfig:{clientId:'test-client'},awsAccessToken:'',account:null,
  fetch:async(url,opt)=>{calls.push({url,operation:opt.headers['X-Amz-Target'],body:JSON.parse(opt.body),credentials:opt.credentials});const r=responses.shift();return {ok:!r.__type,json:async()=>r};},
  request:async()=>({account:{role}}),showBuildings:async()=>shown.push(true),showOperations:async()=>shown.push('admin'),resetLogin:(message,preserve)=>{resets.push([message,preserve]);ctx.awsAccessToken='';ctx.account=null;},Error});
 vm.runInContext(source.slice(source.indexOf('const cognitoEndpoint='),source.indexOf('async function startAwsLogin()')),ctx);
 return {run:s=>vm.runInContext(s,ctx),$,calls,shown,resets};
}
test('separate footer administrator login and original user fields',async()=>{
 const h=await read('public/index.html'),c=await read('public/style.css'),backend=JSON.parse(await read('infrastructure/backend.json')),site=await read('infrastructure/website.json');
 assert.match(h,/<footer><div class="footer-left">.*id="admin-login"/);
 assert.match(h,/<input id="user" autocomplete="username" required/);
 assert.ok(source.includes("$('#admin-login').addEventListener('click'"));
 assert.ok(!source.includes('input.hidden=true;input.disabled=true'));
 assert.ok(c.includes('.admin-login'));
 assert.ok(backend.Resources.PortalClient.Properties.ExplicitAuthFlows.includes('ALLOW_USER_PASSWORD_AUTH'));
 assert.equal(backend.Resources.Pool.Properties.MfaConfiguration,'OPTIONAL');
 assert.ok(site.includes('https://cognito-idp.ap-southeast-2.amazonaws.com'));
});
test('Cognito direct login submits credentials to fixed AWS endpoint and verifies membership',async()=>{
 const f=fixture([{AuthenticationResult:{AccessToken:'access',RefreshToken:'refresh'}}]);
 await f.run("beginDirectLogin('ordinary','synthetic-password')");
 assert.equal(f.calls[0].url,'https://cognito-idp.ap-southeast-2.amazonaws.com/');
 assert.equal(f.calls[0].credentials,'omit');
 assert.equal(f.calls[0].body.AuthFlow,'USER_PASSWORD_AUTH');
 assert.equal(f.run('awsAccessToken'),'access');
 assert.equal(f.shown.length,1);
});
test('required password change, MFA setup and token success',async()=>{
 const f=fixture([{ChallengeName:'NEW_PASSWORD_REQUIRED',Session:'a'},{ChallengeName:'MFA_SETUP',Session:'b'},{Session:'c',SecretCode:'TESTKEY'},{Status:'SUCCESS',Session:'d'},{AuthenticationResult:{AccessToken:'access'}}]);
 await f.run("beginDirectLogin('ordinary','temporary')");
 assert.equal(f.$('#auth-new-password').required,true);
 f.$('#auth-new-password').value='Synthetic12!';f.$('#auth-confirm-password').value='Synthetic12!';
 await f.run('continueDirectLogin()');
 assert.equal(f.$('#auth-key').textContent,'TESTKEY');
 f.$('#auth-otp').value='123456';
 await f.run('continueDirectLogin()');
 assert.equal(f.calls[3].body.UserCode,'123456');
 assert.equal(f.calls[4].body.Session,'d');
 assert.equal(f.$('#auth-key').textContent,'');
 assert.equal(f.$('#auth-challenge').hidden,true);
});
test('existing OTP challenge and wrong credentials are not accepted as authentication',async()=>{
 const f=fixture([{ChallengeName:'SOFTWARE_TOKEN_MFA',Session:'a'},{AuthenticationResult:{AccessToken:'access'}}]);
 await f.run("beginDirectLogin('ordinary','synthetic')");
 assert.equal(f.run('awsAccessToken'),'');
 f.$('#auth-otp').value='123456';await f.run('continueDirectLogin()');
 assert.equal(f.calls[1].body.ChallengeResponses.SOFTWARE_TOKEN_MFA_CODE,'123456');
 const bad=fixture([{__type:'NotAuthorizedException'}]);
 await assert.rejects(bad.run("beginDirectLogin('ordinary','wrong')"),/아이디 또는 비밀번호/);
 assert.equal(bad.run('awsAccessToken'),'');
});


test('desktop administrator entry only accepts verified site administrator',async()=>{
 const token={AuthenticationResult:{AccessToken:'access'}};
 const ordinary=fixture([token],{siteAdmin:true});
 await ordinary.run("beginDirectLogin('ordinary','synthetic')");
 assert.equal(ordinary.shown.length,0);assert.match(ordinary.resets[0][0],/사이트 관리자/);assert.equal(ordinary.run('awsAccessToken'),'');
 const admin=fixture([token],{siteAdmin:true,role:'site_admin'});
 await admin.run("beginDirectLogin('admin','synthetic')");assert.deepEqual(admin.shown,['admin']);
});


test('login folds username only; challenge uses canonical username and password remains exact',async()=>{
 const f=fixture([{ChallengeName:'SOFTWARE_TOKEN_MFA',Session:'a',ChallengeParameters:{USER_ID_FOR_SRP:'ordinary'}},{AuthenticationResult:{AccessToken:'access'}}]);
 await f.run("beginDirectLogin(' OrDiNaRy ','AbC123!')");
 assert.equal(f.calls[0].body.AuthParameters.USERNAME,'ordinary');
 assert.equal(f.calls[0].body.AuthParameters.PASSWORD,'AbC123!');
 f.$('#auth-otp').value='123456';await f.run('continueDirectLogin()');
 assert.equal(f.calls[1].body.ChallengeResponses.USERNAME,'ordinary');
});
