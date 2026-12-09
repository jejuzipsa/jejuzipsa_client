import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('operations screen is hidden until authorized and routes admin sessions',async()=>{
 const h=await read('public/index.html'),a=await read('public/app.js'),j=JSON.parse(await read('infrastructure/backend.json'));
 assert.ok(h.includes('id="operations" hidden'));
 assert.ok(a.includes("account.role==='site_admin')await showOperations()"));
 assert.ok(a.includes("request('/api/session?view=operations')"));
 assert.ok(a.includes("account?.role!=='site_admin'"));
 for(const id of ['ops-credit','ops-budget','ops-active','ops-requests','ops-cost-rows','ops-asset-rows'])assert.ok(h.includes('id="'+id+'"'));
 const actions=j.Resources.Execution.Properties.Policies[0].PolicyDocument.Statement.flatMap(s=>s.Action);
 for(const action of ['freetier:GetAccountPlanState','budgets:ViewBudget','ce:GetCostAndUsage','cloudwatch:GetMetricStatistics'])assert.ok(actions.includes(action));
 assert.deepEqual(j.Resources.Handler.Properties.Environment.Variables.PORTAL_AWS_ACCOUNT,{Ref:'AWS::AccountId'});
});
