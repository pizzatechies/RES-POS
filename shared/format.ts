export interface MoneyStyle { locale: string; currency: string; decimals: number }

const cache = new Map<string, Intl.NumberFormat>();
function formatter(m: MoneyStyle, symbol: boolean) {
  const key = `${m.locale}|${m.currency}|${m.decimals}|${symbol}`;
  let f = cache.get(key);
  if (!f) {
    const digits = { minimumFractionDigits: m.decimals, maximumFractionDigits: m.decimals };
    try {
      f = new Intl.NumberFormat(m.locale, symbol ? { style: 'currency', currency: m.currency, currencyDisplay: 'narrowSymbol', ...digits } : digits);
    } catch {
      f = new Intl.NumberFormat('en', digits);
    }
    cache.set(key, f);
  }
  return f;
}
export const money = (minor: number, m: MoneyStyle) => formatter(m, true).format(minor / 10 ** m.decimals);
export const plainMoney = (minor: number, m: MoneyStyle) => formatter(m, false).format(minor / 10 ** m.decimals);
export const qtyText = (qty: number) => String(Math.round(qty) / 1000);

/** Reads a typed or imported number: "1,234.50", "1.234,50", "KSh 60", "12,5". Returns null when it is not a number. */
export function toNumber(input: unknown): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  let s = String(input ?? '').replace(/[^\d.,\-]/g, '').replace(/^[.,]+|[.,]+$/g, '');
  if (!/\d/.test(s)) return null;
  const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) s = dot > comma ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (comma >= 0) s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if ((s.match(/\./g) ?? []).length > 1) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
export function toMinor(input: unknown, decimals: number): number | null {
  const n = toNumber(input);
  return n === null ? null : Math.round(Number((n * 10 ** decimals).toFixed(4)));
}
export function toQty(input: unknown): number | null {
  const n = toNumber(input);
  return n === null ? null : Math.round(Number((n * 1000).toFixed(4)));
}
