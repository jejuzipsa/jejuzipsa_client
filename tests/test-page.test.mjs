import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('test homepage preserves portal markup and loads existing authentication only on demand',()=>{
 const html=read('public/test_page'),root=read('public/index.html'),script=read('public/test-page.js');
 for(const id of ['login-form','auth-challenge','auth-otp','building-list','operations','dashboard','auth-loading']){
  assert.equal(html.split('id="'+id+'"').length,2,id);
  assert.ok(root.includes('id="'+id+'"'));
 }
 assert.match(html,/class="jz-preview-mode"/);
 assert.match(html,/data-auth-script="\.\/app\.js\?v=/);
 assert.doesNotMatch(html,/onclick=|<script>/);
 assert.match(script,/script\.src=dialog\.dataset\.authScript/);
 assert.match(script,/history\.replaceState\(history\.state,'','\/'\)/);
 assert.doesNotMatch(script,/fetch\(|localStorage|sessionStorage|Authorization|AccessToken/);
 assert.match(script,/authorizedView\(\)&&dialog\.open/);
});
test('all test page assets are allowlisted and local',()=>{
 const assets=read('scripts/aws-website-assets.txt').split(/\r?\n/);
 const css=read('public/test-page.css'),ci=read('public/test-page-ci.svg');
 for(const p of ['test_page','test-page.css','test-page.js','test-page-ci.svg','test-page-hero.webp','test-page-management.webp','test-page-property.webp','test-page-cleaning.webp']){
  assert.ok(assets.includes(p),p);
  assert.ok(readFileSync(new URL('../public/'+p,import.meta.url)).length>0);
 }
 assert.doesNotMatch(css,/https?:\/\//);
 assert.match(ci,/fill="#ffffff" stroke="#111111"/);
});
