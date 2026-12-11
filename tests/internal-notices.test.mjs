import test from 'node:test';
import assert from 'node:assert/strict';
import { alertNotices, reportNotices, unseenNotices, parseNoticeLedger, noticeKey } from '../apps/mobile/src/domain/internal-notices.ts';
import { parseReportReceipts } from '../apps/mobile/src/domain/report-receipts.ts';
import { ReportReceiptClient } from '../apps/mobile/src/services/report-receipt-client.ts';
const now='2026-12-11T17:00:00Z',until='2026-12-11T18:00:00Z';
const report={report_id:'rep_'+'1'.repeat(32),hazard:'road',cell_id:'8766d3680ffffff',received_at:now,publication_status:'pending',version:0,decided_at:null,reason:''};
const event={id:'evt_'+'2'.repeat(32),version:1,opened_at:null,status:'active',original:{title:'Aviso preventivo',text:'Condiciones estimadas altas.',created_at:now,valid_until:until}};
test('Only active, unexpired, unopened notices are shown; missing data cannot generate one',()=>{
 assert.equal(alertNotices([event],now).length,1);
 for(const changes of [{status:'expired'},{status:'superseded'},{opened_at:now},{original:{...event.original,valid_until:now}}])assert.equal(alertNotices([{...event,...changes}],now).length,0);
 assert.deepEqual(alertNotices([],now),[]);
});
test('Report decisions notify once per version; pending submissions are never called published',()=>{
 assert.deepEqual(reportNotices([report]),[]);
 const item=reportNotices([{...report,publication_status:'approved',version:1,decided_at:now}])[0];
 const ledger={[noticeKey(item)]:{revision:1,at:now}};
 assert.equal(unseenNotices([item],{},[],now).length,1);
 assert.equal(unseenNotices([item],{},[item],now).length,0);
 assert.equal(unseenNotices([item],ledger,[],now).length,0);
 const changed=reportNotices([{...report,publication_status:'rejected',version:2,reason:'Publicidad.'}])[0];
 assert.equal(unseenNotices([changed],ledger,[],now).length,1);
 assert.match(changed.title,/rechazado/);assert.equal(changed.text,'Publicidad.');
});
test('Seen metadata is bounded and rejects arbitrary persistence keys',()=>{
 const entries=Array.from({length:600},(_,i)=>['report:rep_'+i.toString(16).padStart(32,'0'),{revision:1,at:now}]);
 assert.equal(Object.keys(parseNoticeLedger(JSON.stringify(Object.fromEntries(entries)))).length,512);
 assert.deepEqual(parseNoticeLedger('{"credential":{"revision":1,"at":"2026-12-11T17:00:00Z"}}'),{});
 assert.throws(()=>parseNoticeLedger('[]'));
});
test('Receipt parser rejects inconsistent states and duplicate records',()=>{
 const page={schema_version:'report-receipts-1',retention_days:30,generated_at:now,reports:[report]};
 assert.equal(parseReportReceipts(page).reports.length,1);
 assert.throws(()=>parseReportReceipts({...page,reports:[report,report]}));
 assert.throws(()=>parseReportReceipts({...page,reports:[{...report,publication_status:'verified'}]}));
 for(const hazard of ['sinkhole','other']) assert.equal(parseReportReceipts({...page,reports:[{...report,hazard}]}).reports[0].hazard,hazard);
 assert.throws(()=>parseReportReceipts({...page,reports:[{...report,hazard:'volcano'}]}));
});
test('Native receipt is persisted securely before being used and does not reuse installation credentials',async t=>{
 let stored=null;const token='rpt_'+'a'.repeat(43),calls=[];
 const vault={load:async()=>stored,save:async v=>{stored=v;},remove:async()=>{stored=null;}};
 t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push({url,options});return Response.json(url.endsWith('/receipt')?{schema_version:'report-receipt-1',credential:token}:{schema_version:'report-receipts-1',retention_days:30,generated_at:now,reports:[report]});});
 const client=new ReportReceiptClient('https://vigia.example','android',vault);
 const auth=await client.authorization();assert.equal(stored,token);assert.equal(auth.headers.Authorization,'Bearer '+token);assert.equal(auth.credentials,'omit');
 await client.mine();assert.equal(calls[1].options.headers.Authorization,'Bearer '+token);assert.ok(!calls[1].url.includes(token));
});
test('Web uses HttpOnly-cookie transport and never saves its credential in JavaScript',async t=>{
 let writes=0;const vault={load:async()=>{throw Error('web must not read native vault');},save:async()=>writes++,remove:async()=>{}};
 t.mock.method(globalThis,'fetch',async(url,options)=>{assert.equal(options.credentials,'include');assert.equal(options.headers.Authorization,undefined);return Response.json({schema_version:'report-receipt-1',csrf_token:'c'.repeat(64)});});
 const auth=await new ReportReceiptClient('https://vigia.example','web',vault).authorization();assert.equal(writes,0);assert.equal(auth.headers['X-Vigia-Report-CSRF'],'c'.repeat(64));
});
test('Failed secure persistence never returns usable authorization',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({schema_version:'report-receipt-1',credential:'rpt_'+'b'.repeat(43)}));
 const client=new ReportReceiptClient('https://vigia.example','android',{load:async()=>null,save:async()=>{throw Error('secure store unavailable');},remove:async()=>{}});
 await assert.rejects(client.authorization(),/secure store/);
});
