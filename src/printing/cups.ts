import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { Commission } from "./config";
import { PrintFault, type Ticket, type State } from "./ledger";

type LiveState = Extract<State,"submitted"|"processing"|"held"|"stopped"|"queue_completed"|"cancelled"|"aborted">;
export interface Spooler {
  ready(c: Commission): Promise<void>;
  submit(c: Commission, id: string, pdf: Buffer): Promise<number>;
  inspect(t: Ticket): Promise<LiveState>;
  cancel(t: Ticket): Promise<void>;
}
const helper = fileURLToPath(new URL("./ipp.py",import.meta.url));
let active = 0;
const run = async (bin: string, args: string[], input?: Buffer) => {
  if (++active > 4) { active--; throw new PrintFault("cups_busy",429); }
  try {
    return await new Promise<string>((resolve,reject)=>{
      const child = execFile(bin,args,{timeout:5000,killSignal:"SIGKILL",maxBuffer:8192,
        env:{PATH:"/usr/bin:/bin",LC_ALL:"C",HOME:"/nonexistent",CUPS_SERVER:"/run/cups/cups.sock"}},
        (error,stdout)=>error ? reject(new PrintFault("cups_unavailable")) : resolve(stdout.trim()));
      child.stdin?.on("error",()=>{}); // Early exit / EPIPE: child result decides outcome.
      child.stdin?.end(input);
    });
  } finally { active--; }
};
const title = (id: string)=>`sticker-${id}`;
const probe = async (...args: string[])=>JSON.parse(await run("/usr/bin/python3",["-I",helper,...args]));
export const localCups: Spooler = {
  async ready(c) {
    if (await probe("ready",c.queue,c.deviceUri,c.media) !== "ready") throw new PrintFault("queue_not_ready");
  },
  async submit(c,id,pdf) {
    const text = await run("/usr/bin/lp",["-h","/run/cups/cups.sock","-d",c.queue,"-n","1","-t",title(id),
      "-o",`media=${c.media}`,"-o",`printer-resolution=${c.dpi}dpi`,"-o","print-scaling=none",
      "-o","sides=one-sided","-o","job-sheets=none,none","-o","number-up=1","-o","document-format=application/pdf","-"],pdf);
    const result = /^request id is ([A-Za-z0-9_-]+)-([1-9]\d{0,8}) \([01] file\(s\)\)$/.exec(text);
    if (!result || result[1] !== c.queue) throw new PrintFault("unknown_submission");
    return Number(result[2]);
  },
  async inspect(t) {
    const state = await probe("status",t.queue,String(t.cupsId),title(t.jobId));
    if (!["submitted","held","processing","stopped","cancelled","aborted","queue_completed"].includes(state)) throw new PrintFault("status_unavailable");
    return state as LiveState;
  },
  async cancel(t) { await probe("cancel",t.queue,String(t.cupsId),title(t.jobId)); },
};
