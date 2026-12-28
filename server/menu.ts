import { randomBytes } from 'node:crypto';
import type { Row } from './db.ts';
import { type App, fail } from './app.ts';

/** Stock taken when something is sold: a product and how much of it, in thousandths. */
export interface Use { id: number; qty: number }
/** A choice the guest made, with the name and price it had at that moment. */
export interface Mod { id: string; name: string; price: number; use?: Use[] }
export interface Choice { id: number; name: string; min: number; max: number; options: Mod[] }

/** Ingredients with the names people know them by, for the screens that edit them. */
export const named = (app: App, use: Use[]) => use.map((u) => ({ ...u, ...(app.db.get('SELECT name,unit,cost FROM product WHERE id=?', u.id) ?? { name: '?' }) }));
export const listChoices = (app: App): Choice[] => app.db.all('SELECT id,name,min,max,options FROM choice WHERE active=1 ORDER BY name').map((c) => ({ ...c, options: JSON.parse(c.options).map((o: Mod) => (o.use ? { ...o, use: named(app, o.use) } : o)) }) as Choice);

function checkUse(app: App, use: unknown): Use[] {
  const out = new Map<number, number>();
  for (const u of Array.isArray(use) ? use : []) {
    if (!Number.isSafeInteger(u?.qty) || u.qty <= 0) fail('Check the amounts of the ingredients.');
    const p = app.db.get('SELECT name,recipe FROM product WHERE id=? AND active=1', u.id) ?? fail('An ingredient no longer exists. Choose it again.', 409);
    if (p!.recipe) fail(`${p!.name} has its own recipe, so it cannot be an ingredient.`);
    out.set(u.id, (out.get(u.id) ?? 0) + u.qty);
  }
  return [...out].map(([id, qty]) => ({ id, qty }));
}
export function checkRecipe(app: App, recipe: unknown, self?: number): Use[] {
  const out = checkUse(app, recipe);
  if (self && out.some((u) => u.id === self)) fail('A product cannot be an ingredient of itself.');
  if (self && out.length && app.db.get('SELECT 1 FROM product p, json_each(p.recipe) u WHERE p.recipe IS NOT NULL AND p.active=1 AND u.value->>\'id\'=?', self)) fail('This product is an ingredient of another one, so it cannot have a recipe.');
  return out;
}

export function saveChoice(app: App, c: { id?: number; name: string; min?: number; max?: number; options?: Partial<Mod>[]; active?: boolean }) {
  const name = String(c.name ?? '').trim(), old = c.id ? app.db.get('SELECT options FROM choice WHERE id=?', c.id) ?? fail('That choice no longer exists.', 404) : null;
  if (!name) fail('Give the choice a name, such as Size.');
  const known = new Set((old ? JSON.parse(old.options) : []).map((o: Mod) => o.id));
  const options = (c.options ?? []).map((o) => {
    const title = String(o.name ?? '').trim();
    if (!title) fail('Give every option a name.');
    if (!Number.isSafeInteger(o.price ?? 0)) fail(`Check the price of ${title}.`);
    const use = checkUse(app, o.use);
    return { id: known.has(o.id) ? o.id! : randomBytes(6).toString('hex'), name: title, price: o.price ?? 0, ...(use.length ? { use } : {}) };
  });
  const min = c.min ?? 0, max = c.max ?? 1, active = c.active ?? true;
  if (active && !options.length) fail('Add at least one option.');
  if (![min, max].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 50) || max < Math.max(1, min)) fail('Check how many options a guest can choose.');
  const row = { name, min, max, options: JSON.stringify(options), active, rev: 0 };
  app.db.tx(() => { row.rev = app.db.rev(); if (c.id) app.db.update('choice', c.id, row); else app.db.insert('choice', row); });
  return listChoices(app);
}

/** Turns the options a guest picked into names and prices from this computer's own records, and refuses an unfinished choice. */
export function choose(app: App, p: Row, picks: string[] = []): Mod[] {
  const out: Mod[] = [];
  for (const id of p.choices as number[]) {
    const c = app.db.get('SELECT name,min,max,options FROM choice WHERE id=? AND active=1', id);
    if (!c) continue;
    const got = (JSON.parse(c.options) as Mod[]).flatMap((o) => picks.filter((x) => x === o.id).map(() => o));
    if (got.length < c.min) fail(`Choose ${c.name} for ${p.name}.`, 409);
    if (got.length > c.max) fail(`${p.name} can have at most ${c.max} of ${c.name}.`);
    out.push(...got);
  }
  if (out.length !== picks.length) fail(`An option of ${p.name} is no longer offered. Remove it and add it again.`, 409);
  return out;
}
export const extras = (mods: Mod[]) => mods.reduce((a, m) => a + m.price, 0);

/** Everything one line takes out of stock besides the product itself, and what the line costs the business. */
export function takes(app: App, p: Row, mods: Mod[], qty: number) {
  const sum = new Map<number, number>();
  for (const u of [...(p.recipe as Use[]), ...mods.flatMap((m) => m.use ?? [])]) sum.set(u.id, (sum.get(u.id) ?? 0) + Math.round((u.qty * qty) / 1000));
  const uses = [...sum].map(([id, q]) => ({ id, qty: q })).filter((u) => u.qty > 0);
  const cost = uses.reduce((a, u) => a + Math.round(((app.db.get('SELECT cost FROM product WHERE id=?', u.id)?.cost ?? 0) * u.qty) / 1000), p.recipe.length ? 0 : Math.round((p.cost * qty) / 1000));
  return { uses, cost };
}
