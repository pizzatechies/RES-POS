import { connect } from 'node:net';
import { open } from 'node:fs/promises';
import { type App, type Device, fail } from './app.ts';
import { type Block, receiptLines } from '../shared/receipt.ts';

const ESC = 0x1b, GS = 0x1d;
/** Receipt printers only know Western letters, so accents are dropped and unknown signs become "?". */
const ascii = (s: string) => Buffer.from(s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014\u2212]/g, '-').replace(/\s/g, ' ').replace(/[^\x20-\x7e]/g, '?'), 'latin1');

export function escpos(blocks: Block[], width: 58 | 80, x: { cut: boolean; drawer: boolean }): Buffer {
  const out: Buffer[] = [Buffer.from([ESC, 0x40])], put = (...b: (number | Buffer)[]) => out.push(...b.map((v) => (typeof v === 'number' ? Buffer.from([v]) : v)));
  if (x.drawer) put(Buffer.from([ESC, 0x70, 0, 25, 250]));
  for (const l of receiptLines(blocks, width === 58 ? 32 : 48)) {
    if (l.block?.k === 'qr') {
      const d = Buffer.from(l.block.v, 'latin1'), n = d.length + 3, fn = (...b: number[]) => Buffer.from([GS, 0x28, 0x6b, ...b]);
      put(Buffer.from([ESC, 0x61, 1]), fn(4, 0, 49, 65, 50, 0), fn(3, 0, 49, 67, width === 58 ? 4 : 5), fn(3, 0, 49, 69, 49), fn(n & 255, n >> 8, 49, 80, 48), d, fn(3, 0, 49, 81, 48), 10);
    } else if (l.block?.k === 'code') {
      const d = Buffer.from(`{B${l.block.v}`, 'latin1');
      put(Buffer.from([ESC, 0x61, 1, GS, 0x68, 60, GS, 0x77, 2, GS, 0x48, 0, GS, 0x6b, 73, d.length]), d, 10);
    } else if (!l.block) put(Buffer.from([ESC, 0x61, l.center ? 1 : 0, ESC, 0x45, l.bold ? 1 : 0, GS, 0x21, l.size ? 0x11 : 0]), ascii(l.v), 10);
  }
  put(Buffer.from([GS, 0x21, 0, ESC, 0x45, 0, ESC, 0x64, 4]));
  if (x.cut) put(Buffer.from([GS, 0x56, 66, 0]));
  return Buffer.concat(out);
}
export async function send(printer: Pick<Device['printer'], 'kind' | 'target'>, data: Buffer) {
  if (printer.kind === 'network') {
    const [host, port] = printer.target.split(':');
    if (!host) fail('Enter the address of the receipt printer in Settings.');
    await new Promise<void>((ok, no) => {
      const s = connect({ host, port: Number(port) || 9100, timeout: 5000 }, () => s.end(data, () => ok()));
      s.on('timeout', () => s.destroy(new Error('timeout'))).on('error', no);
    }).catch(() => fail(`The receipt printer at ${host} is not answering. Check that it is on and connected.`, 502));
  } else if (printer.kind === 'device') {
    await open(printer.target, 'r+').catch(() => open(printer.target, 'w')).then(async (f) => { await f.write(data); await f.close(); }).catch(() => fail(`Nothing is connected at ${printer.target}. Check the printer cable and the name in Settings.`, 502));
  } else fail('This till prints through the computer, not directly.');
}
export const canPrintDirect = (app: App) => ['network', 'device'].includes(app.device.printer.kind);
export const kickDrawer = (app: App) => send(app.device.printer, Buffer.from([ESC, 0x70, 0, 25, 250]));
