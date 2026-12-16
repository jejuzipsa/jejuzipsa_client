import {readFileSync} from 'node:fs';
const read=p=>{try{return readFileSync(p,'utf8')}catch{return ''}};
const log=read(process.argv[2]);let events=[];
try{events=JSON.parse(read(process.argv[3])).StackEvents||[]}catch{}
const ids=new Set(['MediaBucket','Execution','Handler','Api','Table','Pool','jejuzipsa-backend']);
const classify=reason=>{
 const r=String(reason||'');
 return /AccessDenied|not authorized|permission|Unauthorized|explicit deny/i.test(r)?'permission-denied':
 /AlreadyExists|already exists|already owned/i.test(r)?'resource-already-exists':
 /invalid|validation|unsupported/i.test(r)?'validation-failed':
 /limit exceeded|quota|throttl/i.test(r)?'quota-or-throttle':'unknown';
};
const actions=reason=>[...new Set((String(reason).match(/\b(?:s3|iam|cloudformation|lambda):[A-Za-z][A-Za-z0-9]{1,60}\b/g)||[]))].join(', ');
for(const e of events.filter(e=>ids.has(e.LogicalResourceId)&&/^(CREATE|UPDATE|DELETE)_FAILED$/.test(e.ResourceStatus)).slice(0,8)){
 const a=actions(e.ResourceStatusReason);
 console.log('Stack event: '+e.LogicalResourceId+' '+e.ResourceStatus+' '+classify(e.ResourceStatusReason)+(a?' ['+a+']':''));
}
console.log('Deploy log classification: '+classify(log)+(actions(log)?' ['+actions(log)+']':''));
