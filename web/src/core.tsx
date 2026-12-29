import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Perm, Settings } from '../../shared/settings.ts';
import { money, plainMoney, toMinor } from '../../shared/format.ts';
import { useCable } from './cable.ts';
import { useScan } from './scan.ts';

export type Row = Record<string, any>;
export class Problem extends Error { status: number; data: Row; constructor(status: number, data: Row) { super(data.error); this.status = status; this.data = data; } }
export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    const file = body instanceof Blob;
    r = await fetch(path, { method, headers: body === undefined ? {} : { 'Content-Type': file ? 'application/octet-stream' : 'application/json' }, body: body === undefined ? undefined : file ? body : JSON.stringify(body) });
  } catch { throw new Problem(0, { error: 'Pizza RES-POS is not answering on this computer. Close it and open it again.' }); }
  const data = await r.json().catch(() => ({ error: 'That answer could not be read.' }));
  if (!r.ok) { if (data.login) window.dispatchEvent(new Event('pos-signed-out')); throw new Problem(r.status, data); }
  return data;
}
export interface Boot { mode: 'new' | 'shop' | 'till'; settings: Settings; device: Row; staff: { id: number; name: string; role: string }[]; me: { id: number; name: string; role: string; perms: Perm[] } | null; version: string; products: number }
export interface Core {
  boot: Boot; s: Settings; status: Row; t: (en: string) => string; cash: (n: number) => string; plain: (n: number) => string; can: (p: Perm) => boolean; reload: () => Promise<void>;
  say: (text: string, bad?: boolean) => void; /** Says why a scan did not work, and beeps. */ miss: (text: string) => void; attempt: <T>(fn: () => Promise<T>) => Promise<T | undefined>; approved: <T>(fn: (approvals: string[]) => Promise<T>) => Promise<T | undefined>;
}
export const CoreContext = createContext<Core>(null as any);
export const useCore = () => useContext(CoreContext);
/** Loads data and keeps the last answer on screen while it loads again. */
export function useLoad<T = any>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState<Problem | null>(null), turn = useRef(0);
  const load = useCallback(async () => {
    if (!path) return;
    const n = ++turn.current;
    try { const d = await api<T>('GET', path); if (n === turn.current) { setData(d); setError(null); } } catch (e) { if (n === turn.current) setError(e as Problem); }
  }, [path]);
  useEffect(() => { void load(); }, [load, ...deps]);
  // An answer still on its way is older than what is being put here, so it is dropped.
  const put = useCallback((d: T | null) => { turn.current++; setData(d); setError(null); }, []);
  return { data, error, load, setData: put };
}
function luminance(hex: string) { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
export function dress(s: Settings) {
  const el = document.documentElement, { accent, mode, density, cartSide, corners } = s.theme, dark = mode === 'dark' || (mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const hex = /^#[\da-f]{6}$/i.test(accent) ? accent : '#e8bb5c', light = luminance(hex);
  // The colour as text: kept as chosen when it can be read on the background, otherwise moved lighter or darker until it can.
  const ink = dark ? (light > 0.3 ? hex : `color-mix(in oklab, ${hex} 45%, #fff)`) : light < 0.16 ? hex : `color-mix(in oklab, ${hex}, #000 ${light > 0.3 ? 52 : 28}%)`;
  el.style.setProperty('--accent', hex); el.style.setProperty('--on-accent', light > 0.24 ? '#1a1422' : '#ffffff'); el.style.setProperty('--accent-ink', ink); el.style.setProperty('--r', `${corners}px`);
  Object.assign(el.dataset, { mode: dark ? 'dark' : 'light', density, cart: cartSide }); el.lang = s.language; el.dir = s.language === 'ar' ? 'rtl' : 'ltr'; document.title = `${s.shop.name}, Pizza RES-POS`;
}
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));

