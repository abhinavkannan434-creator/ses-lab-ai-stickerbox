"use strict";
const login = document.querySelector("#login");
const logout = document.querySelector("#logout");
const statusText = document.querySelector("#status");
const pin = document.querySelector("#pin");
const jobId = location.hash.slice(1);
const printer = document.querySelector("#printer");
const canvas = document.querySelector("#raster");
const submitLabel = document.querySelector("#submit-label");
const confirmLabel = document.querySelector("#confirm-label");
const printMessage = document.querySelector("#print-message");
let approval;
let expiryTimer;
function show(authorized, message) {
  login.hidden = authorized;
  logout.hidden = !authorized;
  statusText.textContent = message;
  printer.hidden = !authorized || !/^[0-9a-f-]{36}$/.test(jobId);
  if (!authorized) resetPreview();
  clearTimeout(expiryTimer);
  if (authorized) expiryTimer = setTimeout(() => refresh(), 300000);
}
async function refresh() {
  try {
    const r = await fetch("/api/admin/session", { cache: "no-store" });
    show(r.ok, r.ok ? "Adult session active. Cloud and history are off." : "Locked / Gesperrt");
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
      printMessage.textContent = `Printer: ${data.state}. Physical output ${data.physicalOutputConfirmed ? "confirmed by operator" : "not confirmed"}.`;
      confirmLabel.hidden = data.state !== "queue_completed";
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
void refresh();
