/** Recorrido HTTP real con el repositorio del cliente y una base temporal exclusiva. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { mobileRepository } from './load-mobile-repository.mjs';

const root = new URL('../', import.meta.url);
const channel = process.argv.includes('--public') ? 'publico' : 'interno';
process.env.EXPO_PUBLIC_VIGIA_CHANNEL = channel;
process.env.EXPO_PUBLIC_VIGIA_PUBLIC_MODE = channel === 'publico' ? 'true' : 'false';
const temp = new URL('tmp/moderation-http-' + randomUUID() + '/', root);
await mkdir(temp, { recursive: true });
const listener = createServer();
await new Promise((accept,reject) => { listener.once('error',reject);listener.listen(0,'127.0.0.1',accept); });
const port = listener.address().port;
await new Promise(accept => listener.close(accept));
const base = 'http://127.0.0.1:' + port;
const password = randomBytes(24).toString('hex');
const python = fileURLToPath(new URL(process.platform === 'win32' ? 'apps/api/.venv/Scripts/python.exe' : 'apps/api/.venv/bin/python', root));
const code = `import os
from pathlib import Path
import uvicorn
from vigia_api.config import Settings
from vigia_api.storage import open_storage
from vigia_api.governance import Governance
from vigia_api.main import create_app
from vigia_api.timeutil import iso,utc_now
s=Settings(database=Path(os.environ['VIGIA_SMOKE_DB']),channel=os.environ['VIGIA_SMOKE_CHANNEL'])
store=open_storage(s);store.initialize()
if not Governance(store).users():Governance(store).create_user('admin',os.environ['VIGIA_SMOKE_PASSWORD'],iso(utc_now()))
uvicorn.run(create_app(s),host='127.0.0.1',port=int(os.environ['VIGIA_SMOKE_PORT']),log_level='error')`;
let child;
async function start(){
  child=spawn(python,['-c',code],{cwd:fileURLToPath(root),env:{...process.env,
    VIGIA_SMOKE_DB:fileURLToPath(new URL('store.sqlite3',temp)),VIGIA_SMOKE_PASSWORD:password,
    VIGIA_SMOKE_PORT:String(port),VIGIA_SMOKE_CHANNEL:channel},stdio:'ignore',windowsHide:true});
  child.on('error',()=>{});
  for(let n=0;n<100;n++){
    if(child.exitCode!==null)throw Error('No arrancó la API temporal de moderación.');
    try{if((await fetch(base+'/health')).ok)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('La API temporal no respondió.');
}
async function stop(){if(child&&child.exitCode===null)await new Promise(resolve=>{child.once('exit',resolve);child.kill();});}
const signal=()=>AbortSignal.timeout(20000);
let cookie='',csrf='';
async function staff(path,body){
  const response=await fetch(base+'/api/v1/staff'+path,{method:body?'POST':'GET',
    headers:{Cookie:cookie,...(body?{'Content-Type':'application/json','X-Vigia-CSRF':csrf}:{})},
    body:body?JSON.stringify(body):undefined,signal:signal()});
  if(path==='/login'&&response.ok){cookie=response.headers.get('set-cookie').split(';')[0];}
  const data=await response.json();
  if(data.csrf_token)csrf=data.csrf_token;
  return {status:response.status,data};
}
try{
  await start();
  const repo=await mobileRepository();
  const territory=JSON.parse(await readFile(new URL('data/territory/report-zones.geojson',root),'utf8'));
  const payload={hazard:'road',description:'Prueba HTTP aislada. No representa un incidente real.',
    cell_id:territory.features[0].id,data_mode:'real',submission_key:randomUUID(),reported_at:new Date().toISOString()};
  if (channel === 'publico') {
    assert.equal((await fetch(base+'/health')).headers.get('X-Vigia-Channel'), 'publico');
    const forged=await fetch(base+'/api/v1/reports',{method:'POST',headers:{'Content-Type':'application/json','X-Vigia-Channel':'interno'},
      body:JSON.stringify({...payload,data_mode:'demonstration'}),signal:signal()});
    assert.equal(forged.status,422);
    assert.equal((await fetch(base+'/api/v1/reports?data_mode=demonstration')).status,422);
    const health = await (await fetch(base+'/health')).json();
    assert.equal(health.citizen_reports,0);
    assert.equal(health.risk_snapshots,0);
    const original=globalThis.fetch, urls=[];
    globalThis.fetch=(url,options)=>{urls.push(url);return original(url,options);};
    try {
      await assert.rejects(repo.loadRiskCollection({mode:'api',apiUrl:base,hazard:'flood',horizon:24,signal:signal()}));
      assert.equal(urls.length,1);
      assert.equal(urls[0],base+'/api/v1/pilot/latest-replay');
    } finally {globalThis.fetch=original;}
  }
  const receipt=await repo.sendReport(base,payload,signal());
  assert.equal(receipt.publication_status,'pending');
  assert.equal((await repo.loadReports(base,'real',territory,signal())).reports.length,0);
  assert.equal((await staff('/reports')).status,401);
  assert.equal((await staff('/login',{username:'admin',password})).status,200);
  const queue=await staff('/reports');assert.equal(queue.data.reports[0].description,payload.description);
  assert.equal((await staff('/reports/'+receipt.report_id+'/decision',{
    decision:'approved',reason:'Contenido permitido en prueba',version:0})).status,200);
  const visible=await repo.loadReports(base,'real',territory,signal());
  assert.equal(visible.reports[0].publication_status,'approved');assert.ok(!('description' in visible.reports[0]));
  assert.equal((await repo.sendReport(base,payload,signal())).report_id,receipt.report_id);
  await stop();await start();
  assert.equal((await repo.loadReports(base,'real',territory,signal())).reports.length,1);
  assert.equal((await staff('/me')).status,200);
  assert.equal((await staff('/reports/'+receipt.report_id+'/decision',{
    decision:'withdrawn',reason:'Retiro de prueba',version:1})).status,200);
  assert.equal((await repo.loadReports(base,'real',territory,signal())).reports.length,0);
  assert.equal((await staff('/logout',{})).status,200);assert.equal((await staff('/reports')).status,401);
  const evidence={checked_at:new Date().toISOString(),scope:'API HTTP y repositorio móvil reales; base SQLite temporal, sin teléfonos físicos ni Gemini real.',
    channel, assertions:{public_channel_boundary:channel==='publico',anonymous_submission:true,pending_private:true,authenticated_review:true,public_projection:true,
      idempotent_retry:true,persists_after_restart:true,withdrawal_hides:true,logout_revokes:true},test_data:'synthetic_in_isolated_database'};
  await writeFile(new URL('result.json',temp),JSON.stringify(evidence,null,2)+'\n');
  console.log('OK moderación HTTP: privacidad, sesión, aprobación, reintento, reinicio, retiro y cierre.');
  console.log('Evidencia: '+fileURLToPath(new URL('result.json',temp)));
}finally{await stop();}
