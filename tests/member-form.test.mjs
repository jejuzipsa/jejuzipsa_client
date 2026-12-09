import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('direct issue UI, no email invitation, personal info and building count',async()=>{
 const h=await read('public/index.html'),a=await read('public/app.js'),b=await read('backend/portal.cjs');
 const form=h.split('<form id="member-form"')[1].split('</form>')[0];
 for(const id of ['member-user','member-password','member-contact','member-role','member-scope','member-save','member-cancel'])assert.ok(form.includes('id="'+id+'"'));
 assert.ok(!form.includes('member-email'));assert.ok(!a.includes('member-email'));
 assert.match(b,/TemporaryPassword:password,MessageAction:'SUPPRESS'/);
 assert.ok(h.includes('id="myinfo-form"'));assert.ok(h.includes('<th>담당 물건</th>'));
});

test('permanent account issuance and pool policy',async()=>{
 const b=await read('backend/portal.cjs'),h=await read('public/index.html'),j=JSON.parse(await read('infrastructure/backend.json'));
 assert.match(b,/AdminSetUserPassword.*Permanent:true/);
 const p=j.Resources.Pool.Properties.Policies.PasswordPolicy;
 assert.equal(p.MinimumLength,8);assert.equal(p.RequireUppercase,false);assert.equal(p.RequireLowercase,false);
 assert.equal(p.RequireSymbols,true);assert.equal(p.RequireNumbers,true);
 assert.ok(j.Resources.Execution.Properties.Policies[0].PolicyDocument.Statement.some(s=>s.Action.includes('cognito-idp:AdminSetUserPassword')));
 assert.ok(h.includes('발급한 비밀번호로 바로 로그인합니다.'));assert.ok(!h.includes('최초 로그인 시 본인이 변경합니다.'));
});

test('member form action buttons have identical sizing and centered text',async()=>{
 const c=await read('public/style.css');
 const layout=c.match(/#member-form \.dash-actions\{([^}]+)\}/)?.[1];
 const button=c.match(/#member-form \.dash-actions button\{([^}]+)\}/)?.[1];
 assert.ok(layout);assert.ok(button);
 for(const rule of ['grid-template-columns:repeat(2,minmax(0,1fr))','align-items:stretch'])assert.ok(layout.includes(rule),rule);
 for(const rule of ['width:100%','margin:0','padding:15px 18px','min-height:48px','text-align:center','align-items:center','justify-content:center'])assert.ok(button.includes(rule),rule);
});
