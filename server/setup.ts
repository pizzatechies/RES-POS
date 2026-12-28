import { fail } from './app.ts';
import type { App } from './app.ts';
import type { Service } from './service.ts';
import { hashPin } from './auth.ts';
import { saveCategory, saveProduct } from './products.ts';
import { listChoices, saveChoice } from './menu.ts';
import { savePlan } from './orders.ts';
import { defaults, KENYA_TAXES, restaurantRoles, type Settings } from '../shared/settings.ts';
import { wordsFor } from '../shared/words.ts';

const SHELF: [string, string, [string, number, string, number?][]][] = [
  ['Dairy', '#2f7fb8', [['Fresh milk 500ml', 60, '6161100100015'], ['Natural yoghurt 500g', 145, '6161100100022'], ['Butter 250g', 320, '6161100100039'], ['Cheddar cheese', 1250, '10001', 1]]],
  ['Bakery', '#b9722c', [['White bread 400g', 65, '6161100200012'], ['Brown bread 600g', 95, '6161100200029'], ['Mandazi, pack of 6', 60, '6161100200036']]],
  ['Fruit and vegetables', '#4c8f3a', [['Bananas', 130, '10002', 1], ['Tomatoes', 110, '10003', 1], ['Red onions', 120, '10004', 1], ['Avocado', 25, '6161100300011'], ['Potatoes', 85, '10005', 1]]],
  ['Pantry', '#a8482f', [['Maize flour 2kg', 180, '6161100400018'], ['Sugar 1kg', 190, '6161100400025'], ['Pishori rice 1kg', 180, '6161100400032'], ['Cooking oil 1L', 330, '6161100400049'], ['Tea leaves 100g', 95, '6161100400056'], ['Eggs, tray of 30', 450, '6161100400063'], ['Table salt 500g', 25, '6161100400070']]],
  ['Drinks', '#7a4fa3', [['Drinking water 1L', 60, '6161100500015'], ['Orange juice 1L', 260, '6161100500022'], ['Cola 500ml', 70, '6161100500039']]],
  ['Household', '#3c6e71', [['Bar soap 800g', 120, '6161100600012'], ['Washing powder 1kg', 285, '6161100600029'], ['Toilet paper, 10 rolls', 390, '6161100600036']]],
];
// Ingredients: name, price for one, unit, how much is in the store.
const STORE: Record<string, [string, number, string, number]> = {
  bun: ['Burger buns', 25, '', 120], beef: ['Beef patties', 110, '', 80], chicken: ['Chicken', 650, 'kg', 24], goat: ['Goat meat', 780, 'kg', 30], tilapia: ['Whole tilapia', 320, '', 25], cheese: ['Mozzarella', 1150, 'kg', 10],
  dough: ['Pizza dough balls', 45, '', 60], sauce: ['Tomato sauce', 260, 'kg', 12], chips: ['Potatoes for chips', 85, 'kg', 60], flour: ['Ugali flour', 90, 'kg', 40], greens: ['Sukuma wiki', 70, 'kg', 15], coffee: ['Coffee beans', 1400, 'kg', 6], milk: ['Milk', 120, 'litre', 30],
};
type Dish = [name: string, price: number, station: string | null, recipe: [string, number][], choices?: string[]];
const MENU: [string, string, Dish[]][] = [
  ['Starters', '#c98a3a', [['Samosas, 3 pieces', 250, 'kitchen', []], ['Chicken wings', 550, 'grill', [['chicken', .35]], ['Sauce']], ['Soup of the day', 300, 'kitchen', []]]],
  ['Burgers', '#b8562f', [['Classic beef burger', 750, 'grill', [['bun', 1], ['beef', 1], ['chips', .2]], ['How cooked', 'Extras']], ['Cheeseburger', 850, 'grill', [['bun', 1], ['beef', 1], ['cheese', .04], ['chips', .2]], ['How cooked', 'Extras']], ['Grilled chicken burger', 780, 'grill', [['bun', 1], ['chicken', .18], ['chips', .2]], ['Extras']]]],
  ['Pizza', '#a83f3a', [['Margherita', 900, 'kitchen', [['dough', 1], ['sauce', .1], ['cheese', .12]], ['Size', 'Extras']], ['Chicken and mushroom', 1150, 'kitchen', [['dough', 1], ['sauce', .1], ['cheese', .12], ['chicken', .15]], ['Size', 'Extras']], ['Pepperoni', 1200, 'kitchen', [['dough', 1], ['sauce', .1], ['cheese', .12]], ['Size', 'Extras']]]],
  ['From the grill', '#8a5a2b', [['Nyama choma, half kilo', 900, 'grill', [['goat', .5]], ['Served with']], ['Half chicken', 850, 'grill', [['chicken', .6]], ['Served with', 'Sauce']], ['Whole tilapia', 950, 'grill', [['tilapia', 1]], ['Served with']]]],
  ['Sides', '#6b8f3a', [['Chips', 200, 'kitchen', [['chips', .3]]], ['Ugali', 100, 'kitchen', [['flour', .2]]], ['Sukuma wiki', 120, 'kitchen', [['greens', .2]]], ['Kachumbari', 100, 'kitchen', []]]],
  ['Drinks', '#3f7f8c', [['Cappuccino', 280, 'bar', [['coffee', .018], ['milk', .15]], ['Milk']], ['Fresh passion juice', 250, 'bar', []], ['Masala tea', 180, 'bar', [['milk', .2]]], ['Soda 300ml', 100, null, []], ['Mineral water 500ml', 80, null, []]]],
  ['Desserts', '#8c5a86', [['Chocolate cake', 350, 'kitchen', []], ['Fruit salad', 300, 'kitchen', []]]],
];
const CHOICES: [string, number, number, [string, number, [string, number][]?][]][] = [
  ['Size', 1, 1, [['Medium', 0], ['Large', 350, [['dough', 1], ['cheese', .08]]]]],
  ['How cooked', 1, 1, [['Medium', 0], ['Well done', 0]]],
  ['Extras', 0, 4, [['Extra cheese', 120, [['cheese', .04]]], ['Extra beef patty', 220, [['beef', 1]]], ['Avocado', 80]]],
  ['Served with', 1, 1, [['Chips', 0, [['chips', .3]]], ['Ugali', 0, [['flour', .2]]], ['Rice', 0]]],
  ['Sauce', 0, 2, [['Hot', 0], ['Barbecue', 0], ['Garlic', 0]]],
  ['Milk', 0, 1, [['Oat milk', 80], ['No milk', 0]]],
];

