import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile,mkdtemp,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve,extname } from "node:path";
import { chromium } from "@playwright/test";
const root=resolve("docs");
const mime={".html":"text/html",".css":"text/css",".js":"application/javascript",".svg":"image/svg+xml",".png":"image/png"};
const server=createServer(async(req,res)=>{try{
 const path=resolve(root,"."+new URL(req.url,"http://127.0.0.1").pathname.replace(/\/$/,"/index.html"));
 assert.ok(path.startsWith(root+"/"));const data=await readFile(path);res.writeHead(200,{"content-type":mime[extname(path)]||"application/octet-stream"});res.end(data);
}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
const temp=await mkdtemp(join(tmpdir(),"sticker-web-"));
let browser;
try{
 browser=await chromium.launch();
 for(const [width,height] of [[1280,800],[390,844]]){
 const context=await browser.newContext({viewport:{width,height},acceptDownloads:true});
 const page=await context.newPage(),errors=[],external=[];
 page.on("pageerror",e=>errors.push(String(e)));
 await context.route("**/*",route=>{if(new URL(route.request().url()).origin!==base){external.push(route.request().url());return route.abort();}return route.continue();});
 await page.goto(base+"/");assert.equal(await page.locator(".choice").count(),9);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator("#idea").fill("a cat");await page.locator("#make").click();
 await page.locator("#label").waitFor({state:"visible"});
 const pixelCheck=await page.locator("#label").evaluate(canvas=>{const data=canvas.getContext("2d").getImageData(0,0,400,400).data;let black=0;for(let i=0;i<data.length;i+=4){if(data[i]===0)black++;else if(data[i]!==255)return false;if(data[i]!==data[i+1]||data[i]!==data[i+2]||data[i+3]!==255)return false;}return black>10&&black<80000;});
 assert.equal(pixelCheck,true);await page.locator("#simulate").click();assert.equal(await page.locator("#simulate").isDisabled(),true);
 assert.match(await page.locator("#message").innerText(),/No physical printer/);
 const event=page.waitForEvent("download");await page.locator("#pdf").click();const download=await event;
 const file=join(temp,"label-"+width+".pdf");await download.saveAs(file);const pdf=await readFile(file);assert.equal(pdf.subarray(0,8).toString(),"%PDF-1.4");
 assert.match(pdf.toString("latin1"),/\/BitsPerComponent 1/);assert.match(pdf.toString("latin1"),/\/MediaBox \[0 0 141\.7323 141\.7323\]/);
 if(width===1280&&process.env.DEMO_SCREENSHOT)await page.screenshot({path:process.env.DEMO_SCREENSHOT,fullPage:true});
 await page.locator("#idea").fill("cat and private@example.test");await page.locator("#make").click();assert.equal(await page.locator("#label").isHidden(),true);assert.equal(await page.locator("#pdf").isDisabled(),true);assert.equal(await page.locator("#idea").inputValue(),"");
 await page.locator("#language").selectOption("de");await page.locator("#idea").fill("eine Katze");await page.locator("#make").click();await page.locator("#label").waitFor({state:"visible"});
 assert.equal(await page.locator("#picture-name").innerText(),"Freundliche Katze");await page.locator("#reset").click();assert.equal(await page.locator("#label").isHidden(),true);
 for(const id of ["flower","rainbow","robot","apple","star","snail","sailboat","balloon"]){await page.locator('[data-fixture="'+id+'"]').click();await page.locator("#label").waitFor({state:"visible"});assert.equal(await page.locator("#pdf").isDisabled(),false);}
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await context.close();console.log("PASS: public web demo, "+width+" × "+height+", all nine pictures, EN/DE, PDF, refusal, reset, no external traffic");
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));await rm(temp,{recursive:true,force:true});}
