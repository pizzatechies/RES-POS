import type { Row } from './db.ts';
import type { App } from './app.ts';

/** Work that must reach an outside system eventually. Kept in the database, so a restart loses nothing. */
export function addJob(app: App, kind: string, uid: string, payload: Row) {
  app.db.insert('job', { kind, uid, payload, due: app.now() }, 'INSERT OR IGNORE');
}
export class Jobs {
  app: App; handlers: Record<string, (payload: Row) => Promise<void>>;
  private busy = false;
  constructor(app: App, handlers: Jobs['handlers']) { this.app = app; this.handlers = handlers; }
  async run() {
    if (this.busy) return;
    this.busy = true;
    try {
      for (const j of this.app.db.all('SELECT * FROM job WHERE due<=? ORDER BY id LIMIT 50', this.app.now())) {
        const payload = JSON.parse(j.payload);
        try {
          await this.handlers[j.kind](payload);
          this.app.db.run('DELETE FROM job WHERE id=?', j.id);
        } catch (e: any) {
          const wait = Math.min(15_000 * 2 ** j.tries, 3600_000);
          this.app.db.update('job', j.id, { tries: j.tries + 1, due: this.app.now() + wait, error: String(e.message).slice(0, 300), payload });
        }
      }
    } finally { this.busy = false; }
  }
}
export const waitingJobs = (app: App) => app.db.all('SELECT kind, count(*) n, max(error) error FROM job GROUP BY kind');
