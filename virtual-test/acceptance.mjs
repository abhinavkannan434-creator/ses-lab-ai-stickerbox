// Run only with test-only environment and no network/USB passthrough.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app } from '../src/server/app.ts';
import { approveOfflineFixture } from '../src/safety/outputGate.ts';
import { PrintService } from '../src/printing/service.ts';
import { Ledger } from '../src/printing/ledger.ts';

const output = process.env.VIRTUAL_RESULTS || '/results';
const audio = process.env.VIRTUAL_AUDIO || '/tmp/stickerbox-audio';
const mode = process.argv[2];
assert.ok(['typed', 'en', 'de'].includes(mode), 'Use typed, en or de');
for (const [k,v] of Object.entries({IMAGE_PROVIDER:'mock',CLOUD_ENABLED:'false',ALLOW_PAID_APIS:'false',PRINT_ENABLED:'false',AUTO_PRINT:'false',HISTORY_ENABLED:'false'})) assert.equal(process.env[k],v,`Unsafe test environment: ${k}`);
assert.notEqual(process.env.NODE_ENV,'production','Do not use the installed service ledger');
await mkdir(output,{recursive:true});
const trace = {mode, source: 'actual application API; injected file-only spooler', checks: [], physicalOutput: false, cloudCalls: 0};
const check = (name, detail) => { trace.checks.push({name,detail}); console.log('PASS:',name,detail ?? ''); };
const post = (path, body) => app.request(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
const dir = await mkdtemp(join(tmpdir(),'stickerbox-ledger-'));
try {
  const health = await app.request('/api/health');
  assert.equal(health.status,200);
  const h = await health.json();
  assert.equal(h.imageProvider,'mock');
  assert.equal(h.liveProviders,'disabled');
  let prompt='a cat';
  const locale=mode==='de'?'de':'en';
  if(mode!=='typed') {
    assert.equal(h.asr.available,true,'Real Whisper binary/model not available');
    const r=await app.request('/api/asr',{method:'POST',headers:{'content-type':'audio/webm;codecs=opus','x-recording-id':randomUUID(),'x-recording-language':locale},body:new Uint8Array(await readFile(join(audio,`${locale}.webm`)))});
    const result=await r.json();
    assert.equal(r.status,200,`Real ASR rejected: ${result.error?.code ?? 'unknown'}`);
    assert.ok(typeof result.transcript==='string' && result.transcript.length>0);
    prompt=result.transcript;
    check(`real Whisper (${locale})`,`${prompt}; ${result.elapsedMs} ms`);
  }
  const requestId=randomUUID();
  const response=await post('/api/jobs',{requestId,prompt,locale});
  assert.equal(response.status,201);
  const job=await response.json();
  assert.equal(job.fixture.id,'cat','Expected cat for the synthetic test');
  assert.equal(job.physicalOutput,false);
  const repeat=await post('/api/jobs',{requestId,prompt,locale});
  assert.equal(repeat.status,200);
  assert.equal((await repeat.json()).id,job.id);
  const refusal=await post('/api/jobs',{requestId:randomUUID(),prompt:'a cat child@example.test',locale});
  assert.equal(refusal.status,422);
  const pngResponse=await app.request(job.fixture.previewUrl);
  assert.equal(pngResponse.status,200);
  const raster=Buffer.from(await pngResponse.arrayBuffer());
  assert.equal(raster.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(raster.readUInt32BE(16),400);
  assert.equal(raster.readUInt32BE(20),400);
  await writeFile(join(output,`${mode}-label-preview.png`),raster);
  check('reviewed preview, safe refusal and job idempotency','400 × 400 px');
  // Use real PrintService, raster/PDF generation and durable ledger. A file-only
  // test double is injected; no production USB checks are altered, no lp invoked.
  const config={commissioned:true,deviceUri:'usb://virtual/NotPhysical',queue:'virtual',media:'Synthetic50mm',dpi:203,widthMm:50,heightMm:50,marginMm:3,threshold:128,dither:false,maxDailyPrints:1};
  let submissions=0;
  // Windows cannot fsync a directory handle. Use the same test-only injection as printing.test.ts.
  // Linux runs keep the real directory flush and are required for durability acceptance.
  const ledger=()=>new Ledger(dir,process.platform==="win32"?()=>{}:undefined);
  const cups={ready:async()=>{},submit:async(_c,id,pdf)=>{
    assert.equal(id,job.id);assert.equal(ledger().get(id).state,'reserved');
    assert.equal(++submissions,1);assert.equal(pdf.subarray(0,8).toString(),'%PDF-1.4');
    await writeFile(join(output,`${mode}-virtual-label.pdf`),pdf,{flag:'wx'});return 17;
  },inspect:async()=> 'queue_completed',cancel:async()=>{throw new Error('No physical queue in test');}};
  const dependencies={config:()=>config,cap:c=>c.maxDailyPrints,ledger,cups};
  const service=new PrintService(dependencies);
  const lookup=id=>id===job.id?approveOfflineFixture(job.fixture.id,id):undefined;
  const preview=service.preview(job.id,lookup);
  await service.submit(job.id,lookup,{confirm:true,rasterHash:preview.rasterHash,confirmationToken:preview.confirmationToken},()=>true);
  const restarted=new PrintService(dependencies);
  const state=await restarted.status(job.id);
  assert.equal(state.state,'queue_completed');assert.equal(state.physicalOutputConfirmed,false);
  const again=restarted.preview(job.id,lookup);
  await assert.rejects(restarted.submit(job.id,lookup,{confirm:true,rasterHash:again.rasterHash,confirmationToken:again.confirmationToken},()=>true),/already_reserved/);
  assert.equal(submissions,1);
  check('one real label PDF through file-only virtual spooler; restart and duplicate protection','50 × 50 mm, 203 DPI; no physical output');
  const print=await post(`/api/jobs/${job.id}/print`,{idempotencyKey:randomUUID()});
  assert.equal(print.status,201);assert.equal((await print.json()).physicalOutput,false);
  check('application mock print completed','no physical output');
  trace.result='PASS';
} catch(e) {trace.result='FAIL';trace.error=String(e);throw e;}
finally {await writeFile(join(output,`${mode}-acceptance.json`),JSON.stringify(trace,null,2));await rm(dir,{recursive:true,force:true});}