function sampleMenu(app: App, unit: number, sort: number) {
  const cat = saveCategory(app, { name: 'Ingredients', color: '#6d6a60', sort: 99 }).find((c) => c.name === 'Ingredients')!.id, tax = app.settings.defaultTax, ids: Record<string, number> = {};
  const use = (list: [string, number][] = []) => list.map(([k, n]) => ({ id: ids[k], qty: Math.round(n * 1000) }));
  for (const [k, [name, cost, u, have]] of Object.entries(STORE)) ids[k] = saveProduct(app, { name, price: 0, cost: cost * unit, unit: u, weighed: !!u, sold: false, category_id: cat, stock: have * 1000, low: Math.round(have / 6) * 1000, tax }).id;
  for (const [name, min, max, options] of CHOICES) saveChoice(app, { name, min, max, options: options.map(([n, price, u]) => ({ name: n, price: price * unit, use: use(u) })) });
  const choice = new Map(listChoices(app).map((c) => [c.name, c.id]));
  MENU.forEach(([name, color, dishes], n) => {
    const id = saveCategory(app, { name, color, sort: sort + n }).find((c) => c.name === name)!.id;
    for (const [title, price, station, recipe, pick] of dishes) saveProduct(app, { name: title, price: price * unit, category_id: id, station, recipe: use(recipe), track: station === null, stock: station === null ? 96_000 : undefined, cost: station === null ? Math.round(price * unit * .45) : 0, choices: pick?.map((c) => choice.get(c)!), tax });
  });
}
const table = (name: string, x: number, y: number, seats = 4, round = false, w = 150, h = 170) => ({ id: '', name, seats, x, y, w, h, round });
const FLOOR = [
  { id: '', name: 'Inside', tables: [table('1', 60, 70, 2, true, 130, 150), table('2', 270, 70, 2, true, 130, 150), table('3', 480, 70), table('4', 710, 70), table('5', 60, 390, 6, false, 230, 170), table('6', 360, 390, 6, false, 230, 170), table('7', 680, 390, 8, false, 260, 170), table('8', 60, 710), table('9', 290, 710), table('10', 520, 710)] },
  { id: '', name: 'Terrace', tables: [table('T1', 80, 110, 4, true, 160, 180), table('T2', 340, 110, 4, true, 160, 180), table('T3', 600, 110, 4, true, 160, 180), table('T4', 80, 480, 6, false, 240, 170), table('T5', 420, 480, 6, false, 240, 170)] },
];

