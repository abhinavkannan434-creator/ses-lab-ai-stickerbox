import { closeSync, constants, fsyncSync, fstatSync, mkdirSync, openSync, readFileSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { trustedDir } from "./config";

export const jobPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const states = ["reserved","submitted","processing","held","stopped","queue_completed","cancelled","aborted","physical_confirmed","unknown"] as const;
export type State = typeof states[number];
export interface Ticket { jobId: string; day: string; queue: string; rasterHash: string; state: State; cupsId?: number; }
export const terminal = (t: Ticket)=>["physical_confirmed","queue_completed","cancelled","aborted"].includes(t.state);
export class PrintFault extends Error {
  constructor(message: string, readonly status: 400|403|404|409|413|429|503 = 503) { super(message); }
}
function syncDir(p: string) {
  const f = openSync(p, "r");
  try { fsyncSync(f); } finally { closeSync(f); }
}
export function productionLedger() {
  const uid = process.getuid?.();
  if (!uid || process.platform !== "linux") throw new Error("unprivileged_linux_required");
  trustedDir("/var",0); trustedDir("/var/lib",0);
  trustedDir("/var/lib/ai-stickerbox",uid,true);
  return new Ledger("/var/lib/ai-stickerbox");
}

// Each mutation holds an exclusive filesystem lock through fsync + atomic replacement.
// Never time out/steal stale locks or reclaim ambiguous reservations automatically.
export class Ledger {
  constructor(readonly dir: string, private readonly flushDirectory = syncDir) {}
  private load(): Ticket[] {
    let fd: number;
    try { fd = openSync(join(this.dir,"print-ledger.json"), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)); }
    catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return []; throw e; }
    try {
      const st = fstatSync(fd);
      if (!st.isFile() || st.size > 1024*1024 || (process.platform === "linux" && (st.uid !== process.getuid?.() || (st.mode & 0o077)))) throw new Error("invalid_ledger");
      const records: Ticket[] = JSON.parse(readFileSync(fd,"utf8"));
      if (!Array.isArray(records) || records.length > 3000 || records.some(r => !r || !jobPattern.test(r.jobId) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.day) || !/^[a-f0-9]{64}$/.test(r.rasterHash) ||
        !/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(r.queue) || !states.includes(r.state) ||
        (r.cupsId !== undefined && (!Number.isSafeInteger(r.cupsId) || r.cupsId < 1)))) throw new Error("invalid_ledger");
      return records;
    } finally { closeSync(fd); }
  }
  get(id: string) { return this.load().find(r=>r.jobId===id); }
  pending() { return this.load().find(r=>!terminal(r)); }
  // Queue completion is not proof of output. Recover active jobs first, then
  // the newest completed job that still needs an adult to observe the label.
  recovery() {
    const rows = this.load();
    return rows.find(r=>!terminal(r)) ?? rows.slice().reverse().find(r=>r.state==="queue_completed");
  }
  private change(fn: (rows: Ticket[])=>Ticket) {
    const lock = join(this.dir,"print-ledger.lock");
    try { mkdirSync(lock,{mode:0o700}); } catch { throw new PrintFault("ledger_locked"); }
    try {
      const rows = this.load(), result = fn(rows);
      const next = join(this.dir,`print-ledger-${randomUUID()}.new`), fd = openSync(next,"wx",0o600);
      try { writeFileSync(fd,JSON.stringify(rows)); fsyncSync(fd); } finally { closeSync(fd); }
      renameSync(next,join(this.dir,"print-ledger.json"));
      this.flushDirectory(this.dir);
      return result;
    } finally { rmdirSync(lock); }
  }
  reserve(jobId: string, queue: string, rasterHash: string, cap: number) {
    return this.change(rows=>{
      if (rows.some(r=>r.jobId===jobId)) throw new PrintFault("already_reserved",409);
      const day = new Date().toISOString().slice(0,10);
      if (!Number.isInteger(cap) || cap < 1 || cap > 50 || rows.filter(r=>r.day===day).length >= cap) throw new PrintFault("daily_cap",429);
      if (rows.length >= 3000) throw new PrintFault("ledger_full");
      if (rows.some(r=>!terminal(r))) throw new PrintFault("printer_busy",409);
      const ticket: Ticket = {jobId,day,queue,rasterHash,state:"reserved"};
      rows.push(ticket); return ticket;
    });
  }
  update(previous: Ticket, state: State, cupsId = previous.cupsId) {
    return this.change(rows=>{
      const r = rows.find(row=>row.jobId===previous.jobId);
      if (!r || r.state !== previous.state || r.cupsId !== previous.cupsId) throw new PrintFault("status_changed",409);
      r.state = state; r.cupsId = cupsId; return r;
    });
  }
}
