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
 assert.match(script,/if\(isManagementEntry\(\)\)showManagementShell\(\);else route\(\);initializeAuth\(\)/);
 assert.match(script,/jz-session-ready/);
 assert.match(script,/관리페이지 ↗/);
 assert.match(script,/location\.assign\(managementUrl\)/);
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
 assert.match(read('scripts/build-test-page.mjs'),/test-page\.css\?v=11-immersive-landing/);
});

test('immersive cleaning introduction, official fonts and CI, exact portal palette and persistent hero background',()=>{
 const shell=read('scripts/test-page-shell.html'),css=read('public/test-page.css'),portal=read('public/style.css'),html=read('public/test_page'),script=read('public/test-page.js');
 assert.ok(shell.indexOf('id="jz-home-photo"')<shell.indexOf('id="jz-home"'));
 assert.match(html,/<link[^>]*rel="preload"[^>]*href="\/test-page-hero.webp"/);
 assert.match(shell,/id="jz-home-photo"[^>]*fetchpriority="high"/);
 assert.equal((shell.match(/src="\/assets\/brand\/dolhareubang-head.svg"/g)||[]).length,1);
 assert.match(shell,/class="jz-brand-mark"><img src="\/test-page-ci.svg"/);
 assert.match(shell,/class="jz-header-wordmark ci-wordmark">JEJUZIPSA/);
 assert.match(shell,/class="jz-brand-copy"><div class="jz-eyebrow">JEJU PROPERTY &amp; FACILITY CARE<\/div><h1 class="ci-wordmark">제주집사<\/h1><p>/);
 assert.match(css,/\.jz-brand h1\{font-family:'Jeju Hallasan','Jeju Gothic',sans-serif;[^}]*font-weight:400;font-synthesis:none/);
 assert.match(css,/\.jz-header-wordmark\{font-family:'Jeju Hallasan','Jeju Gothic',sans-serif;[^}]*font-weight:400;font-synthesis:none/);
 assert.match(css,/\.jz-eyebrow\{font:12px Arial/);
 for(const name of ['jz-cleaning-intro','jz-intro-groups','jz-cleaning-story'])assert.ok(shell.includes('id="'+name+'"'));
 assert.doesNotMatch(shell,/id="jz-company"|회사소개|실제 청소 사례|jz-case-photos|jz-case-videos/);
 const intro=shell.slice(shell.indexOf('id="jz-cleaning-intro"'),shell.indexOf('id="jz-catalog"'));
 assert.ok(intro.indexOf('id="jz-intro-groups"')<intro.indexOf('id="jz-cleaning-story"'));
 assert.doesNotMatch(intro.slice(intro.indexOf('id="jz-cleaning-story"')),/<a |<button/);
 assert.match(intro,/src="\/test-page-cleaning.webp\?v=2"/);
 assert.match(intro,/src="\/test-page-hero.webp"/);
 assert.match(script,/detail.classList.toggle\('jz-immersive-mode',inIntro\)/);
 assert.match(script,/cleaningIntro.hidden=!inIntro/);
 assert.match(script,/preview.classList.toggle\('jz-on-detail',publicDetail\)/);
 for(const color of ['#e8edf3','#dfe8f1','#71849c']){assert.ok(portal.includes(color));assert.ok(css.includes(color));}
 assert.doesNotMatch(css,/#263b35|#f8f7f2|#f6f3ed/i);
});

test('public root and test alias are identical; direct portal and OAuth callback remain explicit',()=>{
 const html=read('public/index.html'),script=read('public/test-page.js'),app=read('public/app.js'),generator=read('scripts/build-test-page.mjs'),workflow=read('.github/workflows/aws-website.yml');
 assert.equal(html,read('public/test_page'));
 assert.match(generator,/portal-shell.html/);
 assert.match(generator,/\['index.html','test_page'\]/);
 assert.match(html,/<title>제주집사 \| 위탁관리 · 청소관리 · 시설물관리<\/title>/);
 assert.doesNotMatch(html,/홈페이지 테스트/);
 assert.match(script,/params.get\('manage'\)==='1'\|\|params.get\('site-admin'\)==='1'\|\|params.has\('code'\)\|\|params.has\('error'\)/);
 assert.match(script,/if\(!isManagementEntry\(\)\)\{/);
 assert.match(app,/preview\?'\/\?manage=1'/);
 assert.match(app,/history.replaceState\(null,'','\/\?manage=1'\)/);
 assert.match(app,/redirectUri=location.origin\+'\/'/);
 assert.match(workflow,/\/\?manage=1/);
});

test('customer-facing cleaning category names follow the latest vocabulary without changing IDs or scope',()=>{
 const script=read('public/test-page.js');
 const groups=script.slice(script.indexOf(' const cleaningGroups=['),script.indexOf(' const catalog=by('));
 assert.deepEqual([...groups.matchAll(/\{id:'([^']+)',name:'([^']+)'/g)].map(m=>[m[1],m[2]]),[
  ['common-regular','건물 정기청소'],['common-special','건물 특별청소'],['exterior','건물 외부청소'],['room','주택 청소']
 ]);
 assert.match(groups,/건물 대청소/);
 assert.doesNotMatch(groups,/공용부|호실별/);
 assert.equal((groups.match(/^   \['/gm)||[]).length,46);
});
