import { ORDER_KINDS, type OrderKind, type Settings } from './settings.ts';
import { money, plainMoney, qtyText, type MoneyStyle } from './format.ts';

type Row = Record<string, any>;
export type Block =
  | { k: 'text'; v: string; align?: 'center'; bold?: boolean; size?: 'big' | 'huge' }
  | { k: 'row'; l: string; r: string; bold?: boolean; size?: 'big' }
  | { k: 'cols'; v: string[] }
  | { k: 'rule' } | { k: 'logo' } | { k: 'kra' } | { k: 'qr'; v: string } | { k: 'code'; v: string };

const dashes = (s: string) => s.replace(/(.{4})(?=.)/g, '$1-');
const kraDate = (s: string) => ({ date: `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}`, time: `${s.slice(8, 10)}:${s.slice(10, 12)}:${s.slice(12, 14)}` });

/** One description of a receipt, drawn on screen, printed on paper and sent as text, so all three always match. */
export function buildReceipt(sale: Row, s: Settings, t: (en: string) => string, copy = false): Block[] {
  const m: MoneyStyle = s, out: Block[] = [], refund = sale.kind === 'refund', sign = refund ? -1 : 1, kra = sale.sig_state !== 'none', signed = sale.sig_state === 'signed';
  const text = (v: string, x: Partial<Extract<Block, { k: 'text' }>> = {}) => v && out.push({ k: 'text', v, align: 'center', ...x } as Block);
  const row = (l: string, r: string, x = {}) => out.push({ k: 'row', l, r, ...x });
  const amt = (n: number) => plainMoney(n, m);
  if (s.receipt.showLogo && s.shop.logo) out.push({ k: 'logo' });
  if (kra && signed && s.etims.kraLogo) out.push({ k: 'kra' });
  text(s.shop.name, { bold: true, size: 'big' });
  text([s.shop.address, s.shop.phone].filter(Boolean).join('\n'));
  if (kra ? s.etims.pin : s.shop.taxId) text(`${kra ? 'PIN' : t('Tax number')}: ${kra ? s.etims.pin : s.shop.taxId}`);
  text(kra && !signed ? t('Order slip') : refund ? t('Credit note') : kra ? t('Tax invoice') : t('Receipt'), { bold: true });
  if (copy) text('COPY', { bold: true, size: 'huge' });
  if (kra && !signed) text('THIS IS NOT AN OFFICIAL RECEIPT', { bold: true, size: 'huge' });
  if (signed && sale.sig.qr.includes('etims-sbx')) text('KRA TEST SERVER, NOT VALID FOR TAX', { bold: true });
  if (refund && sale.original) text(sale.original.sig ? `ORIGINAL CU INVOICE NO: ${sale.original.sig.cuId}/${sale.original.sig.rcptNo}` : `${t('Refund of')} ${sale.original.no}`);
  text(s.receipt.header);
  const d = sale.dining;
  if (d) row(d.kind === 'table' ? `${t('Table')} ${d.table}` : t(ORDER_KINDS[d.kind as OrderKind]), `${t('Order')} ${d.no}`, d.kind === 'counter' ? { bold: true, size: 'big' } : {});
  if (d?.name && d.name !== sale.customer_name) row(t('Name'), d.name);
  if (d?.address) text([d.address, d.phone].filter(Boolean).join('\n'));
  if (sale.buyer_pin) row(t('Buyer PIN'), sale.buyer_pin);
  if (sale.customer_name) row(t('Customer'), sale.customer_name);
  out.push({ k: 'rule' });
  for (const i of sale.items) {
    out.push({ k: 'text', v: i.name });
    for (const m of i.mods ?? []) out.push({ k: 'text', v: `  + ${m.name}` });
    row(`${qtyText(sign * i.qty)}${i.unit ? ` ${i.unit}` : ''} x ${amt(i.price)}`, `${amt(sign * i.gross)}${s.taxes.length > 1 ? ` ${i.tax_code}` : ''}`);
    if (i.discount) row(`  ${t('Discount')}`, amt(-sign * i.discount));
  }
  out.push({ k: 'rule' });
  if (sale.discount) { row(t('Total before discount'), amt(sign * sale.subtotal)); row(t('Discount'), amt(-sign * sale.discount)); }
  if (sale.tax) { row(t('Before tax'), amt(sign * (sale.total - sale.tax))); row(t('Tax'), amt(sign * sale.tax)); }
  if (sale.rounding) row(t('Rounding'), amt(sign * sale.rounding));
  row(t('Total'), money(sign * (sale.total + sale.rounding), m), { bold: true, size: 'big' });
  const cashTip = sale.tip && sale.tip_kind === 'cash' ? sale.tip : 0;
  if (sale.tip) row(t('Tip'), amt(sale.tip));
  for (const p of sale.payments) {
    row(t(p.label) + (p.ref ? ` ${p.ref}` : ''), amt(sign * (p.tendered ?? p.amount)));
    if (p.tendered > p.amount + cashTip) row(t('Change'), amt(p.tendered - p.amount - cashTip));
  }
  row(t('Number of items'), String(sale.items.length));
  // Rates above zero always print; zero rates print only when used (TIS specification 6.21 and 6.22).
  const taxes = kra ? s.taxes.filter((x) => x.rate > 0 || sale.taxes.some((y: Row) => y.code === x.code)).map((x) => sale.taxes.find((y: Row) => y.code === x.code) ?? { ...x, taxable: 0, tax: 0 }) : sale.taxes.filter((x: Row) => x.rate > 0);
  if (taxes.length) {
    out.push({ k: 'rule' }, { k: 'cols', v: [t('Rate'), t('Before tax'), t('Tax')] });
    for (const x of taxes) out.push({ k: 'cols', v: [`${x.code} ${x.name}`, amt(sign * x.taxable), amt(sign * x.tax)] });
  }
  if (sale.customer && s.points.on && sale.points) { out.push({ k: 'rule' }); row(`${t('Points on this receipt')}`, `${sale.points > 0 ? '+' : ''}${sale.points}`); if (s.points.mode === 'builtin') row(t('Points balance'), String(sale.customer.points)); }
  if (signed) {
    const g = sale.sig, at = kraDate(g.at);
    out.push({ k: 'rule' });
    text('SCU INFORMATION', { bold: true });
    row(`Date: ${at.date}`, `Time: ${at.time}`);
    row('CU ID', g.cuId);
    text(`CU INVOICE NO: ${g.cuId}/${g.rcptNo}`);
    if (g.totNo) row('Receipt counter', `${g.rcptNo}/${g.totNo} ${copy ? 'C' : 'N'}${refund ? 'C' : 'S'}`);
    text(`Internal data:\n${dashes(g.internal)}`);
    text(`Receipt signature:\n${dashes(g.sign)}`);
    out.push({ k: 'qr', v: g.qr });
  }
  if (copy && kra) text('THIS IS NOT AN OFFICIAL RECEIPT', { bold: true, size: 'huge' });
  out.push({ k: 'rule' });
  if (kra) text('TIS INFORMATION', { bold: true });
  const when = new Date(sale.at);
  row(`${t('Receipt')} ${sale.no}`, when.toLocaleString(s.locale, { dateStyle: 'short', timeStyle: kra ? 'medium' : 'short' }));
  if (s.receipt.showStaff && (d?.waiter ?? sale.staff_name)) row(`${t('Served by')} ${d?.waiter ?? sale.staff_name}`, sale.till);
  if (s.receipt.showBarcode && !kra) out.push({ k: 'code', v: sale.no });
  text(s.receipt.footer);
  return out;
}

