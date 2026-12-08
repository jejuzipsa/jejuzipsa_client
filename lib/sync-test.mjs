// Restricted developer-only integration probe. No real customer data.
export const TEST_ID='pc-sync-test';
export const TEST_KEY='jejuzipsa-client:v1:sync-test:projection';
const kinds=new Set(['계단','호실 예약','주차장','옥상','기타']);
const states=new Set(['예정','완료','취소']);
function keys(o,allowed){return !!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===allowed.length&&allowed.every(k=>Object.hasOwn(o,k));}
function validDay(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'2020-01-01'||v>'2100-12-31')return false;try{return new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;}catch{return false;}}
export function validateTest(body){
 if(!keys(body,['schema','service_mask','cleaning'])||body.schema!==1||![1,2,3,7].includes(body.service_mask)||!Array.isArray(body.cleaning)||body.cleaning.length>100||(!(body.service_mask&1)&&body.cleaning.length))throw Error('invalid test projection');
 const cleaning=body.cleaning.map((t,i)=>{
  if(!keys(t,['day','category','status'])||!validDay(t.day)||!kinds.has(t.category)||!states.has(t.status))throw Error('invalid test schedule');
  return {id:TEST_ID+'-'+i,day:t.day,category:t.category,status:t.status};
 });
 return {schema:1,service_mask:body.service_mask,cleaning};
}
export function testBuilding(raw){
 if(typeof raw!=='string'||raw.length>30000)return null;
 try{const v=JSON.parse(raw),p=validateTest(v.projection);if(typeof v.received_at!=='string'||!Number.isFinite(Date.parse(v.received_at)))return null;
 return {id:TEST_ID,building_name:'연동 테스트 건물',company_id:'pc-sync-test-company',source:'pc-test',updated_at:v.received_at,service_mask:p.service_mask,cleaning:p.cleaning,units:[],monthly:[],rent_received:0,fee_received:0,rent_unpaid:0,fee_unpaid:0};
 }catch{return null;}
}
