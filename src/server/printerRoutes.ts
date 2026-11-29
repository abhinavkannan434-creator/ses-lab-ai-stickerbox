import { Hono } from "hono";
import { jobPattern, PrintFault } from "../printing/ledger";
import { PrintService, type ApprovalLookup } from "../printing/service";

// The parent must set adultAuthorized *only* after its session + origin/CSRF checks.
// The resolver must return a stored approval only while that same job is in preview state.
type Env = {Variables:{adultAuthorized:boolean; adultSessionValid:()=>boolean; printerApprovalLookup:ApprovalLookup}};
async function body(req: Request): Promise<Record<string,unknown>> {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json" || !req.body)
    throw new PrintFault("json_required",400);
  const reader = req.body.getReader(), chunks: Uint8Array[] = [];
  let length = 0, expired = false;
  const deadline = setTimeout(()=>{expired=true; void reader.cancel().catch(()=>{});},3000);
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (expired) throw new PrintFault("request_timeout",400);
      if (done) break;
      length += value.length;
      if (length > 512) { void reader.cancel().catch(()=>{}); throw new PrintFault("request_too_large",413); }
      chunks.push(value);
    }
    const json: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!json || typeof json !== "object" || Array.isArray(json)) throw new Error();
    return json as Record<string,unknown>;
  } catch (e) { throw e instanceof PrintFault ? e : new PrintFault("invalid_request",400); }
  finally {clearTimeout(deadline);reader.releaseLock();}
}
export function createPrinterRoutes(lookup?: ApprovalLookup, service = new PrintService()) {
  const r = new Hono<Env>();
  r.use("*",async(c,next)=>{
    c.header("Cache-Control","no-store");
    const valid = c.get("adultSessionValid");
    if (c.get("adultAuthorized") !== true || typeof valid !== "function" || !valid()) return c.json({error:"adult_session_required"},403);
    return next();
  });
  r.use("/jobs/:id/*",async(c,next)=>{
    if (!jobPattern.test(c.req.param("id"))) return c.json({error:"invalid_job_id"},400);
    return next();
  });
  r.onError((e,c)=>e instanceof PrintFault ? c.json({error:e.message},e.status) : c.json({error:"printer_unavailable"},503));
  r.get("/pending",c=>c.json(service.pending()));
  r.get("/jobs/:id/preview",(c)=>c.json(service.preview(c.req.param("id"),lookup ?? c.get("printerApprovalLookup") ?? (()=>undefined))));
  r.post("/jobs/:id/submit",async(c)=>c.json(await service.submit(c.req.param("id"),lookup ?? c.get("printerApprovalLookup") ?? (()=>undefined),await body(c.req.raw),c.get("adultSessionValid")),201));
  r.get("/jobs/:id/status",async(c)=>c.json(await service.status(c.req.param("id"))));
  r.post("/jobs/:id/cancel",async(c)=>c.json(await service.cancel(c.req.param("id"))));
  r.post("/jobs/:id/confirm-output",async(c)=>c.json(await service.confirmOutput(c.req.param("id"),await body(c.req.raw),c.get("adultSessionValid"))));
  return r;
}
export const printerRoutes = createPrinterRoutes();
