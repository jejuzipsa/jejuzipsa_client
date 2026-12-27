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
 // The only network request in the brochure is the anonymous, read-only CMS projection.
 assert.doesNotMatch(script,/localStorage|sessionStorage|Authorization|AccessToken/);
 assert.equal((script.match(/\bfetch\(/g)||[]).length,1);
 assert.match(script,/fetch\('\/api\/session\/homepage-content',\{credentials:'omit',cache:'no-store',signal:controller\.signal\}\)/);
 assert.match(script,/node\.textContent=value/);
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
test('public cleaning catalog retains four approved categories, no draft prices, and local SVG symbols',()=>{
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
 assert.match(read('scripts/build-test-page.mjs'),/test-page\.css\?v=20-group-copy/);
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
 assert.match(intro,/src="\/test-page-cleaning.webp\?v=3"/);
 assert.match(intro,/<div id="jz-cleaning-story" class="jz-landing-story" hidden><\/div>/);
 assert.doesNotMatch(intro,/jz-landing-slide|깨끗한 공간의 일상/);
 assert.match(script,/detail.classList.toggle\('jz-immersive-mode',inIntro\|\|inManagement\|\|inFacility\)/);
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

test('first paint discovers fonts and photos before stylesheets and cards before JS',()=>{
 const html=read('public/index.html'),shell=read('scripts/test-page-shell.html'),js=read('public/test-page.js');
 const beforeStyles=html.slice(0,html.indexOf('rel="stylesheet"'));
 for(const font of ['JejuHallasan-Regular','JejuGothic-Regular']){
  assert.ok(beforeStyles.includes('as="font" type="font/woff2" href="/assets/fonts/'+font+'.woff2" crossorigin'));
 }
 assert.doesNotMatch(beforeStyles,/JejuMyeongjo/);
 for(const image of ['hero.webp','management.webp?v=2','cleaning.webp?v=3','property.webp?v=2']){
  assert.ok(beforeStyles.includes('as="image" href="/test-page-'+image+'"'));
 }
 assert.deepEqual([...shell.matchAll(/data-jz-division="(\d+)"><b>([^<]+)<\/b>/g)].map(m=>[m[1],m[2]]),[['0','위탁관리'],['2','청소관리'],['1','시설물관리']]);
 assert.match(shell,/<a href="#division-0" class="jz-card jz-bg-0"/);
 assert.match(js,/preview\.dataset\.jzReady="1"/);
 assert.doesNotMatch(js,/by\('jz-cards'\)\.append/);
});

test('public static browser cache is restricted to exact non-sensitive assets; HTML and session no-store unchanged',()=>{
 const {Resources:r}=JSON.parse(read('infrastructure/website.json'));
 const headers=r.Headers.Properties.ResponseHeadersPolicyConfig,staticHeaders=r.PublicStaticHeaders.Properties.ResponseHeadersPolicyConfig;
 assert.deepEqual(staticHeaders.SecurityHeadersConfig,headers.SecurityHeadersConfig);
 assert.equal(headers.CustomHeadersConfig.Items.find(x=>x.Header==='Cache-Control').Value,'no-store');
 assert.equal(staticHeaders.CustomHeadersConfig.Items.find(x=>x.Header==='Cache-Control').Value,'public, max-age=3600, must-revalidate');
 const c=r.Distribution.Properties.DistributionConfig;
 assert.equal(c.DefaultCacheBehavior.ResponseHeadersPolicyId.Ref,'Headers');
 const expected=['/test-page-hero.webp','/test-page-management.webp','/test-page-cleaning.webp','/test-page-property.webp','/test-page-ci.svg','/assets/fonts/JejuHallasan-Regular.woff2','/assets/fonts/JejuGothic-Regular.woff2'].sort();
 for(const branch of c.CacheBehaviors['Fn::If'].slice(1)){
  assert.deepEqual(branch.filter(x=>x.ResponseHeadersPolicyId.Ref==='PublicStaticHeaders').map(x=>x.PathPattern).sort(),expected);
  for(const b of branch.filter(x=>x.ResponseHeadersPolicyId.Ref==='PublicStaticHeaders')){
   assert.equal(b.TargetOriginId,'site');assert.deepEqual(b.AllowedMethods,['GET','HEAD']);assert.equal(b.CachePolicyId,c.DefaultCacheBehavior.CachePolicyId);
  }
 }
 assert.equal(c.CacheBehaviors['Fn::If'][1].find(b=>b.PathPattern==='/api/session/*').ResponseHeadersPolicyId.Ref,'Headers');
});

test('approved cleaning introduction copy replaces only the old detail slogan',()=>{
 const shell=read('scripts/test-page-shell.html'),css=read('public/test-page.css');
 const intro=shell.slice(shell.indexOf('id="jz-cleaning-intro"'),shell.indexOf('id="jz-catalog"'));
 assert.match(intro,/<p class="jz-cleaning-lead">건물과 주택의 깨끗함을 위한 모든 관리\.<\/p>/);
 assert.match(intro,/<p class="jz-cleaning-description">공간의 특성을 파악하여 오염을 제거하는 맞춤 청소 서비스를 제공합니다\.<\/p>/);
 assert.doesNotMatch(intro,/깨끗한 공간, 세심한 관리/);
 assert.match(shell,/<small>깨끗한 공간, 세심한 관리<\/small>/);
 assert.match(css,/jz-cleaning-lead\{[^}]*font-weight:700/);
 assert.match(css,/jz-cleaning-description\{[^}]*font-weight:400/);
});

test('cleaning image quality upgrade keeps one lightweight WebP and consistent versioned URLs',()=>{
 const b=readFileSync(new URL('../public/test-page-cleaning.webp',import.meta.url));
 assert.equal(b.subarray(0,4).toString(),'RIFF');
 assert.equal(b.subarray(8,12).toString(),'WEBP');
 assert.ok(b.length<150*1024,'Keep the shared mobile/desktop image under 150 KiB');
 for(const p of ['public/index.html','public/test_page','public/test-page.css','scripts/build-test-page.mjs','scripts/test-page-shell.html']){
  assert.match(read(p),/test-page-cleaning\.webp\?v=3/);
  assert.doesNotMatch(read(p),/test-page-cleaning\.webp\?v=2/);
 }
});

test('management and facility share cleaning hero layout without any content buttons',()=>{
 const shell=read('scripts/test-page-shell.html'),script=read('public/test-page.js');
 for(const [id,title,image] of [['management','위탁관리','management'],['facility','시설물관리','property']]){
  const start=shell.indexOf('id="jz-'+id+'-intro"'),intro=shell.slice(start,shell.indexOf('</section>',start));
  assert.ok(start>0);
  assert.ok(intro.includes('class="jz-cleaning-first"'));
  assert.ok(intro.includes('class="jz-hero jz-cleaning-hero"'));
  assert.ok(intro.includes('src="/test-page-'+image+'.webp?v=2"'));
  assert.ok(intro.includes('>'+title+'</h2>'));
  assert.match(intro,/class="jz-cleaning-lead"/);
  assert.match(intro,/class="jz-cleaning-description"/);
  assert.doesNotMatch(intro,/<(?:a|button|nav)(?:\s|>)/);
 }
 assert.doesNotMatch(shell,/id="jz-(?:banner|legacy-content|tabs|panel)"/);
 assert.match(script,/managementIntro.hidden=!inManagement;facilityIntro.hidden=!inFacility/);
});

test('management and facility copy describes full property and renovation scope',()=>{
 const s=read('scripts/test-page-shell.html');
 for(const copy of ['부동산의 가치와 수익을 위한 모든 관리.','건물·주택·토지의 유지관리부터 임차인 관리, 임대료 수납까지 소유주를 대신해 체계적으로 관리합니다.','건물의 안과 밖, 필요한 모든 수선과 개선.','누수·방수, 타일·도장부터 철거 및 각종 개보수 공사까지 건물 내외부의 종합적인 시설물 관리 서비스를 제공합니다.','부동산의 가치와 수익을 위한 관리','건물 내외부 수선 및 개보수'])assert.ok(s.includes(copy),copy);
});

test('public home footer links to existing administrator entry without changing authorization',()=>{
 const shell=read('scripts/test-page-shell.html'),app=read('public/app.js'),css=read('public/test-page.css');
 assert.match(shell,/<div class="jz-foot"><span>[^<]*<\/span><a id="jz-site-admin-link" href="\/\?site-admin=1&amp;hosted=1">사이트 관리자 ↗<\/a><\/div>/);
 assert.match(css,/#jz-preview #jz-site-admin-link\{margin-left:auto/);
 assert.match(app,/siteAdminEntry&&account.role!=='site_admin'/);
 assert.match(app,/if\(hostedAdminEntry\)\{await launchHostedAdmin\(\);return;\}/);
 assert.match(app,/await startAwsLogin\(true\)/);
 assert.match(app,/hostedAdminIntent=pending.adminOnly===true/);
});

test('eight indoor cleaning default photos are local, lightweight, and CMS overrides retain priority',()=>{
 const assets=read('scripts/aws-website-assets.txt').split(/\r?\n/);
 for(let i=1;i<=8;i++){const path='assets/cleaning/common-regular-'+String(i).padStart(2,'0')+'.webp';const bytes=readFileSync(new URL('../public/'+path,import.meta.url));assert.ok(assets.includes(path));assert.equal(bytes.subarray(8,12).toString(),'WEBP');assert.ok(bytes.length<80000);}
 const script=read('public/test-page.js');
 assert.match(script,/custom=Boolean\(image&&url\)/);
 assert.match(script,/defaultItemPhotos/);
});
