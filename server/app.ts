import { Db } from './db.ts';
import { mergeSettings, type Perm, type Settings } from '../shared/settings.ts';

export class ApiError extends Error {
  status: number; data: Record<string, unknown>;
  constructor(status: number, message: string, data: Record<string, unknown> = {}) { super(message); this.status = status; this.data = data; }
}
export const fail = (message: string, status = 400, data = {}): never => { throw new ApiError(status, message, data); };
export const need = (perm: Perm): never => { throw new ApiError(403, 'A manager needs to approve this.', { need: perm }); };

export interface Staff { id: number; name: string; role: string; perms: Perm[]; approved?: { perm: Perm; name: string }[] }
/** This computer's own identity. Never shared with other computers. */
export interface Device {
  mode: 'new' | 'shop' | 'till'; name: string; code: string; share: boolean;
  shopUrl?: string; token?: string;
  printer: { kind: 'system' | 'network' | 'device' | 'none'; target: string; name: string; cut: boolean; drawer: boolean };
}
const newDevice: Device = { mode: 'new', name: 'Till 1', code: 'T1', share: false, printer: { kind: 'system', target: '', name: '', cut: true, drawer: true } };

export class App {
  db: Db; dir: string;
  now: () => number = Date.now;
  fetch: typeof fetch = (...a) => fetch(...a);
  status: Record<string, any> = {};
  private s?: Settings;

  constructor(dir: string) { this.dir = dir; this.db = new Db(dir); }
  get settings(): Settings { return (this.s ??= mergeSettings(this.db.meta('settings'))); }
  saveSettings(patch: Partial<Settings>) {
    this.db.tx(() => { this.db.setMeta('settings', { ...this.settings, ...patch }); this.db.setMeta('settingsRev', this.db.rev()); });
    this.s = undefined;
    return this.settings;
  }
  replaceSettings(all: Settings, rev: number) { this.db.setMeta('settings', all); this.db.setMeta('settingsRev', rev); this.s = undefined; }
  get device(): Device { const d = this.db.meta<Partial<Device>>('device', {}); return { ...newDevice, ...d, printer: { ...newDevice.printer, ...d.printer } }; }
  saveDevice(patch: Partial<Device>) { this.db.setMeta('device', { ...this.device, ...patch }); return this.device; }
}
