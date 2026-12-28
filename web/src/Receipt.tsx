import { createRoot, type Root } from 'react-dom/client';
import qrcode from 'qrcode-generator';
import { code128 } from '../../shared/code128.ts';
import type { Settings } from '../../shared/settings.ts';
import { buildReceipt, receiptLines, type Block } from '../../shared/receipt.ts';
import { api, type Core, type Row } from './core.tsx';

/** The thinnest bar is a whole number of printer dots (three on 80 mm paper, two on 58 mm), so the edges stay sharp. */
const Bars = ({ v, thin }: { v: string; thin: number }) => {
  const { bars, width } = code128(v);
  return <svg className="bars" style={{ width: width * thin }} viewBox={`0 0 ${width} 30`} preserveAspectRatio="none" role="img" aria-label={v} shapeRendering="crispEdges"><path d={bars.map(([x, w]) => `M${x} 0h${w}v30h-${w}z`).join('')} fill="#000" /></svg>;
};
const Qr = ({ v }: { v: string }) => {
  const q = qrcode(0, 'M'); q.addData(v); q.make(); const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return <svg className="qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label="QR code" shapeRendering="crispEdges"><path d={d} fill="#000" /></svg>;
};
export function Paper({ blocks, s }: { blocks: Block[]; s: Settings }) {
  return <div className={`paper w${s.receipt.width}`} dir={s.language === 'ar' ? 'rtl' : 'ltr'}>{blocks.map((b, i) => {
    const cls = 'bold' in b || 'size' in b ? `${b.bold ? 'bold ' : ''}${b.size ?? ''}` : '';
    if (b.k === 'text') return <p key={i} className={`${b.align ? 'c ' : ''}${cls}`}>{b.v}</p>;
    if (b.k === 'row') return <div key={i} className={`row ${cls}`}><span>{b.l}</span><span>{b.r}</span></div>;
    if (b.k === 'cols') return <div key={i} className="row3">{b.v.map((x, n) => <span key={n}>{x}</span>)}</div>;
    if (b.k === 'rule') return <hr key={i} />;
    if (b.k === 'qr') return <Qr key={i} v={b.v} />;
    if (b.k === 'code') return <Bars key={i} v={b.v} thin={(s.receipt.width === 58 ? 2 : 3) * (96 / 203.2)} />;
    return <img key={i} alt="" src={b.k === 'logo' ? s.shop.logo : s.etims.kraLogo} />;
  })}</div>;
}
declare global { interface Window { posDesktop?: { print: (x: { printer: string; width: number; height: number }) => Promise<boolean>; printers: () => Promise<{ name: string }[]>; serial?: (name: string | null) => Promise<{ ok: boolean; ports: { name: string; label: string }[] }>; } } }
let root: Root | null = null;
/** Prints on this computer's own printer, quietly in the desktop app and through the print window in a browser. */
export async function printPaper(blocks: Block[], core: Pick<Core, 's' | 'boot'>) {
  const box = document.getElementById('print')!;
  root ??= createRoot(box);
  root.render(<Paper blocks={blocks} s={core.s} />);
  await new Promise((r) => setTimeout(r, 120));
  if (window.posDesktop && core.boot.device.printer.name) {
    box.style.display = 'block'; const height = box.offsetHeight; box.style.display = '';
    if (await window.posDesktop.print({ printer: core.boot.device.printer.name, width: core.s.receipt.width, height })) return;
  }
  window.print();
}
export const printSale = (sale: Row, core: Core) => core.attempt(async () => {
  const r = await api('POST', '/api/print', { uid: sale.uid });
  if (!r.printed && core.boot.device.printer.kind !== 'none') await printPaper(buildReceipt(sale, core.s, core.t, r.copy), core);
});
export function shareLink(sale: Row, core: Core) {
  const text = receiptLines(buildReceipt(sale, core.s, core.t), 32).map((l) => (l.block?.k === 'qr' ? l.block.v : l.block ? '' : l.v)).join('\n').replace(/\n{2,}/g, '\n');
  return `https://wa.me/${(sale.customer?.phone ?? '').replace(/\D/g, '').replace(/^0/, core.s.country === 'KE' ? '254' : '')}?text=${encodeURIComponent(text)}`;
}
