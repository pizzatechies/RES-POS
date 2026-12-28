/**
 * Barcode scanners. Most plug in as a keyboard and type very fast, so a scan has to be told apart from a person typing.
 * Others send lines over a serial cable. Both end up here as plain codes.
 */
export interface Key { key: string; code: string; at: number; ctrl?: boolean; alt?: boolean; meta?: boolean; shift?: boolean; repeat?: boolean }
/** `typed` is how many keys a person pressed just before the scan began. */
export interface Scan { code: string; end: 'Enter' | 'Tab' | ''; ms: number; by: 'keys' | 'cable'; typed: number }

/** Separates the parts of a GS1 code. */
const GS = '\x1d';
/** After this many milliseconds without a key, the scanner has finished. */
export const QUIET = 250;
const US: Record<string, string> = { Minus: '-_', Equal: '=+', BracketLeft: '[{', BracketRight: ']}', Backslash: '\\|', Semicolon: ';:', Quote: '\'"', Backquote: '`~', Comma: ',<', Period: '.>', Slash: '/?', Space: '  ' };

/** The character on a US keyboard. Scanners press US keys unless told otherwise, whatever keyboard the computer is set to. */
function usKey(k: Key) {
  const c = k.code, up = k.shift ? 1 : 0;
  if (/^Digit\d$/.test(c)) return up ? ')!@#$%^&*('[Number(c[5])] : c[5];
  if (/^Key[A-Z]$/.test(c)) return up ? c[3] : c[3].toLowerCase();
  return US[c]?.[up];
}
const text = (keys: Key[]) => {
  const other = keys.some((k) => !k.shift && /^Digit\d$/.test(k.code) && !/^[0-9]$/.test(k.key));
  return keys.map((k) => (k.key === GS ? GS : (other ? usKey(k) : undefined) ?? (k.key.length === 1 ? k.key : ''))).join('').trim();
};
/** Faster than fingers. Codes of six or more may stutter once; short ones must be very fast, so cash typed quickly is left alone. */
function fast(keys: Key[], end: number) {
  if (keys.length < 3 || keys.some((k) => k.repeat)) return false;
  const gaps = keys.slice(1).map((k, i) => k.at - keys[i].at).sort((a, b) => a - b), last = end - keys.at(-1)!.at;
  if (keys.length < 6) return gaps.at(-1)! <= 20 && last <= 60;
  return gaps[gaps.length >> 1] <= 45 && gaps.filter((g) => g > 100).length <= 1;
}

/** Where the scan begins among these keys, or -1 when it was all typed. Someone may type a count and scan right after it. */
function begins(keys: Key[], end: number) {
  const gap = (i: number) => keys[i].at - keys[i - 1].at, whole = fast(keys, end);
  if (whole && gtinOk(text(keys))) return 0;
  let i = keys.length - 1; while (i > 0 && gap(i) <= 45) i--;
  if (i > 0 && fast(keys.slice(i), end) && (gtinOk(text(keys.slice(i))) || (i > 1 && keys.slice(1, i).every((_, n) => gap(n + 1) > 45)))) return i;
  return whole ? 0 : -1;
}

export class KeyReader {
  private keys: Key[] = [];
  private ignoreUntil = -1;
  get size() { return this.keys.length; }
  /** 'start' and 'more' are characters of what may become a scan, 'swallow' must reach nothing, 'pass' is a person. */
  feed(k: Key): 'start' | 'more' | 'swallow' | 'pass' | Scan {
    if (/^(Shift|Control|Alt|AltGraph|Meta|CapsLock|NumLock)$/.test(k.key)) return 'pass';
    if (this.keys.length && k.at - this.keys.at(-1)!.at > QUIET) this.keys = [];
    const end = k.key === 'Enter' || (k.ctrl && (k.code === 'KeyJ' || k.code === 'KeyM')) ? 'Enter' : k.key === 'Tab' ? 'Tab' : '';
    if (end) {
      if (!this.keys.length && k.at <= this.ignoreUntil) return 'swallow';
      const keys = this.keys, from = begins(keys, k.at); this.keys = [];
      if (from < 0) return 'pass';
      this.ignoreUntil = k.at + 100;
      return { code: text(keys.slice(from)), end, ms: Math.round(k.at - keys[from].at), by: 'keys', typed: from };
    }
    const part = (k.ctrl && k.code === 'BracketRight') || /^F\d+$/.test(k.key);
    if (part && begins(this.keys, k.at) >= 0) { this.keys.push({ ...k, key: GS }); return 'swallow'; }
    const typed = k.key.length === 1 || k.key === 'Dead';
    if (!typed || k.meta || (k.ctrl !== k.alt && (k.ctrl || k.alt))) { this.keys = []; return 'pass'; }
    this.keys.push(k);
    return this.keys.length === 1 ? 'start' : 'more';
  }
  /** Called once the keys stop. Without an ending, only a code whose check digit is right is sure to be complete. */
  quiet(at: number): Scan | null {
    const keys = this.keys;
    if (!keys.length || at - keys.at(-1)!.at < QUIET) return null;
    this.keys = [];
    const last = keys.at(-1)!.at, from = begins(keys, last), code = from < 0 ? '' : text(keys.slice(from));
    if (!gtinOk(code)) return null;
    this.ignoreUntil = at + QUIET;
    return { code, end: '', ms: Math.round(last - keys[from].at), by: 'keys', typed: from };
  }
}

