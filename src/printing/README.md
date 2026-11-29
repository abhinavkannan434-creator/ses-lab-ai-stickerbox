# Adult-reviewed fixture printing

The child-facing simulation does not call this adapter. To integrate the physical path, mount these routes **inside** the authenticated `/api/admin` router, before mounting that router on the app:

```ts
// In the successful session + same-origin/CSRF middleware branch only:
c.set("adultAuthorized", true);
// At router construction:
admin.route("/printer", createPrinterRoutes(id => {
  const stored = jobs.get(id);
  return stored?.job.status === "preview" ? stored.approval : undefined;
}));
```

Declare `adultAuthorized: boolean` in the Hono router's `Variables` type. The named `printerRoutes` instance alternatively reads `printerApprovalLookup` from server-owned context. Never derive either context variable from request fields. Mounting the router alone grants no access.

| Relative route | Operation |
|---|---|
| `GET /jobs/:id/preview` | Revalidates the stored policy/job/fixture digest, then returns `previewUrl` (PNG data URL), `width`, `height`, `widthMm`, `heightMm`, `queue`, `dpi`, `media`, `rasterHash`, `confirmationToken`. Display that image and ask the adult to verify settings. No CUPS call. |
| `POST /jobs/:id/submit` | JSON `{confirm:true,rasterHash,confirmationToken}` from the latest preview, valid two minutes. No client-supplied paths, bytes, dimensions, destinations, commands or copy counts. |
| `GET /jobs/:id/status` | Read durable state; refresh a known nonterminal CUPS ID via IPP. An offline/purged/mismatched record yields an error, not success. |
| `GET /pending` | Recover the single outstanding ticket after a browser/service restart without exposing a history or gallery. |
| `POST /jobs/:id/cancel` | Discards an unsubmitted preview, or requests cancellation of its identified CUPS job and re-reads queue status. Already-fed stock cannot be recalled. |
| `POST /jobs/:id/confirm-output` | JSON `{confirm:true}` only after the adult sees the physical label. Queue completion alone never sets physical confirmation. |

`rasterHash` is SHA-256 of the displayed PNG. The single-page PDF embeds precisely those 1-bit samples, not a second SVG conversion. Centering, square artwork fit, white margins, grayscale threshold and optional 4×4 ordered dither are deterministic. Masters are grayscale derivatives of the original reviewed SVGs; both the actual source and uncompressed master are SHA-256 pinned. To regenerate the masters on a Windows developer workstation, run `src\imaging\build-masks.ps1`; review any changed digest and pixels before updating pins. On-device rendering requires no SVG parser, JS imaging dependency or Windows component.

**Commissioning (Linux only):** The process must be unprivileged. Require an adult-provisioned `/etc/ai-stickerbox/printer.json`, root owned, not group/world writable; its ancestors must be protected. Required fields: `commissioned: true`, `queue` (new managed local queue), `deviceUri` (exact detected `usb://` target), `media` (IPP supported keyword), `widthMm`, `heightMm`, `marginMm`, `dpi`, `threshold`, `dither` (boolean), `maxDailyPrints` (1–50). Do not use guessed stock, resolution or device identifiers. Local Linux CUPS through `/run/cups/cups.sock`, `/usr/bin/lp` and Debian `python3-cups` are required. No remote hosts, raw device writes or auto-print. If the driver doesn't expose its URI/selected media to the service, readiness fails; do not broaden service privileges to force it. Driver scaling, printable area, feed and single-copy behavior need validation on real stock.

Only manual submission needs `PRINT_ENABLED=true`, `AUTO_PRINT=false` and a positive `MAX_DAILY_PRINTS` ≤50. The lower of the two caps counts **attempts**, not successes, per UTC date. Disabling print blocks new submissions; monitoring and cancellation remain available to authenticated operators. Admin changes to the queue/device must only occur with the service paused and queue clear.

`/var/lib/ai-stickerbox` must be a service-owned `0700` directory on a local persistent filesystem supporting exclusive mkdir, rename and directory fsync. Keep the service clock accurate and this directory intact across upgrades. The ledger contains only opaque job IDs, raster hashes, UTC days, queue IDs/names and states, not label files, voice or prompts. CUPS/spooler history and job-file retention must be reviewed separately. The adapter will not send without a flushed reservation. Duplicate IDs are rejected, not retried. One outstanding job is allowed; refresh status to observe its terminal state. An uncertain submission, lost reply, stale lock, damaged ledger, vanished spooler record or 3,000-entry capacity requires offline adult reconciliation. **Never delete the ledger as a retry mechanism.** Stop new submissions, inspect the identified local queue and actual output, preserve durable dedup records, and reconcile before resuming.
