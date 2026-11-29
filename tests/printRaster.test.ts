import { inflateSync } from "node:zlib";
import { describe,it,expect } from "vitest";
import { geometry,labelPdf,png,renderLabel,sha256 } from "../src/imaging/raster";
import { readApprovedFixture,reviewedFixtures } from "../src/safety/fixtures";

const label = {widthMm:52,heightMm:70,marginMm:3,dpi:203,threshold:180,dither:false};
describe("bounded reviewed raster",()=>{
  it.each(reviewedFixtures.map(f=>f.id))("previews the exact compressed PDF image for %s",id=>{
    const r = renderLabel(readApprovedFixture(id)!,label), image = png(r);
    expect(r.width).toBe(416); expect(r.height).toBe(559);
    expect(r.bits.subarray(0,r.stride*24).every(b=>b===255)).toBe(true);
    expect(r.bits.some(b=>b!==255)).toBe(true);
    // Decode the actual PNG scanlines (filter 0) and PDF image, not their metadata alone.
    const pos = image.indexOf("IDAT");
    const rows = inflateSync(image.subarray(pos+4,pos+4+image.readUInt32BE(pos-4)));
    const packed = Buffer.alloc(r.bits.length);
    for(let y=0;y<r.height;y++) {
      expect(rows[y*(1+r.stride)]).toBe(0);
      rows.copy(packed,y*r.stride,y*(1+r.stride)+1,(y+1)*(1+r.stride));
    }
    const pdf = labelPdf(r,label), p = pdf.indexOf("stream\n")+7;
    const n = Number(/\/Length (\d+) >>\nstream\n$/.exec(pdf.subarray(0,p).toString())![1]);
    expect(inflateSync(pdf.subarray(p,p+n)).equals(packed)).toBe(true);
    expect(sha256(packed)).toBe(sha256(r.bits));
  });
  it("fails closed on substituted bytes or excessive stock sizes",()=>{
    expect(()=>renderLabel(Buffer.from("<svg/>"),label)).toThrow();
    expect(()=>renderLabel(Buffer.alloc(10000),label)).toThrow();
    expect(()=>geometry({...label,widthMm:160,dpi:600})).toThrow();
    expect(()=>geometry({...label,marginMm:NaN})).toThrow();
  });
});
