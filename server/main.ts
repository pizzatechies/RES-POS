import type { Server } from 'node:http';
import { Service } from './service.ts';
import { serve, setVersion } from './http.ts';
import { backupNow } from './backup.ts';
import { sweep } from './orders.ts';
import pkg from '../package.json' with { type: 'json' };

export interface Running { service: Service; url: string; port: number; close: () => Promise<void> }
export async function start(x: { dir: string; web: string; port?: number; host?: string; quiet?: boolean }): Promise<Running> {
  setVersion(pkg.version);
  const service = new Service(x.dir), { app } = service, port = x.port ?? 4690;
  let server: Server;
  const listen = () => new Promise<number>((ok, no) => {
    // Other devices are let in only when the owner turns that on.
    server = serve(service, x.web).once('error', no).listen(app.status.port ?? port, x.host ?? (app.device.share ? '0.0.0.0' : '127.0.0.1'), () => ok((server.address() as any).port));
  });
  const stop = () => new Promise<void>((ok) => { server.close(() => ok()); server.closeAllConnections(); });
  app.status.port = await listen();
  app.status.relisten = async () => { await stop(); await listen(); };

  const every = (ms: number, fn: () => Promise<unknown> | unknown) => {
    let busy = false;
    const t = setInterval(async () => { if (busy) return; busy = true; try { await fn(); } catch (e: any) { if (!e.data && !('offline' in e)) console.error(e); } finally { busy = false; } }, ms);
    t.unref();
    return t;
  };
  const timers = [
    every(2000, () => service.till.active && service.till.tick()),
    every(5000, () => app.device.mode === 'shop' && service.jobs.run()),
    every(2000, () => app.device.mode === 'shop' && service.tickets.run()),
    every(5000, () => service.ojo.run()),
    every(8000, () => app.device.mode === 'shop' && service.etims.flush()),
    every(900_000, () => app.device.mode === 'shop' && sweep(app)),
    every(600_000, () => app.device.mode === 'shop' && app.settings.backup.on && app.now() - app.db.meta('lastBackup', 0) > 20 * 3600_000 && backupNow(app)),
  ];
  if (!x.quiet) console.log(`Pizza RES-POS ${pkg.version} is running at http://127.0.0.1:${app.status.port}`);
  return { service, port: app.status.port, url: `http://127.0.0.1:${app.status.port}`, close: async () => { timers.forEach(clearInterval); await stop(); await Promise.race([service.ojo.now.catch(() => {}), new Promise((r) => setTimeout(r, 2000))]); app.db.close(); } };
}
