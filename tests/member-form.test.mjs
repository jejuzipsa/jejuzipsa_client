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
