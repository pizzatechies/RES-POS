import type { Row } from './db.ts';
import type { App } from './app.ts';

/** Work that must reach an outside system eventually. Kept in the database, so a restart loses nothing. */
export function addJob(app: App, kind: string, uid: string, payload: Row) {
  app.db.insert('job', { kind, uid, payload, due: app.now() }, 'INSERT OR IGNORE');
}
export class Jobs {
  app: App; handlers: Record<string, (payload: Row) => Promise<void>>; private slowest: number; private line?: (payload: Row) => string;
  private busy = false;
  /** `slowest` is the longest wait between tries. Work in the same `line` stays in order: when one fails, the rest of its line waits too. */
  constructor(app: App, handlers: Jobs['handlers'], x: { slowest?: number; line?: (payload: Row) => string } = {}) { this.app = app; this.handlers = handlers; this.slowest = x.slowest ?? 3600_000; this.line = x.line; }
  async run() {
    if (this.busy) return;
    this.busy = true;
    try {
      const stuck = new Set<string>();
      for (const j of this.app.db.all('SELECT * FROM job WHERE (due<=? OR ?) AND kind IN (SELECT value FROM json_each(?)) ORDER BY id LIMIT 50', this.app.now(), this.line ? 1 : 0, JSON.stringify(Object.keys(this.handlers)))) {
        const payload = JSON.parse(j.payload), line = this.line?.(payload);
        if (line && (stuck.has(line) || j.due > this.app.now())) { stuck.add(line); continue; }
        try {
          await this.handlers[j.kind](payload);
          this.app.db.run('DELETE FROM job WHERE id=?', j.id);
        } catch (e: any) {
          if (line) stuck.add(line);
          const wait = Math.min(15_000 * 2 ** j.tries, this.slowest);
          this.app.db.update('job', j.id, { tries: j.tries + 1, due: this.app.now() + wait, error: String(e.message).slice(0, 300), payload });
        }
      }
    } finally { this.busy = false; }
  }
}
export const waitingJobs = (app: App) => app.db.all("SELECT kind, count(*) n, max(error) error FROM job WHERE kind<>'kitchen' GROUP BY kind");
