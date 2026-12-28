import { useSyncExternalStore } from 'react';
import { LineReader } from '../../shared/scanner.ts';
import { deliver } from './scan.ts';

/** Scanners on a serial cable or a USB port that acts like one (COM port). Chosen for each computer, and reconnected on its own. */
export interface Cable { name: string; baud: number; format: '8N1' | '7E1' | '7O1' }
interface Port { open(x: object): Promise<void>; close(): Promise<void>; readable: ReadableStream<Uint8Array> | null; setSignals(x: object): Promise<void> }
interface Serial { requestPort(): Promise<Port>; getPorts(): Promise<Port[]> }
declare global { interface Window { posPort?: Port } }
const serial = () => (navigator as any).serial as Serial | undefined, KEY = 'scanner-cable', wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

const load = (): Cable | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
let state: { cable: Cable | null; on: boolean } = { cable: load(), on: false }, turn = 0, chosen: Port | null = null, stopReading: (() => void) | null = null;
const heard = new Set<() => void>(), set = (x: Partial<typeof state>) => { state = { ...state, ...x }; heard.forEach((f) => f()); };
export const useCable = () => useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f); }; }, () => state);
export const cablesWork = () => !!serial();
/** The ports on this computer. Only the installed app can list them; a browser shows its own list instead. */
export const listPorts = async () => (window.posDesktop?.serial ? (await window.posDesktop.serial(null)).ports : null);

async function find(cable: Cable) {
  if (window.posDesktop?.serial) return (await window.posDesktop.serial(cable.name)).ok ? window.posPort ?? null : null;
  return chosen ?? (await serial()?.getPorts())?.[0] ?? null;
}
async function listen(port: Port, cable: Cable) {
  await port.open({ baudRate: cable.baud, dataBits: Number(cable.format[0]), parity: { N: 'none', E: 'even', O: 'odd' }[cable.format[1]], stopBits: 1 });
  // Many scanners stay silent until the computer says it is ready.
  await port.setSignals({ dataTerminalReady: true, requestToSend: true }).catch(() => {});
  set({ on: true });
  const lines = new LineReader(), text = new TextDecoder(), hand = (code: string) => deliver({ code, end: '', ms: 0, by: 'cable', typed: 0 }), from = port.readable!.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined; stopReading = () => void from.cancel().catch(() => {});
  try {
    for (;;) {
      const { value, done } = await from.read();
      if (done) return;
      clearTimeout(timer); lines.feed(text.decode(value, { stream: true })).forEach(hand);
      timer = setTimeout(() => { const c = lines.quiet(); if (c) hand(c); }, 120);
    }
  } finally { clearTimeout(timer); from.releaseLock(); stopReading = null; }
}
export async function startCable() {
  const mine = ++turn, cable = state.cable;
  stopReading?.();
  while (cable && mine === turn) {
    let port: Port | null = null;
    try { port = await find(cable); if (port && mine === turn) await listen(port, cable); } catch { /* unplugged or in use: tried again below */ }
    await port?.close().catch(() => {});
    if (mine !== turn) return;
    set({ on: false }); await wait(3000);
  }
}
export async function connectCable(cable: Cable) {
  if (!window.posDesktop?.serial) { chosen = await serial()!.requestPort().catch(() => null); if (!chosen) return; }
  localStorage.setItem(KEY, JSON.stringify(cable)); set({ cable, on: false }); void startCable();
}
export function forgetCable() { localStorage.removeItem(KEY); chosen = null; set({ cable: null, on: false }); void startCable(); }
