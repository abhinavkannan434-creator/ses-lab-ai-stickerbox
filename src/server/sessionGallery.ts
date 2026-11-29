import { randomUUID } from "node:crypto";
import type { Locale } from "../shared/contracts";

const retentionMinutes = 5;
interface Entry { fixtureId: string; locale: Locale; title: string; createdAt: string }

// Only references to reviewed artwork reach this store. Expiry also drops entries
// if the browser has been closed and no subsequent request arrives.
export class SessionGallery {
  private entries = new Map<string, Entry>();
  private timer?: NodeJS.Timeout;
  enable() {
    if (this.timer) return;
    this.timer = setTimeout(() => this.disable(), retentionMinutes * 60_000);
    this.timer.unref();
  }
  disable() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.entries.clear();
  }
  clear() { this.entries.clear(); }
  remove(id: string) { this.entries.delete(id); }
  get(id: string) { return this.entries.get(id); }
  add(fixtureId: string, locale: Locale, title: string) {
    if (!this.timer || this.entries.size >= 20) return;
    this.entries.set(randomUUID(), { fixtureId, locale, title, createdAt: new Date().toISOString() });
  }
  status() {
    return { enabled: !!this.timer, retentionMinutes, items: Array.from(this.entries,
      ([id, { title, createdAt }]) => ({ id, title, createdAt })) };
  }
}
