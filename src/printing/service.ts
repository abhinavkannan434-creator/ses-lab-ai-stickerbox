import { randomBytes } from "node:crypto";
import { renderLabel, labelPdf, png, sha256 } from "../imaging/raster";
import { readApprovedPreview, type FixtureApproval } from "../safety/outputGate";
import { configuration, enabledCap, parseCommission, type Commission } from "./config";
import { localCups, type Spooler } from "./cups";
import { productionLedger, PrintFault, terminal, type Ledger, type Ticket } from "./ledger";

export type ApprovalLookup = (jobId: string)=>FixtureApproval | undefined;
interface Dependencies {
  config(): Commission; cap(c: Commission): number; ledger(): Ledger; cups: Spooler;
}
const defaults: Dependencies = { config: configuration, cap: enabledCap, ledger: productionLedger, cups: localCups };
const describe = (t: Ticket)=>({...t,physicalOutputConfirmed:t.state==="physical_confirmed"});

export class PrintService {
  private readonly previews = new Map<string,{ hash: string; settings: string; token: string; expires: number }>();
  constructor(private readonly d: Dependencies = defaults) {}
  private source(id: string, lookup: ApprovalLookup) {
    const approval = lookup(id), bytes = approval && readApprovedPreview(approval,id);
    if (!bytes) throw new PrintFault("job_not_approved",409);
    return bytes;
  }
  private prepare(id: string, lookup: ApprovalLookup) {
    const bytes = this.source(id,lookup), c = parseCommission(this.d.config());
    const raster = renderLabel(bytes,c), image = png(raster);
    return { c, raster, image, hash: sha256(image), settings: sha256(JSON.stringify(c)), sourceHash: sha256(bytes) };
  }
  preview(id: string, lookup: ApprovalLookup) {
    const {c,raster,image,hash,settings} = this.prepare(id,lookup);
    const token = randomBytes(24).toString("hex");
    this.previews.delete(id);
    if (this.previews.size >= 100) this.previews.delete(this.previews.keys().next().value!);
    this.previews.set(id,{hash,settings,token,expires:Date.now()+120000});
    return { jobId:id,queue:c.queue,media:c.media,width:raster.width,height:raster.height,
      widthMm:c.widthMm,heightMm:c.heightMm,dpi:c.dpi,rasterHash:hash,confirmationToken:token,
      previewUrl:`data:image/png;base64,${image.toString("base64")}` };
  }
  async submit(id: string, lookup: ApprovalLookup, body: Record<string,unknown>, authorized: () => boolean = () => true) {
    if (!authorized()) throw new PrintFault("adult_session_required",403);
    const p = this.previews.get(id);
    if (!p || p.expires <= Date.now() || body.confirm !== true || body.rasterHash !== p.hash || body.confirmationToken !== p.token)
      throw new PrintFault("preview_confirmation_required",409);
    const {c,raster,hash,settings,sourceHash} = this.prepare(id,lookup);
    if (settings !== p.settings || hash !== p.hash) throw new PrintFault("preview_changed",409);
    this.d.cap(c);
    const ledger = this.d.ledger();
    if (ledger.get(id)) throw new PrintFault("already_reserved",409);
    const pdf = labelPdf(raster,c);
    await this.d.cups.ready(c);
    // Re-check all mutable authorities after asynchronous preflight, immediately before reservation/dispatch.
    if (sha256(this.source(id,lookup)) !== sourceHash || sha256(JSON.stringify(this.d.config())) !== settings ||
        this.previews.get(id) !== p || p.expires <= Date.now()) throw new PrintFault("preview_changed",409);
    if (!authorized()) throw new PrintFault("adult_session_required",403);
    const t = ledger.reserve(id,c.queue,hash,this.d.cap(c));
    this.previews.delete(id);
    let cupsId: number;
    try { cupsId = await this.d.cups.submit(c,id,pdf); }
    catch {
      ledger.update(t,"unknown");
      throw new PrintFault("submission_uncertain_do_not_retry");
    }
    return describe(ledger.update(t,"submitted",cupsId));
  }
  private ticket(id: string) {
    const ledger = this.d.ledger(), t = ledger.get(id);
    if (!t) throw new PrintFault("no_print_record",404);
    return {ledger,t};
  }
  pending() {
    const t = this.d.ledger().recovery();
    return {pending:t ? describe(t) : null};
  }
  async status(id: string) {
    const {ledger,t} = this.ticket(id);
    if (terminal(t) || !t.cupsId) return describe(t);
    const state = await this.d.cups.inspect(t);
    return describe(state === t.state ? t : ledger.update(t,state));
  }
  async cancel(id: string) {
    const pending = this.previews.delete(id), ledger = this.d.ledger(), t = ledger.get(id);
    if (!t && pending) return {state:"preview_discarded",physicalOutputConfirmed:false};
    if (!t) throw new PrintFault("no_print_record",404);
    if (!t.cupsId || terminal(t)) throw new PrintFault("cannot_cancel",409);
    await this.d.cups.cancel(t);
    return this.status(id);
  }
  async confirmOutput(id: string, body: Record<string,unknown>, authorized: () => boolean = () => true) {
    if (!authorized()) throw new PrintFault("adult_session_required",403);
    if (body.confirm !== true) throw new PrintFault("confirmation_required",400);
    await this.status(id);
    if (!authorized()) throw new PrintFault("adult_session_required",403);
    const {ledger,t} = this.ticket(id);
    if (t.state !== "queue_completed") throw new PrintFault("queue_not_completed",409);
    return describe(ledger.update(t,"physical_confirmed"));
  }
}
