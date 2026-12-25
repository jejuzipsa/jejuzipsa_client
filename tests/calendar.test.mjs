import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
function calendar(){
 const elements=new Map();
 class El{
  constructor(tag='',cls='',text=''){this.tag=tag;this.className=cls;this.textContent=text;this.children=[];this.attrs={};this.events={};this.value='4';this.open=false;}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=items;}
  get childElementCount(){return this.children.length;}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,v){this.events[k]=v;}
  showModal(){this.open=true;}
  close(){this.open=false;this.events.close?.();}
  scrollIntoView(){}
 }
 const $=id=>{if(!elements.has(id))elements.set(id,new El());return elements.get(id);};
 const ctx=vm.createContext({$,make:(...args)=>new El(...args),cleanView:null,Intl,Date,Map,portalOverlay:()=>{},portalState:()=>null});
 vm.runInContext(source.slice(source.indexOf('// Calendar is a read-only view')),ctx);
 return {ctx,$,run:code=>vm.runInContext(code,ctx)};
}
test('monthly calendar crosses year boundaries and supports six rows',()=>{
 const {run}=calendar();
 assert.equal(run("monthGrid(2026,11)[0]"),'2026-11-29');
 assert.equal(run("monthGrid(2026,11).at(-1)"),'2027-01-02');
 assert.equal(run("monthGrid(2026,4).length"),42);
 assert.equal(run("dayRange('2026-12-30',4).join(',')"),'2026-12-30,2026-12-31,2027-01-01,2027-01-02');
 assert.equal(run("taskTime({scheduled_time:'09:05'})"),'09:05');
 assert.equal(run("taskTime({scheduled_time:'24:00'})"),'');
 assert.equal(run("taskTimeLabel({scheduled_time:'09:05',scheduled_end:'10:15'})"),'09:05 – 10:15');
 assert.equal(run("taskTimeLabel({scheduled_time:'09:05',scheduled_end:'08:00'})"),'09:05');
});
test('desktop overflow, mobile day span, and task dialog',()=>{
 const {run,$}=calendar();
 run("initCleaning({updated_at:'2026-12-30',cleaning:Array.from({length:5},(_,i)=>({day:'2026-12-30',category:'계단',status:'예정',scheduled_time:'09:05',memo:'가상'}))})");
 const selected=$('#clean-days').children.find(c=>c.className.includes('selected'));
 assert.equal(selected.children[1].children.length,3);
 assert.equal(selected.children[1].children[2].textContent,'+3개 더보기');
 assert.equal($('#clean-list').children.length,4);
 assert.match($('#clean-date').textContent,/2027-01-02/);
 selected.children[1].children[0].events.click();
 assert.equal($('#clean-dialog').open,true);
 assert.match($('#clean-dialog-content').children[1].textContent,/09:05/);
 $('#clean-dialog-close').events.click();
 assert.equal($('#clean-dialog').open,false);
 assert.equal($('#clean-dialog-content').children.length,0);
 $('#clean-span').value='1';$('#clean-span').events.change();
 assert.equal($('#clean-list').children.length,1);
 $('#clean-forward-days').events.click();
 assert.equal($('#clean-date').textContent,'2026-12-31');
});
