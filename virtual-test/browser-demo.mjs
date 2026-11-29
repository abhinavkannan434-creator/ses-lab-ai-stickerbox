import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
const mode=process.argv[2];
assert.ok(['typed','en','de'].includes(mode));
const results=process.env.VIRTUAL_RESULTS||'/results';
const audio=process.env.VIRTUAL_AUDIO||'/tmp/stickerbox-audio';
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
const url=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,['--import','tsx','src/server/main.ts'],{env:{PATH:process.env.PATH,PORT:String(port),IMAGE_PROVIDER:'mock',ASR_PROVIDER:mode==='typed'?'unavailable':'local',FFMPEG_BIN:process.env.FFMPEG_BIN,WHISPER_BIN:process.env.WHISPER_BIN,WHISPER_MODEL:process.env.WHISPER_MODEL,CLOUD_ENABLED:'false',ALLOW_PAID_APIS:'false',PRINT_ENABLED:'false',AUTO_PRINT:'false',HISTORY_ENABLED:'false'},stdio:['ignore','pipe','inherit']});
const exited=once(child,'exit');
let browser;
const offsite=[];
const report={mode,result:'FAIL',viewport:'1280x800',offsite,physicalOutput:false};
try {
  await Promise.race([once(child.stdout,'data'),exited.then(()=>{throw new Error('Server exited')}),sleep(15000,undefined,{ref:false}).then(()=>{throw new Error('Startup timeout')})]);
  const h=await (await fetch(url+'/api/health')).json();assert.equal(h.imageProvider,'mock');
  if(mode!=='typed') assert.equal(h.asr.available,true);
  browser=await chromium.launch({headless:true,args:mode==='typed'?[]:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',`--use-file-for-fake-audio-capture=${join(audio,mode+'.wav')}`]});
  const context=await browser.newContext({viewport:{width:1280,height:800},hasTouch:true,locale:mode==='de'?'de-DE':'en-US',permissions:['microphone']});
  await context.route('**/*',route=>{const target=new URL(route.request().url());if(/^https?:$/.test(target.protocol)&&target.origin!==url){offsite.push(target.origin);return route.abort();}return route.continue();});
  const page=await context.newPage();
  const health=page.waitForResponse(r=>r.url().endsWith('/api/health')&&r.ok());
  await page.goto(url);await health;
  await page.locator('#language').selectOption(mode==='de'?'de':'en');
  await page.screenshot({path:join(results,`${mode}-01-home.png`),fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(mode==='typed') {await page.locator('#idea').fill('a cat');await page.locator('#make').click();}
  else {
    await page.locator('#open-recording').click();
    await page.locator('#hold-to-talk[aria-pressed="true"]').waitFor({timeout:10000});
    await page.screenshot({path:join(results,`${mode}-02-recording.png`)});
    // Synthetic recording only: the known phrase is followed by silence.
    await sleep(4500);
    const recognition=page.waitForResponse(r=>r.url().endsWith('/api/asr')&&r.request().method()==='POST',{timeout:75000});
    await page.locator('#toggle-recording').click();
    const response=await recognition;assert.equal(response.status(),200,`Browser ASR status ${response.status()}`);
    const data=await response.json();report.transcript=data.transcript;report.transcriptionMs=data.elapsedMs;
    assert.ok(data.transcript);
    const text=page.locator('#fallback-idea');await text.waitFor();assert.equal(await text.inputValue(),data.transcript);
    await page.screenshot({path:join(results,`${mode}-03-transcript.png`)});
    await page.locator('#fallback-submit').click();
  }
  const print=page.locator('#mock-print');await print.waitFor({timeout:15000});
  await page.locator('.sticker-art').waitFor();await page.waitForFunction(()=>{const img=document.querySelector('.sticker-art');return img?.complete&&img.naturalWidth>0;});
  await page.screenshot({path:join(results,`${mode}-04-preview.png`)});
  page.once('dialog',d=>d.accept());
  const complete=page.waitForResponse(r=>r.request().method()==='POST'&&/\/api\/jobs\/[^/]+\/print$/.test(r.url()));
  await print.click();const r=await complete;assert.equal(r.status(),201);assert.equal((await r.json()).physicalOutput,false);
  await page.locator('#start-again').waitFor();
  await page.screenshot({path:join(results,`${mode}-05-mock-print.png`)});
  assert.deepEqual(offsite,[]);report.result='PASS';
  console.log(`PASS: browser ${mode}, 1280 × 800, mock printing, no external traffic`);
} catch(e) {report.error=String(e);throw e;}
finally {if(browser)await browser.close();child.kill();await exited;await writeFile(join(results,`${mode}-browser.json`),JSON.stringify(report,null,2));}
