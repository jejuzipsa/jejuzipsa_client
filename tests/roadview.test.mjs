import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('roadview is separate from portal and key is not committed',async()=>{
 const [html,js,config,assets,infra]=await Promise.all(['public/roadview.html','public/roadview.js','public/roadview-config.js','scripts/aws-website-assets.txt','infrastructure/website.json'].map(read));
 assert.match(html,/id="roadview"/);assert.match(js,/getNearestPanoId/);assert.match(js,/setPanoId/);assert.match(js,/location\.hash/);
 assert.match(config,/window\.jejuRoadviewKey = null/);
 for(const name of ['roadview.html','roadview.js','roadview.css','roadview-config.js'])assert.ok(assets.split(/\r?\n/).includes(name));
 const {Resources}=JSON.parse(infra);
 const cp=Resources.RoadviewHeaders.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig;
 assert.match(cp.ContentSecurityPolicy.ContentSecurityPolicy,/\*\.kakaocdn\.net/);
 assert.equal(cp.FrameOptions.FrameOption,'SAMEORIGIN');assert.match(cp.ContentSecurityPolicy.ContentSecurityPolicy,/frame-ancestors 'self'/);assert.equal(Resources.Headers.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig.FrameOptions.FrameOption,'DENY');
 assert.equal(Resources.Distribution.Properties.DistributionConfig.DefaultCacheBehavior.ResponseHeadersPolicyId.Ref,'Headers');
 assert.equal(Resources.Distribution.Properties.DistributionConfig.CacheBehaviors['Fn::If'][1].find(x=>x.PathPattern==='/roadview.html').PathPattern,'/roadview.html');
});
