import { accessSync, constants, statSync } from "node:fs";
import { isAbsolute } from "node:path";
import { runStage } from "../speech/local";
import { renderGrayMaster, type Label } from "./raster";

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PIXELS = 4194304;
const SIDE = 640;
type ImageHeader = { codec: "png" | "mjpeg"; width: number; height: number };
const invalid = () => new Error("invalid_quarantined_image");
function dimensions(codec: ImageHeader["codec"], width: number, height: number): ImageHeader {
  if (width < 1 || height < 1 || width > 4096 || height > 4096 || width * height > MAX_PIXELS) throw invalid();
  return {codec,width,height};
}

// Restrict native decoder input to bounded single-image candidates.
// These checks are not a full decoder, semantic classifier, or approval.
export function inspectImage(bytes: Buffer): ImageHeader {
  if (!Buffer.isBuffer(bytes) || bytes.length < 33 || bytes.length > MAX_BYTES) throw invalid();
  if (bytes.subarray(0,8).toString("hex")==="89504e470d0a1a0a") {
    if (bytes.readUInt32BE(8)!==13 || bytes.toString("ascii",12,16)!=="IHDR") throw invalid();
    const header=dimensions("png",bytes.readUInt32BE(16),bytes.readUInt32BE(20));
    let offset=8, idat=false;
    while (offset+12<=bytes.length) {
      const length=bytes.readUInt32BE(offset), type=bytes.toString("ascii",offset+4,offset+8);
      const end=offset+12+length;
      if (end>bytes.length || !/^[A-Za-z]{4}$/.test(type) ||
          ["acTL","fcTL","fdAT"].includes(type) || (type==="IHDR" && offset!==8)) throw invalid();
      if (type==="IDAT") idat=true;
      if (type==="IEND") {
        if (length!==0 || !idat || end!==bytes.length) throw invalid();
        return header;
      }
      offset=end;
    }
    throw invalid();
  }
  if (bytes[0]!==255 || bytes[1]!==216 || bytes.readUInt16BE(bytes.length-2)!==0xffd9) throw invalid();
  let i=2, header: ImageHeader | undefined;
  while (i<bytes.length-2) {
    if (bytes[i++]!==255) throw invalid();
    while (i<bytes.length && bytes[i]===255) i++;
    const marker=bytes[i++];
    if (marker===0xda) {
      if (!header || i+2>bytes.length || bytes.readUInt16BE(i)<6 || i+bytes.readUInt16BE(i)>=bytes.length-2) throw invalid();
      return header;
    }
    if (marker===0 || marker===1 || marker===0xd8 || marker===0xd9 || (marker>=0xd0 && marker<=0xd7) || i+2>bytes.length) throw invalid();
    const length=bytes.readUInt16BE(i);
    if (length<2 || i+length>bytes.length-2) throw invalid();
    if ([0xc0,0xc1,0xc2].includes(marker)) {
      if (header || length<11 || bytes[i+2]!==8) throw invalid();
      const components=bytes[i+7];
      if (![1,3].includes(components) || length!==8+3*components) throw invalid();
      header=dimensions("mjpeg",bytes.readUInt16BE(i+5),bytes.readUInt16BE(i+3));
    } else if (marker>=0xc0 && marker<=0xcf && ![0xc4,0xc8,0xcc].includes(marker)) throw invalid();
    i+=length;
  }
  throw invalid();
}

// Preserve aspect ratio, composite transparent pixels against white, and retain
// a fixed 640x640 grayscale master. No file writes or external calls.
export function grayMaster(rgba: Buffer, width: number, height: number): Buffer {
  dimensions("png",width,height);
  if (!Number.isInteger(width)||!Number.isInteger(height)||rgba.length!==width*height*4) throw invalid();
  const result=Buffer.alloc(SIDE*SIDE,255);
  const scale=SIDE/Math.max(width,height), w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(height*scale));
  const left=Math.floor((SIDE-w)/2), top=Math.floor((SIDE-h)/2);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const p=(Math.floor((y+0.5)*height/h)*width+Math.floor((x+0.5)*width/w))*4;
    const luma=(77*rgba[p]+150*rgba[p+1]+29*rgba[p+2]+128)>>8, a=rgba[p+3];
    result[(top+y)*SIDE+left+x]=Math.round((luma*a+255*(255-a))/255);
  }
  return result;
}

export function decoderAvailable() {
  const bin=process.env.FFMPEG_BIN ?? "/usr/bin/ffmpeg";
  try {
    if (!isAbsolute(bin) || !statSync(bin).isFile()) return false;
    accessSync(bin,constants.X_OK);
    return true;
  } catch {return false;}
}
let busy=false;
// Research-only: never import this as an authorization decision. It does not
// expose images to the kiosk, persist provider data, or invoke a spooler.
export async function decodeQuarantinedImage(bytes: Buffer, signal?: AbortSignal) {
  const header=inspectImage(bytes);
  if (!decoderAvailable()) throw new Error("image_decoder_unavailable");
  if (busy) throw new Error("image_decoder_busy");
  const deadline=AbortSignal.timeout(10000), combined=signal?AbortSignal.any([signal,deadline]):deadline;
  combined.throwIfAborted();
  busy=true;
  const input=Buffer.from(bytes);
  let rgba: Buffer|undefined;
  try {
    rgba=await runStage(process.env.FFMPEG_BIN ?? "/usr/bin/ffmpeg",[
      "-nostdin","-v","error","-xerror","-err_detect","explode",
      "-max_alloc","67108864","-protocol_whitelist","pipe","-codec_whitelist",header.codec,
      "-max_pixels",String(MAX_PIXELS),"-threads","1","-noautorotate",
      "-f","image2pipe","-c:v",header.codec,"-i","pipe:0","-map","0:v:0",
      "-frames:v","1","-an","-sn","-dn","-filter_threads","1","-threads","1",
      "-pix_fmt","rgba","-f","rawvideo","pipe:1"
    ],input,header.width*header.height*4,combined);
    return {header, master:grayMaster(rgba,header.width,header.height)};
  } catch {
    throw new Error(combined.aborted?"image_decode_cancelled_or_timeout":"image_decode_failed");
  } finally {input.fill(0);rgba?.fill(0);busy=false;}
}

export async function prepareQuarantinedLabel(bytes: Buffer, label: Label, signal?: AbortSignal) {
  const {header,master}=await decodeQuarantinedImage(bytes,signal);
  try {return {status:"quarantined" as const,header,raster:renderGrayMaster(master,label)};}
  finally {master.fill(0);}
}
