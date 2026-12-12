import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/roadview.js',import.meta.url),'utf8');
function harness(){
 const callbacks={},events={},timers=new Map(),notice={hidden:false},reset={disabled:true,addEventListener:(k,f)=>callbacks[k]=f};
 let next=0,lookups=0,reloads=0,rv;
 class Roadview{
  constructor(){rv=this;this.pano=0;this.view={pan:30,tilt:-5,zoom:1};this.sets=0;}
  getPanoId(){return this.pano;}
  getViewpoint(){return this.view;}
  setViewpoint(v){this.view=v;}
  setPanoId(id){this.sets++;this.pano=id;}
 }
 const kakao={maps:{load:f=>f(),LatLng:class{},Roadview,RoadviewClient:class{getNearestPanoId(pos,r,cb){lookups++;cb(100);}},event:{addListener:(v,k,f)=>events[k]=f}}};
 const location={hash:'#lat=33.5&lon=126.5',origin:'https://jejuzipsa.kr',reload:()=>reloads++};
 const window={jejuRoadviewKey:'a'.repeat(32),kakao,addEventListener:()=>{}};window.parent=window;
 const document={getElementById:id=>id==='notice'?notice:id==='reset'?reset:{},createElement:()=>({}),head:{appendChild:s=>s.onload()}};
 vm.runInNewContext(source,{window,document,location,kakao,URLSearchParams,setTimeout:f=>{timers.set(++next,f);return next;},clearTimeout:id=>timers.delete(id)});
 return {notice,reset,callbacks,events,timers,get rv(){return rv;},get lookups(){return lookups;},get reloads(){return reloads;}};
}
test('same pano reset restores viewpoint without waiting for a change event',()=>{
 const h=harness();h.events.init();assert.equal(h.notice.hidden,true);
 h.rv.view={pan:90,tilt:0,zoom:2};h.callbacks.click();
 assert.equal(h.lookups,1);assert.equal(h.rv.sets,1);assert.equal(h.rv.view.pan,30);assert.equal(h.reset.disabled,false);assert.equal(h.timers.size,0);
});
test('different pano waits for target and restores original view',()=>{
 const h=harness();h.events.init();h.rv.pano=200;h.rv.view={pan:90};h.callbacks.click();
 assert.equal(h.reset.disabled,true);assert.equal(h.rv.pano,100);h.events.panoid_changed();
 assert.equal(h.rv.view.pan,30);assert.equal(h.notice.hidden,true);assert.equal(h.reset.disabled,false);
});
test('timeout leaves retry available and ignores late events',()=>{
 const h=harness();h.events.init();h.rv.pano=200;h.callbacks.click();
 [...h.timers.values()][0]();assert.equal(h.reset.disabled,false);assert.equal(h.notice.hidden,false);
 h.events.panoid_changed();assert.equal(h.notice.hidden,false);h.callbacks.click();assert.equal(h.notice.hidden,true);
});