/** Collects what a scanner on a serial cable sends, which can arrive in pieces. */
export class LineReader {
  private rest = '';
  feed(part: string): string[] {
    const lines = (this.rest + part).split(/[\r\n\t]+/);
    this.rest = lines.pop()!;
    return lines.map(clean).filter(Boolean);
  }
  quiet(): string | null { const c = clean(this.rest); this.rest = ''; return c || null; }
}
const clean = (s: string) => s.replace(/[\x00-\x1c\x1e\x1f\x7f]/g, '').trim();

/** Whether an EAN-8, UPC-A, EAN-13 or GTIN-14 has the right last digit. */
export function gtinOk(code: string) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const sum = [...code].reverse().reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}
/** Small American packs carry eight digits that stand for twelve. */
function fromUpcE(c: string) {
  if (!/^[01]\d{7}$/.test(c)) return null;
  const [n, a, b, d, e, f, g, x] = c, full = '012'.includes(g) ? n + a + b + g + '0000' + d + e + f : g === '3' ? n + a + b + d + '00000' + e + f : g === '4' ? n + a + b + d + e + '00000' + f : n + a + b + d + e + f + '0000' + g;
  return gtinOk(full + x) ? full + x : null;
}
/** The same product number with more or fewer zeros in front, because scanners disagree about which to send. */
function sameNumber(c: string): string[] {
  const out = [c];
  if (/^\d{12}$/.test(c)) out.push(`0${c}`, `00${c}`);
  else if (/^\d{13}$/.test(c)) { out.push(`0${c}`); if (c[0] === '0') out.push(c.slice(1)); }
  else if (/^0\d{13}$/.test(c)) { out.push(c.slice(1)); if (c[1] === '0') out.push(c.slice(2)); if (c.startsWith('000000')) out.push(c.slice(6)); }
  else { const long = fromUpcE(c); if (long) out.push(long, `0${long}`); }
  return out;
}
/** Reads a GS1 code from a 2D barcode or a fresh food label: the product number first, then parts such as the weight in kilos. */
function readGs1(s: string) {
  const x = s.replace(/\((\d{2,4})\)/g, `${GS}$1`).replace(/^\x1d/, ''), gtin = /^01(\d{14})/.exec(x)?.[1];
  if (!gtin || !gtinOk(gtin)) return null;
  let at = 16, qty: number | undefined;
  while (at < x.length) {
    if (x[at] === GS) { at++; continue; }
    const rest = x.slice(at), weight = /^310([0-6])(\d{6})/.exec(rest);
    if (weight) qty = Math.round((Number(weight[2]) * 1000) / 10 ** Number(weight[1]));
    if (/^3[1-6]\d{2}\d{6}/.test(rest)) at += 10;
    else if (/^1[1-7]\d{6}/.test(rest)) at += 8;
    else if (/^20\d{2}/.test(rest)) at += 4;
    else { const next = x.indexOf(GS, at); if (next < 0) break; at = next; }
  }
  return { gtin, qty };
}
/**
 * Every way to look up what a scanner sent, best first. `plain` is the code without the marks some scanners put in front,
 * and `qty` is a weight in thousandths when the code carries one.
 */
export function codesFrom(raw: string): { codes: string[]; plain: string[]; qty?: number } {
  const sent = clean(raw).replace(/^\x1d/, ''), bare = sent.replace(/^\][A-Za-z][0-9A-Za-z]/, '').replace(/^\x1d/, ''), marked = /^[A-Z]{1,2}(\d{8,14})$/.exec(bare)?.[1];
  const plain = [...new Set([sent, bare, ...(marked && gtinOk(marked) ? [marked] : [])])].filter(Boolean);
  const link = /^https?:\/\/[^?#]*\/01\/(\d{8}|\d{12,14})(?=[/?#]|$)/i.exec(bare)?.[1], gs1 = readGs1(bare);
  return { plain, codes: [...new Set([...plain, ...plain.flatMap(sameNumber), ...[link, gs1?.gtin].flatMap((c) => (c ? sameNumber(c) : []))])], qty: gs1?.qty };
}
