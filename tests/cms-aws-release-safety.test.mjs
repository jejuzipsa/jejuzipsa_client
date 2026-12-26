import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const load=name=>readFile(new URL('../.github/workflows/'+name,import.meta.url),'utf8');
test('backend deploy checks existing stack and protects persistent data before change set execution',async()=>{
 const y=await load('aws-backend.yml');
 assert.match(y,/--change-set-type UPDATE/);
 assert.match(y,/test "\$caller" = "\$expected"/);
 assert.match(y,/UPDATE_ROLLBACK_COMPLETE/);
 for(const name of ['Pool','Table','MediaBucket'])assert.ok(y.includes('.LogicalResourceId!="'+name+'"'));
 assert.match(y,/\.Replacement!="True" and \.Replacement!="Conditional"/);
 assert.ok(y.indexOf('Unsafe or stateful backend change')<y.indexOf('aws cloudformation execute-change-set'));
 assert.match(y,/environment: aws-backend/);
});
test('website infra starts on relevant main changes and preserves plan and apply environments',async()=>{
 const y=await load('aws-website-infrastructure.yml');
 assert.match(y,/workflow_dispatch:\s+push:\s+branches: \[main\]\s+paths: \[infrastructure\/website\.json\]/);
 assert.match(y,/environment: aws-infra-plan/);
 assert.match(y,/environment: aws-infra\s/);
 assert.match(y,/needs: plan/);
 assert.match(y,/\.Action!="Remove" and \.Replacement!="True"/);
});
