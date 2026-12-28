// Cart arithmetic, shared by the till screen and the server so both always agree.
// Money is whole minor units (cents). Quantity is thousandths, so 1 item = 1000 and 0.35 kg = 350.

export interface Tax { code: string; name: string; rate: number }
export interface Discount { kind: 'pct' | 'amt'; value: number }
export interface PriceLine { price: number; qty: number; tax: string; amount?: number; disc?: Discount | null }
export interface PricedLine { gross: number; discount: number; total: number; tax: number }
export interface TaxLine { code: string; name: string; rate: number; taxable: number; tax: number }
export interface Totals { lines: PricedLine[]; subtotal: number; discount: number; tax: number; total: number; taxes: TaxLine[] }

export const lineGross = (price: number, qty: number) => Math.round((price * qty) / 1000);

export function discountOf(d: Discount | null | undefined, base: number) {
  if (!d || !(d.value > 0)) return 0;
  const cut = d.kind === 'pct' ? Math.round((base * Math.min(d.value, 100)) / 100) : Math.round(d.value);
  return Math.min(cut, base);
}

/** Splits `amount` over `weights` in whole units; the shares always add up to `amount`. */
export function share(amount: number, weights: number[]) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!sum) return weights.map(() => 0);
  const raw = weights.map((w) => (amount * w) / sum);
  const out = raw.map(Math.floor);
  let left = amount - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - out[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let i = 0; left > 0; i++, left--) out[order[i % order.length][1]]++;
  return out;
}

/** `service` is a charge added after discounts. It comes back as the last line, with its own tax. */
export function priceCart(goods: PriceLine[], opts: { taxes: Tax[]; inclusive: boolean; cartDisc?: Discount | null; service?: { amount: number; tax: string } | null }): Totals {
  const lines = opts.service?.amount ? [...goods, { price: opts.service.amount, qty: 1000, tax: opts.service.tax }] : goods;
  const rows = lines.map((l: PriceLine) => {
    const gross = l.amount ?? lineGross(l.price, l.qty);
    return { gross, own: discountOf(l.disc, gross) };
  });
  const afterOwn = rows.map((r) => r.gross - r.own);
  const cuttable = afterOwn.slice(0, goods.length), cartCut = share(discountOf(opts.cartDisc, cuttable.reduce((a, b) => a + b, 0)), cuttable);
  if (lines !== goods) cartCut.push(0);
  const groups = new Map<string, TaxLine>();
  const priced = rows.map((r, i) => {
    const rateOf = opts.taxes.find((t) => t.code === lines[i].tax);
    const rate = rateOf?.rate ?? 0;
    const net = afterOwn[i] - cartCut[i];
    const tax = opts.inclusive ? Math.round((net * rate) / (100 + rate)) : Math.round((net * rate) / 100);
    const total = opts.inclusive ? net : net + tax;
    const g = groups.get(lines[i].tax) ?? { code: lines[i].tax, name: rateOf?.name ?? lines[i].tax, rate, taxable: 0, tax: 0 };
    g.taxable += total - tax;
    g.tax += tax;
    groups.set(lines[i].tax, g);
    return { gross: r.gross, discount: r.own + cartCut[i], total, tax };
  });
  const add = (k: keyof PricedLine) => priced.reduce((a, l) => a + l[k], 0);
  return {
    lines: priced, subtotal: add('gross'), discount: add('discount'), tax: add('tax'), total: add('total'),
    taxes: [...groups.values()].sort((a, b) => a.code.localeCompare(b.code)),
  };
}

/** What a cash customer actually hands over when a country has no small coins. */
export const cashRound = (amount: number, step: number) => (step > 1 ? Math.round(amount / step) * step : amount);
