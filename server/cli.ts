import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { start } from './main.ts';

const root = join(import.meta.dirname, '..');
const { values } = parseArgs({ options: { port: { type: 'string', default: process.env.PORT ?? '4590' }, data: { type: 'string', default: join(root, 'data') }, host: { type: 'string' } } });
await start({ dir: values.data, web: join(root, 'dist/web'), port: Number(values.port), host: values.host });
