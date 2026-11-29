import { Hono } from "hono";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { afterEach,describe,expect,it,vi } from "vitest";
import { approveOfflineFixture } from "../src/safety/outputGate";
import { createPrinterRoutes } from "../src/server/printerRoutes";
import { PrintService } from "../src/printing/service";
import { Ledger } from "../src/printing/ledger";
import { parseCommission, enabledCap, type Commission } from "../src/printing/config";
import type { Spooler } from "../src/printing/cups";

const id = "aa000000-0000-4000-8000-000000000001", id2 = id.replace(/1$/,"2");
const config: Commission = { commissioned:true,deviceUri:"usb://test/Fake",queue:"lab",media:"Test",dpi:203,
  widthMm:50,heightMm:65,marginMm:3,threshold:180,dither:false,maxDailyPrints:1 };
const dirs: string[] = [];
afterEach(()=>{ for (const dir of dirs.splice(0)) rmSync(dir,{recursive:true,force:true}); vi.unstubAllEnvs(); });
function setup() {
  const dir = join(process.cwd(),`.print-test-${randomUUID()}`); mkdirSync(dir,{mode:0o700}); dirs.push(dir);
  const ledger = ()=>new Ledger(dir,process.platform==="win32" ? ()=>{} : undefined);
  const c = {...config};
  const cups = {ready:vi.fn<Spooler["ready"]>().mockResolvedValue(undefined),submit:vi.fn<Spooler["submit"]>().mockResolvedValue(17),
    inspect:vi.fn<Spooler["inspect"]>().mockResolvedValue("submitted"),cancel:vi.fn<Spooler["cancel"]>().mockResolvedValue(undefined)};
  const deps = {config:()=>c,cap:(x: Commission)=>x.maxDailyPrints, cups, ledger};
  const service = new PrintService(deps), lookup = (key:string)=>approveOfflineFixture("cat",key);
  const confirm = (key=id)=>({confirm:true,...service.preview(key,lookup)});
  return {dir,ledger,c,cups,deps,service,lookup,confirm};
}
describe("adult-only CUPS jobs (injected spooler; no CUPS commands)",()=>{
  it("requires a parent-provided adult session; fixture IDs or uploads cannot authorize a job",async()=>{
    const {service,lookup,cups}=setup();
    const r=createPrinterRoutes(lookup,service);
    expect((await r.request(`/jobs/${id}/preview`)).status).toBe(403);
    const app = new Hono<{Variables:{adultAuthorized:boolean;adultSessionValid:()=>boolean}}>();
    app.use("*",async(c,next)=>{c.set("adultAuthorized",true);c.set("adultSessionValid",()=>true);await next();});
    app.route("/printer",createPrinterRoutes(()=>undefined,service));
    expect((await app.request(`/printer/jobs/${id}/preview?fixture=cat`)).status).toBe(409);
    expect(cups.submit).not.toHaveBeenCalled();
  });
  it("rejects stale/replayed/tampered confirmations, revoked approvals, changed commissioning",async()=>{
    const {service,lookup,c,cups,confirm}=setup(), body=confirm();
    for(const b of [{...body,confirm:false},{...body,rasterHash:"fake"},{...body,confirmationToken:"fake"}])
      await expect(service.submit(id,lookup,b)).rejects.toThrow("confirmation");
    await expect(service.submit(id2,lookup,body)).rejects.toThrow("confirmation");
    await expect(service.submit(id,()=>lookup(id2),body)).rejects.toThrow("not_approved");
    c.queue="other";
    await expect(service.submit(id,lookup,body)).rejects.toThrow("changed");
    expect(cups.submit).not.toHaveBeenCalled();
  });
  it("reserves durably before dispatch; concurrent requests and restart cannot dispatch a second copy",async()=>{
    const {service,lookup,deps,cups,confirm,ledger}=setup(), body=confirm();
    cups.submit.mockImplementation(async()=>{
      expect(ledger().get(id)?.state).toBe("reserved");
      return 17;
    });
    const both = await Promise.allSettled([service.submit(id,lookup,body),service.submit(id,lookup,body)]);
    expect(both.filter(r=>r.status==="fulfilled")).toHaveLength(1);
    const restarted = new PrintService(deps);
    expect(restarted.pending().pending?.jobId).toBe(id);
    await expect(restarted.submit(id,lookup,{confirm:true,...restarted.preview(id,lookup)})).rejects.toThrow("already_reserved");
    expect(cups.submit).toHaveBeenCalledTimes(1);
    cups.inspect.mockResolvedValue("queue_completed");
    expect((await restarted.status(id)).physicalOutputConfirmed).toBe(false);
    expect((await restarted.confirmOutput(id,{confirm:true})).physicalOutputConfirmed).toBe(true);
    await expect(service.submit(id2,lookup,confirm(id2))).rejects.toThrow("daily_cap");
  });
  it("blocks after an ambiguous submit, corrupt ledger or stale lock",async()=>{
    const {service,lookup,dir,cups,confirm,ledger,c}=setup();
    cups.submit.mockRejectedValue(new Error("lost reply"));
    await expect(service.submit(id,lookup,confirm())).rejects.toThrow("uncertain");
    expect(ledger().get(id)?.state).toBe("unknown");
    c.maxDailyPrints=2;
    await expect(service.submit(id2,lookup,confirm(id2))).rejects.toThrow("printer_busy");
    writeFileSync(join(dir,"print-ledger.json"),"junk");
    await expect(service.submit(id2,lookup,confirm(id2))).rejects.toThrow();
    mkdirSync(join(dir,"print-ledger.lock"));
    expect(()=>ledger().reserve(id2,"lab","0".repeat(64),2)).toThrow("locked");
    expect(cups.submit).toHaveBeenCalledTimes(1);
  });
  it("cancel during preflight blocks dispatch; accepted job cancel waits for actual IPP state",async()=>{
    const {service,lookup,cups,confirm}=setup();
    cups.ready.mockImplementationOnce(async()=>{await service.cancel(id);});
    await expect(service.submit(id,lookup,confirm())).rejects.toThrow("changed");
    expect(cups.submit).not.toHaveBeenCalled();
    await service.submit(id,lookup,confirm());
    cups.inspect.mockResolvedValue("processing");
    expect((await service.cancel(id)).state).toBe("processing");
    expect(cups.cancel).toHaveBeenCalledWith(expect.objectContaining({cupsId:17,jobId:id}));
    cups.inspect.mockResolvedValue("cancelled");
    expect((await service.status(id)).state).toBe("cancelled");
    await expect(service.confirmOutput(id,{confirm:true})).rejects.toThrow();
  });
  it("does not reserve or dispatch a print if adult authorization expires during queue preflight",async()=>{
    const {service,lookup,cups,confirm,ledger}=setup();
    let authorized=true;
    const body=confirm();
    cups.ready.mockImplementationOnce(async()=>{authorized=false;});
    await expect(service.submit(id,lookup,body,()=>authorized)).rejects.toThrow("adult_session_required");
    expect(ledger().get(id)).toBeUndefined();
    expect(cups.submit).not.toHaveBeenCalled();
  });
  it("recovers queue-completed but unobserved output after a restart without dispatching again",async()=>{
    const {service,lookup,deps,cups,confirm}=setup();
    await service.submit(id,lookup,confirm());
    cups.inspect.mockResolvedValue("queue_completed");
    await service.status(id);
    const restarted=new PrintService(deps);
    expect(restarted.pending().pending).toMatchObject({jobId:id,state:"queue_completed",physicalOutputConfirmed:false});
    await expect(restarted.confirmOutput(id,{confirm:true},()=>false)).rejects.toThrow("adult_session_required");
    await restarted.confirmOutput(id,{confirm:true});
    expect(restarted.pending().pending).toBeNull();
    expect(cups.submit).toHaveBeenCalledTimes(1);
  });
  it("requires explicit flags, known USB media and finite positive caps",()=>{
    expect(()=>parseCommission({...config,deviceUri:"ipp://other"})).toThrow();
    expect(()=>parseCommission({...config,queue:"-x"})).toThrow();
    vi.stubEnv("PRINT_ENABLED","false"); vi.stubEnv("AUTO_PRINT","false"); vi.stubEnv("MAX_DAILY_PRINTS","10");
    expect(()=>enabledCap(config)).toThrow();
    vi.stubEnv("PRINT_ENABLED","true"); expect(enabledCap(config)).toBe(1);
    vi.stubEnv("AUTO_PRINT","true"); expect(()=>enabledCap(config)).toThrow();
    vi.stubEnv("AUTO_PRINT","false"); vi.stubEnv("MAX_DAILY_PRINTS","0"); expect(()=>enabledCap(config)).toThrow();
  });
});
