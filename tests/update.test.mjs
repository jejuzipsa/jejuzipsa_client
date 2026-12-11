import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateManifest} from '../public/update.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('published installer metadata and exact trusted release path',async()=>{
 const m=JSON.parse(await read('public/version.json'));assert.ok(validateManifest(m));
 for(const bad of [{download_url:'https://evil.example/a.exe'},{release_tag:'main'},{sha256:'bad'},{size:0},{version:'bad'}])assert.equal(validateManifest({...m,...bad}),null);
});
test('update link follows administrator and new public assets are allowed',async()=>{
 const h=await read('public/index.html');assert.match(h,/관리자 로그인<\/button><a class="admin-login" href="\.\/update\.html">PC 관리 프로그램 받기<\/a>/);
 const page=await read('public/update.html');assert.match(page,/id="update-download"[^>]* hidden/);
 const list=(await read('scripts/aws-website-assets.txt')).split(/\r?\n/);
 for(const p of ['version.json','update.html','update.js'])assert.ok(list.includes(p));
});
