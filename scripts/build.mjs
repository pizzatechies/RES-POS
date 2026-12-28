// Bundles the desktop app and the shop server into dist/desktop, so installers carry no node_modules.
import { build } from 'esbuild';
const base = { bundle: true, platform: 'node', target: 'node22', external: ['electron'], logLevel: 'warning', legalComments: 'none' };
await Promise.all([
  build({ ...base, entryPoints: ['desktop/main.ts'], outfile: 'dist/desktop/main.mjs', format: 'esm' }),
  build({ ...base, entryPoints: ['desktop/preload.ts'], outfile: 'dist/desktop/preload.cjs', format: 'cjs' }),
]);
