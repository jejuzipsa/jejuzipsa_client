import test from 'node:test';
import assert from 'node:assert/strict';
import {validateContent,createPublication,publicContent} from '../lib/homepage-cms.mjs';
const content=()=>Object.fromEntries(['home','trust','cleaning','facility'].map(key=>[key,{title:key,headline:'제주집사',description:'설명'}]));
const args=()=>({content:content(),expectedVersion:0,actor:'fixture',timestamp:'2026-12-25T00:00:00Z'});
test('publication copies input and excludes audit from public payload',()=>{
 const input=args(), p=createPublication(input);input.content.home.title='changed';
 assert.equal(p.version,1);assert.equal(p.content.home.title,'home');
 assert.deepEqual(Object.keys(publicContent(p)),['version','content']);
});
test('stale versions are rejected',()=>assert.throws(()=>createPublication({...args(),previousVersion:2}),/VERSION_CONFLICT/));
test('restore creates a new version',()=>assert.equal(createPublication({...args(),previousVersion:3,expectedVersion:3,restoredFrom:1}).version,4));
test('unknown fields and missing pages rejected',()=>{
 const c=content();c.home.html='<script>';assert.throws(()=>validateContent(c),/UNKNOWN_FIELD/);
 delete c.home;assert.throws(()=>validateContent(c),/MISSING_PAGE/);
});
test('oversized text and invalid audit rejected',()=>{
 const c=content();c.home.title='x'.repeat(121);assert.throws(()=>validateContent(c),/INVALID_TEXT/);
 assert.throws(()=>createPublication({...args(),actor:''}),/INVALID_AUDIT/);
});


test('pure model accepts only the complete fixed catalog with null or integer prices',()=>{
 const c=content();c.catalog=[['common-regular',9],['common-special',11],['exterior',12],['room',14]].flatMap(([g,n])=>Array.from({length:n},(_,i)=>({id:g+'-'+String(i+1).padStart(2,'0'),name:'청소',summary:'',note:'',oneTime:null,regular:0})));
 assert.equal(validateContent(c).catalog.length,46);
 c.catalog[0].regular='협의';assert.throws(()=>validateContent(c),/INVALID_CATALOG/);
});

test('pure model extended rows use stable IDs, private visibility and filtered public projection',()=>{
 const c=content();c.catalog=[['common-regular',9],['common-special',11],['exterior',12],['room',14]].flatMap(([g,n])=>Array.from({length:n},(_,i)=>({id:g+'-'+String(i+1).padStart(2,'0'),name:'청소',summary:'',note:'',oneTime:null,regular:0,hidden:false})));
 c.catalog[0].hidden=true;const id='room-new-'+'a'.repeat(32);c.catalog.push({...c.catalog[1],id});
 c.catalog.reverse();
 const p=createPublication({...args(),content:c});
 assert.equal(p.content.catalog.length,47);const projected=publicContent(p).content.catalog;
 assert.equal(projected.length,46);assert.equal(projected[0].id,id);assert.ok(projected.every(r=>!Object.hasOwn(r,'hidden')));
 c.catalog[0].hidden='false';assert.throws(()=>validateContent(c),/INVALID_CATALOG/);
});

test('category copy is optional for older versions and rejects missing or invalid IDs and text',()=>{
 const c=content();c.groupText=Object.fromEntries(['common-regular','common-special','exterior','room'].map(id=>[id,{name:id,description:''}]));
 c.groupText.room={name:'주택 맞춤 청소',description:'생활 공간 설명'};
 assert.deepEqual(publicContent(createPublication({...args(),content:c})).content.groupText,c.groupText);
 const old=structuredClone(c);delete old.groupText;assert.equal(validateContent(old).groupText,undefined);
 c.groupText.room.name=' ';assert.throws(()=>validateContent(c),/INVALID_GROUP_TEXT/);
});

test('explicit editable mode supports deleted baseline rows and empty catalog; legacy and malformed catalogs still fail',()=>{
 const c=content();c.catalogMode='editable';c.catalog=[{id:'common-regular-02',name:'복도',summary:'',note:'',oneTime:null,regular:null,hidden:false}];
 const p=createPublication({...args(),content:c});assert.deepEqual(publicContent(p).content.catalog,[{id:'common-regular-02',name:'복도',summary:'',note:'',oneTime:null,regular:null}]);assert.equal(publicContent(p).content.catalogMode,undefined);
 const old=structuredClone(c);delete old.catalogMode;assert.throws(()=>validateContent(old),/INVALID_CATALOG/);
 c.catalog=[];assert.deepEqual(publicContent(createPublication({...args(),content:c})).content.catalog,[]);
 c.catalogMode='invalid';assert.throws(()=>validateContent(c),/INVALID_CATALOG/);
 c.catalogMode='editable';delete c.catalog;assert.throws(()=>validateContent(c),/INVALID_CATALOG/);
});

test('optional per-pyeong unit is strictly boolean, public, and backward compatible',()=>{
 const c=content();c.catalogMode='editable';c.catalog=[{id:'room-01',name:'입주청소',summary:'',note:'',oneTime:12000,regular:null,hidden:false,perPyeong:true}];
 assert.equal(publicContent(createPublication({...args(),content:c})).content.catalog[0].perPyeong,true);
 c.catalog[0].perPyeong=false;assert.equal(validateContent(c).catalog[0].perPyeong,false);
 delete c.catalog[0].perPyeong;assert.equal(validateContent(c).catalog[0].perPyeong,undefined);
 for(const v of ['true',1,null]){c.catalog[0].perPyeong=v;assert.throws(()=>validateContent(c),/INVALID_CATALOG/);}
});

test('configurable tiers preserve draft amounts and redact disabled public prices',()=>{
 const c=content();c.catalogMode='editable';
 const row={id:'room-01',name:'입주청소',summary:'',note:'',oneTime:12000,regular:9000,hidden:false,priceOptions:{
  contract:{enabled:true,label:'연간 정기계약',unit:'회당',condition:'월 2회',amount:8000},
  oneTime:{enabled:false,label:'1회 청소',unit:'평당',condition:'비공개 조건'},
  regular:{enabled:true,label:'정기 청소',unit:'월간',condition:''}
 }};
 c.catalog=[row];const saved=validateContent(c).catalog[0];assert.deepEqual(saved,row);
 const published=publicContent(createPublication({...args(),content:c})).content.catalog[0];
 assert.equal(published.oneTime,null);assert.equal(published.priceOptions.oneTime.condition,'');assert.equal(published.priceOptions.contract.amount,8000);assert.equal(published.regular,9000);
 row.priceOptions.contract.enabled=false;assert.equal(publicContent(createPublication({...args(),content:c})).content.catalog[0].priceOptions.contract.amount,null);
 assert.equal(validateContent(c).catalog[0].priceOptions.contract.amount,8000);
 for(const invalid of [{...row.priceOptions,other:{}},{...row.priceOptions,contract:{...row.priceOptions.contract,amount:-1}},{...row.priceOptions,regular:{...row.priceOptions.regular,enabled:'yes'}}]){
  row.priceOptions=invalid;assert.throws(()=>validateContent(c),/INVALID_CATALOG/);
 }
});
