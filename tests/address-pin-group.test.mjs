import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const s=await readFile(new URL('../public/map.js',import.meta.url),'utf8');
const ctx=vm.createContext({});vm.runInContext(s.slice(0,s.indexOf('(() => {')),ctx);
test('same normalized address and consistent coordinates group, stable name order, unknown and nearby distinct addresses do not',()=>{
 const a={id:'a',name:'가상 A동',address:'가상로 1',e:900000,n:1490000};
 const rows=[{...a,id:'e',name:'가상 E동'}, {...a,id:'b',name:'가상 B동',address:' 가상로  1 '},a,{...a,id:'x',address:'가상로 2'},{...a,id:'z',address:''},{...a,id:'far',e:900100}];
 const groups=JSON.parse(vm.runInContext('JSON.stringify(groupAddressPins('+JSON.stringify(rows)+'))',ctx));
 assert.deepEqual(groups.find(g=>g.members.length===3).members.map(m=>m.id),['a','b','e']);
 assert.equal(groups.length,4);
 assert.match(s,/button.onclick=\(\)=>openPin\(member\)/);
});
