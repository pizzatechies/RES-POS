import type { ReactNode } from 'react';
import type { Area, Table } from '../../shared/settings.ts';

/** The plan is 1000 across and 1000 down, drawn a little wider than it is tall, so equal numbers do not look equal: this evens them out. */
export const DEEP = 880;
/** Chairs around a table, as places on its edge in percent. The first ones are where the guests sit. */
function chairs(t: Table): [number, number, number][] {
  const n = Math.min(t.seats, 14);
  if (t.round) return Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return [50 + 50 * Math.cos(a), 50 + 50 * Math.sin(a), (a * 180) / Math.PI + 90]; });
  const wide = t.w >= t.h * (DEEP / 1000) * 0.98, far = Math.ceil(n / 2), out: [number, number, number][] = [];
  for (let i = 0; i < n; i++) { const first = i % 2 === 0, at = ((Math.floor(i / 2) + 1) / ((first ? far : n - far) + 1)) * 100, side = first ? 0 : 100; out.push(wide ? [at, side, 0] : [side, at, 90]); }
  return out;
}
export interface Look { state?: string; lines?: ReactNode; guests?: number; label: string }
export function Plan({ area, look, onTap, picked, edit, onDown, children }: { area: Area; look: (t: Table) => Look; onTap?: (t: Table) => void; picked?: string; edit?: boolean; onDown?: (t: Table, e: React.PointerEvent<HTMLButtonElement>) => void; children?: ReactNode }) {
  return <div className={`plan ${edit ? 'drawing' : ''}`} style={{ '--deep': DEEP } as any}>
    {area.tables.map((t) => { const x = look(t); return <button key={t.id} type="button" className={`seat ${t.round ? 'round' : ''} ${picked === t.id ? 'picked' : ''}`} data-state={x.state} data-table={t.name} aria-label={x.label} style={{ left: `${t.x / 10}%`, top: `${t.y / 10}%`, width: `${t.w / 10}%`, height: `${t.h / 10}%` }} onClick={() => onTap?.(t)} onPointerDown={onDown && ((e) => onDown(t, e))}>
      {chairs(t).map(([l, p, r], i) => <i key={i} className={`chair ${i < (x.guests ?? 0) ? 'on' : ''}`} style={{ left: `${l}%`, top: `${p}%`, rotate: `${r}deg` }} />)}
      <span className="top"><b style={t.name.length > 3 ? { fontSize: t.name.length > 5 ? '.92rem' : '1.15rem' } : undefined}>{t.name}</b>{x.lines}</span></button>; })}
    {children}
  </div>;
}
