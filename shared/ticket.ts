import type { Settings } from './settings.ts';
import type { Block } from './receipt.ts';
import { money, plainMoney, qtyText } from './format.ts';

type Row = Record<string, any>;
type T = (en: string) => string;
const rule: Block = { k: 'rule' };

/** What a cook reads: large, no prices. */
export function buildTicket(x: { station: string; title: string; order: Row; items: Row[]; kind: 'new' | 'stop' | 'move'; was?: string; at: number }, s: Settings, t: T): Block[] {
  const { order: o } = x, out: Block[] = [{ k: 'text', v: x.station, align: 'center', bold: true }];
  if (x.kind === 'stop') out.push({ k: 'text', v: t('Cancelled, do not make'), align: 'center', bold: true, size: 'huge' });
  if (x.kind === 'move') out.push({ k: 'text', v: `${x.was} ${t('is now')}`, align: 'center', bold: true, size: 'big' });
  out.push({ k: 'text', v: x.title, align: 'center', bold: true, size: 'huge' }, { k: 'row', l: `${t('Order')} ${o.no}`, r: new Date(x.at).toLocaleTimeString(s.locale, { hour: '2-digit', minute: '2-digit' }) });
  const who = [o.staff_name, o.guests ? `${o.guests} ${t('guests')}` : '', o.name].filter(Boolean).join(', ');
  if (who) out.push({ k: 'text', v: who });
  if (o.note) out.push({ k: 'text', v: o.note, bold: true });
  out.push(rule);
  for (const i of x.items) {
    out.push({ k: 'text', v: `${qtyText(i.qty)}${i.unit ? ` ${i.unit}` : ''} x ${i.name}`, bold: true, size: 'big' });
    for (const m of i.mods ?? []) out.push({ k: 'text', v: `   + ${m.name}` });
    if (i.note) out.push({ k: 'text', v: `   ** ${i.note} **`, bold: true });
  }
  return [...out, rule];
}

/** The bill a guest checks before paying. Not a receipt, and it says so. */
export function buildBill(title: string, bill: Row, at: number, s: Settings, t: T): Block[] {
  const amt = (n: number) => plainMoney(n, s), { order: o, totals } = bill, out: Block[] = [];
  if (s.receipt.showLogo && s.shop.logo) out.push({ k: 'logo' });
  out.push({ k: 'text', v: s.shop.name, align: 'center', bold: true, size: 'big' }, { k: 'text', v: t('Bill'), align: 'center', bold: true }, { k: 'text', v: t('This is not a receipt'), align: 'center', bold: true }, rule);
  out.push({ k: 'row', l: title, r: new Date(at).toLocaleString(s.locale, { dateStyle: 'short', timeStyle: 'short' }) }, { k: 'row', l: `${t('Order')} ${o.no}`, r: [o.waiter, o.guests ? `${o.guests} ${t('guests')}` : ''].filter(Boolean).join(', ') }, rule);
  bill.lines.forEach((l: Row, n: number) => {
    if (l.item) { out.push({ k: 'row', l: `${qtyText(l.qty)} x ${l.name}`, r: amt(totals.lines[n].gross) }); for (const m of l.mods) out.push({ k: 'text', v: `   + ${m.name}` }); }
  });
  out.push(rule);
  if (totals.discount) out.push({ k: 'row', l: t('Discount'), r: amt(-totals.discount) });
  for (const l of bill.lines) if (!l.item) out.push({ k: 'row', l: l.name, r: amt(l.price) });
  if (!s.taxInclusive && totals.tax) out.push({ k: 'row', l: t('Tax'), r: amt(totals.tax) });
  out.push({ k: 'row', l: t('Total'), r: money(totals.total, s), bold: true, size: 'big' });
  if (s.tips.on) out.push({ k: 'row', l: `${t('Tip')}:`, r: '____________' });
  return out;
}