const ICONS: Record<string, string> = {
  till: 'M4 5h16v9H4zM8 18h8M12 14v4', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', truck: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z', people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.5a3.5 3.5 0 010 6.5M18 14.5c2.2.8 3.5 2.7 3.5 5.5',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', cash: 'M3 7h18v10H3zM12 14.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM6 10v4M18 10v4', chart: 'M4 20V4M4 20h16M8 16v-5M12.5 16V7M17 16v-3', gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
  room: 'M5 10h14M7 10v9M17 10v9M12 10V6M9 6h6', flame: 'M12 21c-4 0-6.5-2.6-6.5-6 0-4.500 4-6 4-11 4 1.500 8.500 6 8.500 11 0 3.400-2 6-6 6zM12 21c-1.800 0-2.800-1.200-2.800-2.800 0-2 2-2.700 2.800-5 1.200 1.800 2.800 3 2.800 5 0 1.600-1 2.800-2.800 2.800z', shop: 'M4 9l1.500-5h13L20 9M4 9h16M4 9v11h16V9M9 20v-6h6v6', both: 'M3 20V11l4-6 4 6v9zM13 20V8h8v12zM15.500 12h3M15.500 15.500h3', dish: 'M3 17h18M5 17a7 7 0 0114 0M12 10V8M10.500 8h3', more: 'M5 12h.01M12 12h.01M19 12h.01',
  out: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9', find: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L20 20', x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7',
};
export const Icon = ({ name }: { name: string }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;

export function Dialog({ title, onClose, children, width }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  const ref = useRef<HTMLDialogElement>(null), { t, miss } = useCore(), [open, setOpen] = useState(false);
  // What is inside appears once the window is open, so the box meant for typing gets the cursor and not the Close button.
  useLayoutEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); setOpen(true); return () => d.close(); }, []);
  // On a phone that would bring up the keyboard and hide the buttons.
  useEffect(() => { if (open && matchMedia('(hover: none) and (pointer: coarse)').matches) (document.activeElement as HTMLElement | null)?.blur(); }, [open]);
  useScan(() => miss('Finish with this window first, then scan again.'));
  return (
    <dialog ref={ref} aria-label={title} style={{ '--w': `${width ?? 520}px` } as any} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="sheet"><header><h2>{title}</h2><button type="button" className="x" onClick={onClose} aria-label={t('Close')}><Icon name="x" /></button></header>{open && children}</div>
    </dialog>
  );
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) { return <label className="field">{label}{children}{hint && <small>{hint}</small>}</label>; }
export function Check({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <label className="check"><input type="checkbox" checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span>{label}{hint && <small>{hint}</small>}</span></label>;
}
/** Shows money the way it is typed and hands back whole cents. */
export function MoneyInput({ value, onChange, ...x }: { value: number | null; onChange: (v: number | null) => void; autoFocus?: boolean; placeholder?: string; required?: boolean }) {
  const { s } = useCore(), show = (v: number | null) => (v === null ? '' : (v / 10 ** s.decimals).toFixed(s.decimals));
  const [text, setText] = useState(show(value)), last = useRef(value);
  useLayoutEffect(() => { if (value !== last.current) { last.current = value; setText(show(value)); } }, [value]);
  return <input {...x} inputMode="decimal" value={text} onFocus={(e) => e.target.select()} onChange={(e) => { setText(e.target.value); last.current = e.target.value.trim() ? toMinor(e.target.value, s.decimals) : null; onChange(last.current); }} />;
}
export function Pad({ onKey, dot, disabled }: { onKey: (k: string) => void; dot?: boolean; disabled?: boolean }) {
  return <div className="pad" dir="ltr">{['1', '2', '3', '4', '5', '6', '7', '8', '9', dot ? '.' : '', '0', '⌫'].map((k, i) => (k ? <button key={i} type="button" className="btn" disabled={disabled} onClick={() => onKey(k)} aria-label={k === '⌫' ? 'Delete' : k}>{k}</button> : <span key={i} />))}</div>;
}
export const press = (text: string, k: string) => (k === '⌫' ? text.slice(0, -1) : text + k);
export function PinEntry({ onDone, busy }: { onDone: (pin: string) => void; busy?: boolean }) {
  const [pin, setPin] = useState(''), { t } = useCore();
  const go = () => { if (pin.length >= 4) { onDone(pin); setPin(''); } };
  useScan(() => setPin(''));
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) setPin((p) => (p.length < 8 ? p + e.key : p)); else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1)); else if (e.key === 'Enter') { e.preventDefault(); go(); } };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });
  return <div className="form"><div className="pins" role="status" aria-label={`${pin.length} ${t('digits entered')}`}>{Array.from({ length: Math.max(4, pin.length) }, (_, i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}</div><Pad disabled={busy} onKey={(k) => setPin((p) => press(p, k).slice(0, 8))} /><button type="button" className="btn main big" disabled={pin.length < 4 || busy} onClick={go}>{t('Continue')}</button></div>;
}
export function Steps({ value, onChange, min = 1, max = 999, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  const { t } = useCore();
  return <span className="steps" role="group" aria-label={label}><button type="button" className="btn" disabled={value <= min} aria-label={`${t('One less')}: ${label}`} onClick={() => onChange(value - 1)}>−</button><b>{value}</b><button type="button" className="btn" disabled={value >= max} aria-label={`${t('One more')}: ${label}`} onClick={() => onChange(value + 1)}>+</button></span>;
}
/** Loads again every few seconds, so what others do shows up here. */
export function useLive<T = any>(path: string | null, every = 3000) { const x = useLoad<T>(path); useEffect(() => { if (!path) return; const i = setInterval(() => { if (!document.hidden) void x.load(); }, every); return () => clearInterval(i); }, [x.load, every]); return x; }
export const Failed = ({ error, retry }: { error: Problem; retry?: () => void }) => { const { t } = useCore(); return <div className="empty"><p>{t(error.message)}</p>{retry && <button className="btn" onClick={retry}>{t('Try again')}</button>}</div>; };
export const makeMoney = (s: Settings) => ({ cash: (n: number) => money(n, s), plain: (n: number) => plainMoney(n, s) });
export function Footer() {
  const { boot, status, t } = useCore(), scanner = useCable(), e = status.etims, bad = (x: string) => <span className="badtext">{x}</span>;
  return (
    <footer className="foot">
      <span className="by"><img src="/pizza-technologies.svg" alt="" /><span>{t('Powered by')} <a href="https://pizzatechnologies.dpdns.org" target="_blank" rel="noopener">Pizza Technologies</a></span></span>
      {boot.me && <div className="state" role="status">
        {boot.mode === 'till' && (status.sync?.ok === false ? bad(`${t('Shop computer is off. Sales are saved here')}${status.unsent ? ` (${status.unsent})` : ''}`) : status.sync?.loading ? <span>{t('Copying products')} {Math.round((status.sync.loading / Math.max(1, status.sync.of)) * 100)}%</span> : <span>{t('Connected to the shop computer')}</span>)}
        {e?.on && (e.rejected ? bad(`${t('KRA refused')} ${e.rejected}`) : e.waiting ? bad(`${t('Waiting for KRA')}: ${e.waiting}`) : <span>{t('eTIMS ready')}</span>)}
        {status.importing && <span>{t('Importing')} {status.importing.read.toLocaleString()}</span>}
        {scanner.cable && !scanner.on && bad(t('Scanner not connected'))}
        {status.kitchen?.map((k: Row) => <span key={k.name} className="badtext">{k.name}: {t('printer not answering')}</span>)}
        {status.backup?.ok === false && bad(t('Backup failed'))}
        {status.ojo && (!status.ojo.ok ? bad(t('Ojo Sentinels is not connected')) : status.ojo.stuck > 0 && bad(`${t('Ojo Sentinels needs a look')}: ${status.ojo.stuck}`))}
        <span>{boot.device.name}</span>
      </div>}
    </footer>
  );
}
