import { backup } from 'node:sqlite';
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { type App, fail } from './app.ts';

const folder = (app: App) => app.settings.backup.folder.trim() || join(app.dir, 'backups');
const NAME = /^pizza-pos-\d{4}-\d\d-\d\d-\d{6}\.db$/;
export const listBackups = (app: App) => {
  const dir = folder(app);
  if (!existsSync(dir)) return { dir, files: [] };
  return { dir, files: readdirSync(dir).filter((f) => NAME.test(f)).sort().reverse().map((name) => ({ name, size: statSync(join(dir, name)).size })) };
};
let running = false;
/** Copies the live database page by page, so tills keep selling. */
export async function backupNow(app: App) {
  if (running) fail('A backup is already running.', 409);
  running = true;
  try {
    const dir = folder(app), d = new Date(app.now()), two = (n: number) => String(n).padStart(2, '0');
    mkdirSync(dir, { recursive: true });
    const name = `pizza-pos-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.db`, tmp = join(dir, `${name}.part`);
    await backup(app.db.raw, tmp, { rate: 2000 });
    renameSync(tmp, join(dir, name));
    for (const old of listBackups(app).files.slice(Math.max(1, app.settings.backup.keep))) rmSync(join(dir, old.name));
    app.db.setMeta('lastBackup', app.now());
    return listBackups(app);
  } catch (e: any) {
    app.status.backup = { ok: false, error: e.message, at: app.now() };
    return fail(`The backup could not be saved: ${e.message}`, 500);
  } finally { running = false; }
}
/** Puts a backup in place for the next start. */
export function restore(app: App, name: string) {
  const file = join(folder(app), basename(name));
  if (!NAME.test(name) || !existsSync(file)) fail('That backup is no longer there.', 404);
  copyFileSync(file, join(app.dir, 'restore.db'));
}
