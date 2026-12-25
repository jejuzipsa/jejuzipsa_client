import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('test homepage preserves portal markup and restores existing authentication at startup without exposing the portal',()=>{
 const html=read('public/test_page'),root=read('public/index.html'),script=read('public/test-page.js');
 for(const id of ['login-form','auth-challenge','auth-otp','building-list','operations','dashboard','auth-loading']){
  assert.equal(html.split('id="'+id+'"').length,2,id);
  assert.ok(root.includes('id="'+id+'"'));
 }
 assert.match(html,/class="jz-preview-mode"/);
 assert.match(html,/data-auth-script="\.\/app\.js\?v=/);
 assert.doesNotMatch(html,/onclick=|<script>/);
 assert.match(script,/script\.src=dialog\.dataset\.authScript/);
 assert.match(script,/history\.pushState\(\{jzLogin:true\}/);
 assert.match(script,/jz-leave-management/);
 assert.doesNotMatch(script,/fetch\(|localStorage|sessionStorage|Authorization|AccessToken/);
 assert.match(script,/authorizedView\(\)&&dialog\.open/);
 assert.match(script,/route\(\);initializeAuth\(\)/);
 assert.match(script,/jz-session-ready/);
 assert.match(script,/관리페이지 ↗/);
 assert.match(script,/location\.assign\('\/'\)/);
 assert.equal((html.match(/data-jz-login>로그인 ↗/g)||[]).length,2);
 assert.doesNotMatch(html,/data-jz-login disabled/);
 assert.match(script,/jz-enter-management/);
 assert.match(script,/button.disabled=false/);
 assert.doesNotMatch(script,/sessionState==='checking'\)return/);
 const app=read('public/app.js');
 assert.match(app,/document\.body\.classList\.contains\('jz-preview-mode'\)[\s\S]*?document\.dispatchEvent\(new Event\('jz-session-ready'\)\)/);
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
test('public cleaning catalog retains four approved categories, no photos or draft prices, and local SVG symbols',()=>{
 const html=read('public/test_page'),shell=read('scripts/test-page-shell.html'),script=read('public/test-page.js');
 const groupSource=script.slice(script.indexOf(' const cleaningGroups=['),script.indexOf(' const catalog=by('));
 const names=['common-regular','common-special','exterior','room'];
 for(const name of names){
  assert.ok(shell.includes('id="jz-icon-'+name+'"'));
  assert.ok(html.includes('id="jz-icon-'+name+'"'));
  assert.ok(groupSource.includes("id:'"+name+"'"));
 }
 assert.equal((groupSource.match(/^   \['/gm)||[]).length,46);
 assert.doesNotMatch(groupSource,/에어컨|세탁기|고독사|독극물|병원|\d{4,}/);
 assert.match(script,/price\|\|'협의'/);
 assert.match(script,/groupHash=group=>'#division-2-category-'\+group.id/);
 assert.match(script,/card\.classList\.toggle\('jz-price-expanded',expanded\)/);
 assert.equal((shell.match(/<symbol id="jz-icon-/g)||[]).length,4);
 assert.doesNotMatch(shell.slice(shell.indexOf('id="jz-catalog"'),shell.indexOf('</section>',shell.indexOf('id="jz-catalog"'))),/<img|<image|<script|<foreignObject/i);
 assert.match(read('scripts/build-test-page.mjs'),/test-page\.css\?v=9-cleaning-intro/);
});

test('public introduction, exact portal palette, shared head CI and persistent hero background',()=>{
 const shell=read('scripts/test-page-shell.html'),css=read('public/test-page.css'),portal=read('public/style.css'),html=read('public/test_page'),script=read('public/test-page.js');
 assert.ok(shell.indexOf('id="jz-home-photo"')<shell.indexOf('id="jz-home"'));
 assert.match(html,/<link[^>]*rel="preload"[^>]*href="\/test-page-hero.webp"/);
 assert.match(shell,/id="jz-home-photo"[^>]*fetchpriority="high"/);
 assert.equal((shell.match(/src="\/assets\/brand\/dolhareubang-head.svg"/g)||[]).length,2);
 for(const name of ['jz-cleaning-intro','jz-intro-groups','jz-case-photos','jz-case-videos'])assert.ok(shell.includes('id="'+name+'"'));
 assert.doesNotMatch(shell,/id="jz-company"|회사소개/);
 assert.match(script,/cleaningIntro.hidden=!inIntro/);
 assert.match(script,/preview.classList.toggle\('jz-on-detail',publicDetail\)/);
 for(const color of ['#e8edf3','#dfe8f1','#71849c']){assert.ok(portal.includes(color));assert.ok(css.includes(color));}
 assert.doesNotMatch(css,/#263b35|#f8f7f2|#f6f3ed/i);
});
