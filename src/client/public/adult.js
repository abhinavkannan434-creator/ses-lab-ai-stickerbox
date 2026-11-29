"use strict";
const login = document.querySelector("#login");
const logout = document.querySelector("#logout");
const statusText = document.querySelector("#status");
const pin = document.querySelector("#pin");
let jobId = location.hash.slice(1);
const printer = document.querySelector("#printer");
const canvas = document.querySelector("#raster");
const submitLabel = document.querySelector("#submit-label");
const confirmLabel = document.querySelector("#confirm-label");
const printMessage = document.querySelector("#print-message");
let approval;
let expiryTimer;
const adultTools = document.querySelector("#adult-tools");
const diagnostics = document.querySelector("#diagnostics");
const saveDiagnostics = document.querySelector("#save-diagnostics");
const galleryState = document.querySelector("#gallery-state");
const galleryToggle = document.querySelector("#gallery-toggle");
const galleryClear = document.querySelector("#gallery-clear");
const galleryItems = document.querySelector("#gallery-items");
let report, galleryEnabled = false;
let recoveryJob, recoveryMode = false;
const recoveryState = document.querySelector("#recovery-state");
const resumePrinter = document.querySelector("#resume-printer");
const previewButton = document.querySelector("#preview");
function show(authorized, message) {
  login.hidden = authorized;
  logout.hidden = !authorized;
  statusText.textContent = message;
  printer.hidden = !authorized || !/^[0-9a-f-]{36}$/.test(jobId);
  adultTools.hidden = !authorized;
  if (!authorized) {
    resetPreview();
    report = undefined;
    recoveryJob = undefined;
    resumePrinter.hidden = true;
    recoveryState.textContent = "";
    saveDiagnostics.disabled = galleryToggle.disabled = true;
    diagnostics.replaceChildren();
    galleryItems.replaceChildren();
    galleryState.textContent = "";
    printMessage.textContent = "";
  }
  clearTimeout(expiryTimer);
  if (authorized) expiryTimer = setTimeout(() => refresh(), 300000);
}
async function refresh() {
  try {
    const r = await fetch("/api/admin/session", { cache: "no-store" });
    show(r.ok, r.ok ? "Adult session active." : "Locked / Gesperrt");
    if (r.ok) await Promise.all([readDiagnostics(), galleryAction(), readPending()]);
  } catch {
    show(false, "Cannot reach local service.");
  }
}
login.addEventListener("submit", async event => {
  event.preventDefault();
  const body = pin.value;
  pin.value = "";
  try {
    const r = await fetch("/api/admin/login", {
      method: "POST", headers: { "content-type": "text/plain", "x-stickerbox-admin": "1" }, body
    });
    if (r.ok) return refresh();
    show(false, r.status === 503 ? "No usable PIN. Run the local PIN setup on the Pi." :
      r.status === 429 ? "Please wait five minutes before retrying." : "Not unlocked.");
  } catch { show(false, "Cannot reach local service."); }
});

function resetPreview() {
  approval = undefined;
  submitLabel.hidden = true;
  confirmLabel.hidden = true;
  canvas.hidden = true;
  canvas.width = canvas.height = 1;
}
async function printerAction(action) {
  const buttons = printer.querySelectorAll("button");
  buttons.forEach(b => { b.disabled = true; });
  try {
    if (recoveryMode && (action === "preview" || action === "submit")) return;
    const read = action === "preview" || action === "status";
    const body = action === "submit" ? { ...approval, confirm: true } :
      action === "confirm-output" ? { confirm: true } : {};
    resetPreview();
    const response = await fetch(`/api/admin/printer/jobs/${jobId}/${action}`, {
      method: read ? "GET" : "POST", cache: "no-store",
      headers: { "content-type": "application/json", "x-stickerbox-admin": "1" },
      body: read ? undefined : JSON.stringify(body)
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 401) await refresh();
      printMessage.textContent = `Printer: ${typeof data.error === "string" ? data.error : "unavailable"}.`;
      return;
    }
    if (action === "preview") {
      if (!data.previewUrl.startsWith("data:image/png;base64,") || data.previewUrl.length > 2000000)
        throw new Error();
      const bytes = Uint8Array.from(atob(data.previewUrl.split(",")[1]), c => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], {type:"image/png"}));
      if (printer.hidden) { bitmap.close(); return; }
      canvas.width = bitmap.width; canvas.height = bitmap.height;
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      bitmap.close();
      canvas.hidden = false;
      approval = { rasterHash: data.rasterHash, confirmationToken: data.confirmationToken };
      submitLabel.hidden = false;
      printMessage.textContent = `${data.widthMm} × ${data.heightMm} mm, ${data.dpi} dpi · ${data.queue} · ${data.media}`;
    } else {
      const queueId = Number.isSafeInteger(data.cupsId) ? `CUPS job ${data.cupsId} · ` : "";
      printMessage.textContent = `${queueId}${data.state}. Physical output ${data.physicalOutputConfirmed ? "confirmed by operator" : "not confirmed"}.`;
      confirmLabel.hidden = data.state !== "queue_completed";
      if (data.state === "unknown" || data.state === "reserved") {
        printMessage.textContent += " Do not retry. Ask an adult to inspect the printer queue and commissioning ledger.";
      }
      void readPending();
    }
  } catch {
    printMessage.textContent = "Could not verify printer response. Check queue; do not resubmit.";
  } finally { buttons.forEach(b => { b.disabled = false; }); }
}
for (const [id, action] of Object.entries({
  preview:"preview", queue:"status", "submit-label":"submit",
  "cancel-label":"cancel", "confirm-label":"confirm-output"
})) document.getElementById(id).addEventListener("click", () => printerAction(action));
logout.addEventListener("click", async () => {
  try {
    const r = await fetch("/api/admin/logout", { method: "POST", headers: { "x-stickerbox-admin": "1" } });
    if (!r.ok && r.status !== 401) throw new Error();
    show(false, "Locked / Gesperrt");
  } catch { statusText.textContent = "Could not confirm logout. Do not leave the kiosk unattended."; }
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) void refresh(); });