export interface SetupIn { shop: string; type?: 'shop' | 'restaurant' | 'both'; country: string; currency: string; decimals: number; locale: string; language: string; taxName?: string; taxRate?: number; taxInclusive?: boolean; owner: string; pin: string; demo?: boolean }
export function setup(v: Service, x: SetupIn) {
  const { app } = v;
  if (app.device.mode !== 'new') fail('This computer is already set up.', 409);
  if (!x.shop?.trim()) fail('Enter the name of the business.');
  if (!x.owner?.trim()) fail('Enter your name.');
  if (!/^[A-Z]{3}$/.test(x.currency) || ![0, 1, 2, 3].includes(x.decimals)) fail('Choose the currency.');
  const type = x.type ?? 'shop', food = type !== 'shop';
  if (!['shop', 'restaurant', 'both'].includes(type)) fail('Choose what kind of business this is.');
  const kenya = x.country === 'KE', pin = hashPin(String(x.pin ?? '')), unit = 10 ** x.decimals, t = wordsFor({ language: x.language, words: {} });
  const rate = Number(x.taxRate) || 0;
  if (rate < 0 || rate > 100) fail('The tax rate is between 0 and 100.');
  const s: Partial<Settings> = {
    business: { type }, shop: { ...defaults.shop, name: x.shop.trim() }, country: x.country, currency: x.currency, decimals: x.decimals, locale: x.locale, language: x.language, taxInclusive: kenya || x.taxInclusive !== false,
    taxes: kenya ? KENYA_TAXES : [{ code: 'A', name: x.taxName?.trim() || 'Tax', rate }, ...(rate ? [{ code: 'Z', name: 'No tax', rate: 0 }] : [])], defaultTax: kenya ? 'B' : 'A',
    receipt: { ...defaults.receipt, footer: t(type === 'restaurant' ? 'Thank you, see you again soon' : defaults.receipt.footer) }, cashRounding: kenya ? 100 : 1, payments: defaults.payments.map((p) => (kenya && p.id === 'mobile' ? { ...p, label: 'M-Pesa' } : p)), points: { ...defaults.points, earnPer: 100 * unit, value: unit },
    ...(food ? restaurantStart(t) : {}),
  };
  app.db.tx(() => {
    app.saveSettings(s);
    app.db.insert('staff', { name: x.owner.trim(), pin, role: 'admin', rev: app.db.rev() });
    if (food) savePlan(app, structuredClone(FLOOR).map((a) => ({ ...a, name: t(a.name) })));
    if (x.demo && food) sampleMenu(app, unit, 0);
    if (x.demo && type !== 'restaurant') SHELF.forEach(([name, color, items], n) => {
      const same = food && app.db.get('SELECT id FROM category WHERE name=?', name), cat = same ? same.id as number : saveCategory(app, { name, color, sort: (food ? 20 : 0) + n }).find((c) => c.name === name)!.id;
      for (const [title, price, code, weighed] of items) saveProduct(app, {
        name: title, price: price * unit, cost: Math.round(price * unit * 0.78), category_id: cat, weighed: !!weighed, unit: weighed ? 'kg' : '', codes: [code], stock: (weighed ? 40 : 60) * 1000, low: 10_000,
        tax: kenya && ['Dairy', 'Bakery', 'Fruit and vegetables'].includes(name) ? 'A' : undefined,
      });
    });
    app.saveDevice({ mode: 'shop', code: 'T1', name: 'Till 1' });
  });
  return { ok: true };
}
/** What a business gets when it starts serving food: a waiter and a cook, three stations, tips and common notes. All of it can be changed. */
export function restaurantStart(t: (en: string) => string, roles = defaults.roles): Partial<Settings> {
  const station = (id: string, name: string) => ({ id, name: t(name), printer: { kind: 'none' as const, target: '', width: 80 as const } });
  return {
    roles: restaurantRoles(roles), kitchen: { stations: [station('kitchen', 'Kitchen'), station('grill', 'Grill'), station('bar', 'Bar')] },
    tips: { ...defaults.tips, on: true }, dining: { ...defaults.dining, notes: ['No onions', 'No salt', 'Extra spicy', 'Not spicy', 'Allergy'].map(t) },
  };
}
