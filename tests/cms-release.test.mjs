import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {verifyCmsRelease} from '../scripts/verify-cms-release.mjs';

const origin='https://jejuzipsa.kr';
const json=(data,status=200,cache='no-store')=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':cache}});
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
 const f=fixture();await verifyCmsRelease(origin,f.request);assert.equal(f.calls.length,6);
 await verifyCmsRelease(origin,fixture({'/api/session/homepage-content':json({version:1,content:{home:{}}})}).request);
});
test('release gate refuses stale backend, leaked draft response, cacheable data or missing authorization',async()=>{
 for(const [path,res] of [
  ['/api/session/homepage-content',json({},404)],
  ['/api/session/homepage-content',json({version:0,content:null,draft:{}})],
  ['/api/session/homepage-content',json({version:0,content:null},200,'public')],
  ['/api/session/homepage-cms',json({},200)],
  ['/api/session/construction',json({},404)],
  ['/api/session',json({},403)],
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