async function adminRequest(path, method = "GET") {
  const response = await fetch("/api/admin/" + path, {
    method, cache: "no-store", headers: { "x-stickerbox-admin": "1" },
  });
  if (response.status === 401) show(false, "Session expired. Unlock again.");
  if (!response.ok) throw new Error("Request unavailable");
  return response.json();
}
async function readPending() {
  recoveryJob = undefined;
  resumePrinter.hidden = true;
  try {
    const {pending} = await adminRequest("printer/pending");
    if (adultTools.hidden) return;
    if (!pending) { recoveryState.textContent = "No unresolved printer job."; return; }
    if (typeof pending.jobId !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(pending.jobId)) throw new Error();
    const states = ["reserved","submitted","processing","held","stopped","queue_completed","unknown"];
    if (!states.includes(pending.state)) throw new Error();
    recoveryJob = pending.jobId;
    recoveryState.textContent = `Existing job: ${pending.state}. Physical output not confirmed. Inspect; do not reprint.`;
    resumePrinter.hidden = false;
  } catch {
    if (!adultTools.hidden) recoveryState.textContent = "Queue recovery unavailable. Check commissioning or the local printer ledger before retrying.";
  }
}
document.querySelector("#check-pending").addEventListener("click", readPending);
resumePrinter.addEventListener("click", async () => {
  if (!recoveryJob || adultTools.hidden) return;
  jobId = recoveryJob;
  recoveryMode = true;
  history.replaceState(null, "", "#" + jobId);
  printer.hidden = false;
  previewButton.hidden = true;
  await printerAction("status");
  printer.scrollIntoView();
});
async function readDiagnostics() {
  report = undefined;
  saveDiagnostics.disabled = true;
  try {
    const result = await adminRequest("diagnostics");
    if (adultTools.hidden) return;
    const fields = ["platform", "architecture", "printer", "asr", "cloud", "history"];
    if (!fields.every(key => typeof result[key] === "string")) throw new Error("Missing field");
    report = Object.fromEntries(fields.map(key => [key, result[key]]));
    diagnostics.replaceChildren();
    for (const [key, value] of Object.entries(report)) {
      const label = document.createElement("dt"), detail = document.createElement("dd");
      label.textContent = key.toUpperCase();
      detail.textContent = value;
      diagnostics.append(label, detail);
    }
    saveDiagnostics.disabled = false;
  } catch { diagnostics.textContent = "Diagnostics unavailable. Run the local doctor command."; }
}
document.querySelector("#check-diagnostics").addEventListener("click", readDiagnostics);
saveDiagnostics.addEventListener("click", () => {
  if (!report || adultTools.hidden) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], {type: "application/json"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "stickerbox-diagnostics.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
async function galleryAction(action = "") {
  const suffix = action ? "/" + action : "";
  try {
    const data = await adminRequest("history" + suffix, action ? "POST" : "GET");
    if (adultTools.hidden) return;
    if (action.endsWith("/reprint")) {
      if (!/^[0-9a-f-]{36}$/.test(data.id)) throw new Error("Invalid job");
      jobId = data.id;
      recoveryMode = false;
      previewButton.hidden = false;
      history.replaceState(null, "", "#" + jobId);
      printer.hidden = false;
      await printerAction("preview");
      printer.scrollIntoView();
      return;
    }
    galleryEnabled = data.enabled === true;
    galleryState.textContent = galleryEnabled ? `Approved stickers kept in memory for ${data.retentionMinutes} minutes.` : "Off. No stickers are being saved.";
    galleryToggle.textContent = galleryEnabled ? "Turn off and clear" : "Enable short session history";
    galleryToggle.disabled = false;
    galleryClear.hidden = !data.items.length;
    galleryItems.replaceChildren();
    for (const item of data.items) {
      if (!/^[0-9a-f-]{36}$/.test(item.id)) continue;
      const row = document.createElement("li");
      row.textContent = item.title + " ";
      for (const [name, verb] of [["Preview reprint", "reprint"], ["Delete", "delete"]]) {
        const button = document.createElement("button");
        button.type = "button"; button.textContent = name;
        button.addEventListener("click", () => { button.disabled = true; void galleryAction(item.id + "/" + verb); });
        row.append(button);
      }
      galleryItems.append(row);
    }
  } catch {
    galleryState.textContent = "Gallery unavailable. Refresh before trying again.";
    galleryItems.replaceChildren();
    galleryClear.hidden = true;
    galleryToggle.disabled = true;
  }
}
galleryToggle.addEventListener("click", () => galleryAction(galleryEnabled ? "disable" : "enable"));
galleryClear.addEventListener("click", () => galleryAction("clear"));
document.querySelector("#gallery-refresh").addEventListener("click", () => galleryAction());
void refresh();
