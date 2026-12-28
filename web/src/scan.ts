import { useEffect, useRef } from 'react';
import { KeyReader, QUIET, type Scan } from '../../shared/scanner.ts';

/**
 * Every scan goes to the screen or window on top, wherever the cursor is. What the scanner typed on the way is taken back,
 * so a barcode never ends up as a quantity, a price or cash, and its Enter never presses a button.
 */
interface Taker { take: (s: Scan) => void }
const takers: Taker[] = [];
let next: Scan | null = null, miss = (_: string) => {};
export const deliver = (s: Scan) => { const t = takers.at(-1); if (t) t.take(s); else miss('That was a barcode. Open the till to sell it.'); };
/** Hands a scan to the screen underneath once this one has closed. */
export const passOn = (s: Scan) => { next = s; };
export function useScan(take: (s: Scan) => void) {
  const now = useRef(take); now.current = take;
  useEffect(() => {
    const me: Taker = { take: (s) => now.current(s) };
    takers.push(me);
    return () => { takers.splice(takers.indexOf(me), 1); if (next) { const s = next; next = null; setTimeout(() => deliver(s)); } };
  }, []);
}

let sound = true, audio: AudioContext | null = null;
export const setSound = (on: boolean) => { sound = on; };
/** Two rising notes: a new order for the kitchen. */
export function chime() {
  try {
    audio ??= new AudioContext(); void audio.resume();
    for (const [i, hz] of [660, 990].entries()) { const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + i * 0.18; o.frequency.value = hz; g.gain.setValueAtTime(0.25, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.5); o.connect(g).connect(audio.destination); o.start(at); o.stop(at + 0.5); }
  } catch { /* this computer has no sound */ }
}
/** Cashiers look at the goods, not the screen, so a scan that did not work has to be heard. */
export function beep() {
  if (!sound) return;
  try {
    audio ??= new AudioContext(); void audio.resume();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'square'; o.frequency.value = 300; g.gain.value = 0.12; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.35);
  } catch { /* this computer has no sound */ }
}

type Box = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const isBox = (e: unknown): e is Box => (e instanceof HTMLInputElement && !/^(checkbox|radio|button|submit|file|color|range)$/.test(e.type)) || e instanceof HTMLTextAreaElement || e instanceof HTMLSelectElement;
/** Sets a box the way typing does, so the screen notices. */
function put(e: Box, v: string) {
  if (!e.isConnected || e.value === v) return;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value')!.set!.call(e, v);
  e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

/** A box marked data-scan="text" is meant to be scanned into. A box marked "home" is where typing goes when nothing is chosen. */
export function listenForScans(say: (text: string) => void) {
  miss = say;
  const reader = new KeyReader();
  // What each box held before each key, to take back the scanner's keys and keep what a person typed.
  let before: { box: Box; was: string; key: number }[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined, last: EventTarget | null = null;
  const finish = (s: Scan) => {
    // With nothing on screen waiting for a scan, it may still be meant as text, but never as a number.
    if (!takers.length && isBox(last) && last.inputMode !== 'decimal') return false;
    const back = new Map<Box, string>();
    for (const b of before) if (b.key >= s.typed && !back.has(b.box)) back.set(b.box, b.was);
    back.forEach((was, box) => put(box, was));
    deliver(s);
    return true;
  };
  const wants = () => isBox(last) && last.dataset.scan === 'text';
  const key = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    const r = reader.feed({ key: e.key, code: e.code, at: e.timeStamp, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, shift: e.shiftKey, repeat: e.repeat }), stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    clearTimeout(timer); last = e.target;
    if (r === 'start') before = [];
    if (r === 'start' || r === 'more') {
      for (const box of new Set([last, document.querySelector('[data-scan=home]')])) if (isBox(box)) before.push({ box, was: box.value, key: reader.size - 1 });
      if (e.key === ' ' && !isBox(last) && reader.size > 2) e.preventDefault();
    } else if (r === 'swallow') stop();
    else if (r !== 'pass' && !wants() && finish(r)) stop();
    if (reader.size) timer = setTimeout(() => { const s = reader.quiet(performance.now()); if (s && !wants()) finish(s); }, QUIET + 10);
  };
  addEventListener('keydown', key, true);
  return () => { clearTimeout(timer); removeEventListener('keydown', key, true); };
}
