import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

/** Reads the first sheet of an Excel file as rows of text. Enough for price lists; formulas give their saved value. */
export function* readXlsx(file: string): Generator<string[]> {
  const fd = openSync(file, 'r');
  try {
    const size = fstatSync(fd).size, at = (pos: number, len: number) => { const b = Buffer.alloc(len); readSync(fd, b, 0, len, pos); return b; };
    const tail = at(Math.max(0, size - 65_557), Math.min(size, 65_557));
    const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (end < 0) throw new Error('This is not a readable Excel file. Save it as .xlsx or CSV and try again.');
    const dir = at(tail.readUInt32LE(end + 16), tail.readUInt32LE(end + 12));
    const parts = new Map<string, { pos: number; packed: number; full: number; how: number }>();
    for (let p = 0; p + 46 <= dir.length && dir.readUInt32LE(p) === 0x02014b50; ) {
      const n = dir.readUInt16LE(p + 28);
      parts.set(dir.toString('utf8', p + 46, p + 46 + n), { how: dir.readUInt16LE(p + 10), packed: dir.readUInt32LE(p + 20), full: dir.readUInt32LE(p + 24), pos: dir.readUInt32LE(p + 42) });
      p += 46 + n + dir.readUInt16LE(p + 30) + dir.readUInt16LE(p + 32);
    }
    const open = (name: string) => {
      const e = parts.get(name);
      if (!e) return null;
      if (e.full > 1.5e9) throw new Error('This sheet is too large for Excel format. Save it as CSV and try again.');
      const h = at(e.pos, 30), data = at(e.pos + 30 + h.readUInt16LE(26) + h.readUInt16LE(28), e.packed);
      return e.how === 0 ? data : inflateRawSync(data, { maxOutputLength: 1.5e9 });
    };
    const shared: string[] = [];
    for (const si of elements(open('xl/sharedStrings.xml'), 'si')) shared.push(textOf(si));
    const sheets = [...parts.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.slice(19)) - parseInt(b.slice(19)));
    for (const row of elements(open(sheets[0] ?? ''), 'row')) {
      const cells: string[] = [];
      for (const m of row.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /\br="([A-Z]+)/.exec(m[1])?.[1], type = /\bt="(\w+)"/.exec(m[1])?.[1], v = /<v>([\s\S]*?)<\/v>/.exec(m[2] ?? '')?.[1] ?? '';
        const col = ref ? [...ref].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1 : cells.length;
        while (cells.length < col) cells.push('');
        cells[col] = type === 's' ? shared[Number(v)] ?? '' : type === 'inlineStr' ? textOf(m[2] ?? '') : /^-?[\d.]+E[+-]?\d+$/i.test(v) ? String(Number(v)) : unxml(v);
      }
      yield cells;
    }
  } finally { closeSync(fd); }
}
function* elements(buf: Buffer | null, tag: string): Generator<string> {
  if (!buf) return;
  const close = Buffer.from(`</${tag}>`), open = Buffer.from(`<${tag}`);
  for (let p = buf.indexOf(open); p >= 0; p = buf.indexOf(open, p)) {
    const next = buf[p + open.length];
    if (next !== 0x3e && next !== 0x20 && next !== 0x2f) { p += open.length; continue; }
    const gt = buf.indexOf(0x3e, p);
    if (buf[gt - 1] === 0x2f) { yield ''; p = gt; continue; }
    const e = buf.indexOf(close, gt);
    if (e < 0) return;
    yield buf.toString('utf8', gt + 1, e);
    p = e + close.length;
  }
}
const textOf = (xml: string) => [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join('');
const NAMED: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unxml = (s: string) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : NAMED[e] ?? m));
