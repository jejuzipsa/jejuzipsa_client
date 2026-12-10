import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('direct browser map uses provider tiles without an AWS proxy',async()=>{
 const [js,config,assets,infra,wf]=await Promise.all(['public/map.js','public/map-config.js','scripts/aws-website-assets.txt','infrastructure/website.json','.github/workflows/aws-website.yml'].map(read));
 assert.match(js,/https:\/\/map\.ngii\.go\.kr\/openapi\/Gettile\.do/);
 assert.doesNotMatch(js,/fetch\(|\/api\/|XMLHttpRequest/);
 assert.match(config,/window\.jejuNgiiKey = null/);
 for(const name of ['map.html','map.js','map.css','map-config.js'])assert.ok(assets.split(/\r?\n/).includes(name));
 const {Resources}=JSON.parse(infra);
 const sec=Resources.MapHeaders.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig;
 assert.match(sec.ContentSecurityPolicy.ContentSecurityPolicy,/img-src 'self' https:\/\/map\.ngii\.go\.kr/);
 assert.match(sec.ContentSecurityPolicy.ContentSecurityPolicy,/script-src 'self';/);
 assert.equal(sec.ReferrerPolicy.ReferrerPolicy,'strict-origin-when-cross-origin');
 assert.equal(sec.FrameOptions.FrameOption,'SAMEORIGIN');
 assert.match(sec.ContentSecurityPolicy.ContentSecurityPolicy,/frame-ancestors 'self'/);
 assert.equal(Resources.Headers.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig.FrameOptions.FrameOption,'DENY');
 assert.equal(Resources.Distribution.Properties.DistributionConfig.DefaultCacheBehavior.ResponseHeadersPolicyId.Ref,'Headers');
 assert.equal(Resources.Distribution.Properties.DistributionConfig.CacheBehaviors['Fn::If'][1].find(x=>x.PathPattern==='/map.html').ResponseHeadersPolicyId.Ref,'MapHeaders');
 assert.match(wf,/Viewer asset upload failed: \$object/);
 assert.ok(wf.indexOf('Website uploaded and HTTPS content verified.')<wf.indexOf('publish_viewer map'));
});

test('desktop pin data is in-memory and native events are restricted',async()=>{const js=await read('public/map.js');assert.match(js,/window\.__jzDesktop/);assert.match(js,/delete window\.__jzDesktop/);assert.match(js,/name\.textContent=p\.name/);assert.match(js,/signal\('open'/);assert.match(js,/signal\('position'/);assert.doesNotMatch(js,/localStorage|sessionStorage|innerHTML|sendBeacon/);});