/** Fixed-width text, for messages and for receipt printers. */
export function receiptLines(blocks: Block[], width: number): { v: string; bold?: boolean; size?: string; center?: boolean; block?: Block }[] {
  const out: ReturnType<typeof receiptLines> = [];
  const wrap = (s: string, w: number) => s.split('\n').flatMap((line) => {
    const lines: string[] = []; let cur = '';
    for (let word of line.split(' ')) {
      while ([...word].length > w) { if (cur) { lines.push(cur); cur = ''; } lines.push([...word].slice(0, w).join('')); word = [...word].slice(w).join(''); }
      if (cur && [...cur].length + 1 + [...word].length > w) { lines.push(cur); cur = word; } else cur = cur ? `${cur} ${word}` : word;
    }
    return [...lines, cur];
  });
  const pad = (l: string, r: string, w: number) => {
    const space = w - [...r].length - 1, left = wrap(l, Math.max(8, space));
    return left.map((x, i) => (i === left.length - 1 ? x + ' '.repeat(Math.max(1, w - [...x].length - [...r].length)) + r : x));
  };
  for (const b of blocks) {
    const w = 'size' in b && b.size ? Math.floor(width / 2) : width, style = { bold: 'bold' in b ? b.bold : false, size: 'size' in b ? b.size : undefined };
    if (b.k === 'text') for (const v of wrap(b.v, w)) out.push({ v, ...style, center: b.align === 'center' });
    else if (b.k === 'row') for (const v of pad(b.l, b.r, w)) out.push({ v, ...style });
    else if (b.k === 'cols') { const c = Math.floor(width * 0.3); out.push({ v: b.v[0].slice(0, width - 2 * c).padEnd(width - 2 * c) + b.v[1].padStart(c) + b.v[2].padStart(c) }); }
    else if (b.k === 'rule') out.push({ v: '-'.repeat(width) });
    else out.push({ v: '', block: b });
  }
  return out;
}
