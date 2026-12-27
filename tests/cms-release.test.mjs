import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {verifyCmsRelease,verifyLegacySession,curlRequest} from '../scripts/verify-cms-release.mjs';

const origin='https://jejuzipsa.kr';
const json=(data,status=200,cache='no-store')=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':cache,'x-jz-catalog-pricing':'tiers-v1'}});
function fixture(overrides={}){
 const calls=[];
 const request=async(url,options)=>{
  assert.equal(url.origin,origin);
  assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
  calls.push(url.pathname);
  if(Object.hasOwn(overrides,url.pathname))return overrides[url.pathname];
  if(url.pathname==='/api/session/homepage-content')return json({version:0,content:null});
  if(url.pathname==='/api/session/homepage-media/not-a-valid-id')return json({},404);
  if(url.pathname==='/')return new Response('html',{headers:{'content-security-policy':"default-src 'self'; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors 'none'",'x-frame-options':'DENY'}});
  return json({},401);
 };
 return {request,calls};
}
test('release gate accepts empty or published CMS with ready protected API and headers',async()=>{
 const f=fixture();await verifyCmsRelease(origin,f.request);assert.equal(f.calls.length,5);assert.ok(!f.calls.includes('/api/session'));
 await verifyCmsRelease(origin,fixture({'/api/session/homepage-content':json({version:1,content:{home:{}}})}).request);
});
test('release gate refuses stale backend, leaked draft response, cacheable data or missing authorization',async()=>{
 for(const [path,res] of [
  ['/api/session/homepage-content',new Response(JSON.stringify({version:0,content:null}),{headers:{'content-type':'application/json','cache-control':'no-store'}})],
  ['/api/session/homepage-content',json({},404)],
  ['/api/session/homepage-content',json({version:0,content:null,draft:{}})],
  ['/api/session/homepage-content',json({version:0,content:null},200,'public')],
  ['/api/session/homepage-cms',json({},200)],
  ['/api/session/construction',json({},404)],
  ['/api/session/homepage-media/not-a-valid-id',json({},200)],
  ['/',new Response('old',{headers:{'x-frame-options':'DENY'}})],
  ['/',new Response('unsafe',{headers:{'content-security-policy':"frame-src https://www.youtube-nocookie.com; frame-ancestors *",'x-frame-options':'DENY'}})]
 ])await assert.rejects(verifyCmsRelease(origin,fixture({[path]:res}).request));
 await assert.rejects(verifyCmsRelease('http://jejuzipsa.kr',fixture().request));
});
test('website workflow runs readiness check before asset upload, with main-only verification',async()=>{
 const y=await readFile(new URL('../.github/workflows/aws-website.yml',import.meta.url),'utf8');
 assert.match(y,/github\.ref == 'refs\/heads\/main'/);
 assert.ok(y.indexOf('node scripts/verify-cms-release.mjs')>0);
 assert.ok(y.indexOf('node scripts/verify-cms-release.mjs')<y.indexOf('aws s3 cp'));
});

test('legacy session is checked at configured API Gateway origin and rejects public-domain fallback',async()=>{
 const origin='https://example1.execute-api.ap-southeast-2.amazonaws.com';
 await verifyLegacySession(origin,async(url,opts)=>{
  assert.equal(url.href,origin+'/api/session');assert.equal(opts.credentials,'omit');return json({},401);
 });
 await assert.rejects(verifyLegacySession(origin,async()=>json({},403)));
 await assert.rejects(verifyLegacySession('https://jejuzipsa.kr',async()=>json({},401)));
});
test('curl transport uses last response headers, no redirects or credential options, and rejects failed transport',async()=>{
 const url=new URL(origin+'/api/session/homepage-content');
 const res=await curlRequest(url,{method:'GET'},async(cmd,args)=>{
  assert.equal(cmd,'curl');assert.equal(args[0],'--disable');assert.ok(!args.includes('--location'));assert.ok(args.includes('=https'));
  await writeFile(args[args.indexOf('--dump-header')+1],'HTTP/1.1 200 Connection established\r\n\r\nHTTP/2 200\r\nContent-Type: application/json\r\nCache-Control: no-store\r\n\r\n');
  await writeFile(args[args.indexOf('--output')+1],JSON.stringify({version:0,content:null}));
  return {stdout:'200'};
 });
 assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');assert.deepEqual(await res.json(),{version:0,content:null});
 await assert.rejects(curlRequest(url,{method:'GET'},async()=>({stdout:'302'})));
 await assert.rejects(curlRequest(url,{method:'GET'},async()=>{throw Error('secret redacted');}),{message:'HTTPS transport failed'});
});
