import { describe,expect,it } from "vitest";
import { execFileSync } from "node:child_process";
import { decodeQuarantinedImage, decoderAvailable, grayMaster, inspectImage, prepareQuarantinedLabel } from "../src/imaging/quarantinedImage";
import { png, labelPdf, renderLabel, sha256 } from "../src/imaging/raster";
import { readApprovedFixture } from "../src/safety/fixtures";
const label={widthMm:50,heightMm:50,marginMm:3,dpi:203,threshold:128,dither:false};
const source=()=>png(renderLabel(readApprovedFixture("cat")!,label));
describe("quarantined image research pipeline",()=>{
  it("rejects malformed, oversized, animated and trailing data before native decoding",()=>{
    const valid=source();
    expect(inspectImage(valid)).toEqual({codec:"png",width:400,height:400});
    const bomb=Buffer.from(valid);bomb.writeUInt32BE(5000,16);
    const animation=Buffer.from(valid);animation.write("acTL",37,"ascii");
    for(const bytes of [Buffer.alloc(64),bomb,animation,valid.subarray(0,-5),Buffer.concat([valid,Buffer.from("x")]),Buffer.alloc(8*1024*1024+1)]) expect(()=>inspectImage(bytes)).toThrow();
  });
  it("preserves aspect ratio and composites transparency onto white",()=>{
    const master=grayMaster(Buffer.from([0,0,0,255,0,0,0,0]),2,1);
    expect(master[0]).toBe(255);
    expect(master[320*640+100]).toBe(0);
    expect(master[320*640+500]).toBe(255);
    expect(()=>grayMaster(Buffer.alloc(4),2,1)).toThrow();
  });
  it("does not allow generated PNG through the reviewed offline raster path",()=>{
    expect(()=>renderLabel(source(),label)).toThrow("not_reviewed");
  });
  it.skipIf(!decoderAvailable())("decodes real PNG and JPEG, generates monochrome research labels but never approves",async()=>{
    const input=source();
    const jpeg=execFileSync(process.env.FFMPEG_BIN??"/usr/bin/ffmpeg",["-v","error","-f","image2pipe","-c:v","png","-i","pipe:0","-frames:v","1","-threads","1","-c:v","mjpeg","-f","image2pipe","pipe:1"],{input,timeout:10000,maxBuffer:8*1024*1024});
    expect(inspectImage(jpeg)).toEqual({codec:"mjpeg",width:400,height:400});
    for(const bytes of [input,jpeg]){
      const prepared=await prepareQuarantinedLabel(bytes,label);
      expect(prepared.status).toBe("quarantined");
      expect(prepared.raster.width).toBe(400);
      expect(prepared.raster.bits.some(b=>b!==255)).toBe(true);
      expect(labelPdf(prepared.raster,label).subarray(0,8).toString()).toBe("%PDF-1.4");
      expect(sha256(png(prepared.raster))).toMatch(/^[a-f0-9]{64}$/);
    }
    const controller=new AbortController();controller.abort();
    await expect(decodeQuarantinedImage(input,controller.signal)).rejects.toThrow();
  },30000);
});
