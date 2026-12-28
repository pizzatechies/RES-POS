import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { type App, type Staff, fail, need } from './app.ts';
import { permsOf, type Perm } from '../shared/settings.ts';

export function hashPin(pin: string) {
  if (!/^\d{4,8}$/.test(pin)) fail('A PIN is 4 to 8 digits.');
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(pin, salt, 32).toString('hex')}`;
}
function pinMatches(pin: string, stored: string) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(scryptSync(String(pin), Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
}

export class Auth {
  app: App;
  private sessions = new Map<string, { staffId: number; seen: number }>();
  private misses = new Map<number, { n: number; until: number }>();
  private approvals = new Map<string, { perm: Perm; name: string; until: number }>();
  constructor(app: App) { this.app = app; }

  staff(id: number): Staff | null {
    const r = this.app.db.get('SELECT id,name,role FROM staff WHERE id=? AND active=1', id);
    return r ? { id: r.id, name: r.name, role: r.role, perms: permsOf(this.app.settings, r.role) } : null;
  }
  private check(id: number, pin: string) {
    const miss = this.misses.get(id);
    if (miss && miss.until > this.app.now()) fail(`Too many wrong PINs. Try again in ${Math.ceil((miss.until - this.app.now()) / 1000)} seconds.`, 429);
    const row = this.app.db.get('SELECT pin FROM staff WHERE id=? AND active=1', id);
    if (row && pinMatches(pin, row.pin)) { this.misses.delete(id); return this.staff(id)!; }
    const n = (miss?.n ?? 0) + 1;
    this.misses.set(id, { n, until: n >= 5 ? this.app.now() + Math.min(30_000 * 2 ** (n - 5), 900_000) : 0 });
    return fail('That PIN is not right.', 401);
  }
  login(id: number, pin: string) {
    const staff = this.check(id, pin);
    const token = randomBytes(32).toString('base64url');
    this.sessions.set(token, { staffId: id, seen: this.app.now() });
    return { token, staff };
  }
  who(token: string | undefined): Staff | null {
    const s = token ? this.sessions.get(token) : undefined;
    if (!s) return null;
    if (this.app.now() - s.seen > 16 * 3600_000) { this.sessions.delete(token!); return null; }
    s.seen = this.app.now();
    return this.staff(s.staffId);
  }
  logout(token?: string) { if (token) this.sessions.delete(token); }
  /** A manager types their PIN on the cashier's screen; the cashier gets one use of that permission. */
  approve(pin: string, staffId: number, perm: Perm) {
    const staff = this.check(staffId, pin);
    if (!staff.perms.includes(perm)) fail(`${staff.name} is not allowed to approve this.`, 403);
    const id = randomBytes(16).toString('base64url');
    this.approvals.set(id, { perm, name: staff.name, until: this.app.now() + 120_000 });
    return { approval: id, by: staff.name };
  }
  /** Passes if this person may do it, or a manager just approved it. Then it answers with the manager's name. */
  allow(staff: Staff, perm: Perm, approvals: string[] = []): string | undefined {
    if (staff.perms.includes(perm)) return staff.approved?.find((a) => a.perm === perm)?.name;
    return this.approved(approvals).find((a) => a.perm === perm)?.name ?? need(perm);
  }
  /** The approvals that still count, for a till to pass on to the shop computer. */
  approved(ids: string[] = []) { return ids.map((id) => this.approvals.get(id)).filter((a) => !!a && a.until > this.app.now()).map((a) => ({ perm: a!.perm, name: a!.name })); }
  spend(approvals: string[] = []) { for (const id of approvals) this.approvals.delete(id); }
}
