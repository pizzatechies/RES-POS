import type { Tax } from './calc.ts';

export const PERMS = {
  sell: 'Sell at the till', discount: 'Give discounts', price: 'Change a price at the till', refund: 'Refund sales',
  drawer: 'Open the cash drawer', cash: 'Cash in, cash out and cash-up', products: 'Edit products', stock: 'Receive and adjust stock',
  orders: 'Take orders at tables', void: 'Cancel food the kitchen has started', kitchen: 'Use the kitchen screen',
  customers: 'Edit customers and take account payments', reports: 'See reports and expenses', staff: 'Manage staff', settings: 'Change settings',
} as const;
export type Perm = keyof typeof PERMS;

export type PayKind = 'cash' | 'mobile' | 'card' | 'account' | 'points' | 'other';
export interface PayMethod { id: string; label: string; kind: PayKind; on: boolean; askRef?: boolean }
export interface Tile { label: string; color: string; productId?: number; categoryId?: number }
export interface ScaleRule { prefix: string; kind: 'weight' | 'price'; itemDigits: number; valueDigits: number; valueDecimals: number }
export interface Role { id: string; name: string; perms: Perm[] }
export type OrderKind = 'table' | 'takeaway' | 'delivery' | 'counter';
/** Where food is made. An order goes to the station its product belongs to: a screen, and a printer if there is one. With `paper`, nobody there looks at a screen, so nothing waits for "ready". */
export interface Station { id: string; name: string; paper?: boolean; printer: { kind: 'none' | 'network' | 'device'; target: string; width: 58 | 80 } }
export interface Table { id: string; name: string; seats: number; x: number; y: number; w: number; h: number; round: boolean }
export interface Area { id: string; name: string; tables: Table[] }
export const ORDER_KINDS: Record<OrderKind, string> = { table: 'Dine in', takeaway: 'Takeaway', delivery: 'Delivery', counter: 'Counter' };
export interface HttpCall { method: string; path: string; body: string }

export const TILL_ACTIONS = ['customer', 'discount', 'hold', 'held', 'refund', 'drawer', 'cash', 'clear'] as const;

export const defaults = {
  business: { type: 'shop' as 'shop' | 'restaurant' | 'both' },
  shop: { name: 'My Supermarket', address: '', phone: '', email: '', taxId: '', logo: '' },
  country: 'KE', locale: 'en-KE', language: 'en', currency: 'KES', decimals: 2,
  theme: { accent: '#e8bb5c', mode: 'dark' as 'auto' | 'light' | 'dark', density: 'comfortable' as 'comfortable' | 'compact', cartSide: 'right' as 'right' | 'left', corners: 14 },
  taxes: [{ code: 'A', name: 'Tax', rate: 0 }] as Tax[],
  taxInclusive: true, defaultTax: 'A', cashRounding: 1,
  payments: [
    { id: 'cash', label: 'Cash', kind: 'cash', on: true },
    { id: 'mobile', label: 'Mobile money', kind: 'mobile', on: true, askRef: true },
    { id: 'card', label: 'Card', kind: 'card', on: true, askRef: false },
    { id: 'account', label: 'On account', kind: 'account', on: true },
    { id: 'points', label: 'Points', kind: 'points', on: true },
  ] as PayMethod[],
  receipt: { header: '', footer: 'Thank you for shopping with us', width: 80 as 58 | 80, showLogo: true, showStaff: true, showBarcode: true, auto: true },
  till: {
    requireShift: true, allowNegativeStock: true, scanSound: true, tiles: [] as Tile[],
    actions: [...TILL_ACTIONS] as string[], quickCash: [] as number[],
  },
  service: { on: false, rate: 10, tax: '', kinds: ['table'] as OrderKind[], productId: 0 },
  tips: { on: false, quick: [5, 10, 15] },
  dining: { askGuests: true, lateAfter: 15, notes: [] as string[] },
  kitchen: { stations: [] as Station[] },
  scale: [{ prefix: '20', kind: 'weight', itemDigits: 5, valueDigits: 5, valueDecimals: 3 }] as ScaleRule[],
  productFields: [] as { key: string; label: string }[],
  points: { on: true, mode: 'builtin' as 'builtin' | 'external', name: 'points', earnPer: 10000, value: 100, minRedeem: 10 },
  loyalty: {
    name: '', url: '', headerName: 'Authorization', memberPath: '/members/{{card}}', memberName: 'name', memberPoints: 'points',
    earn: { method: 'POST', path: '/members/{{card}}/earn', body: '{"receipt":"{{receipt}}","amount":{{amount}},"points":{{points}}}' } as HttpCall,
    redeem: { method: 'POST', path: '/members/{{card}}/redeem', body: '{"receipt":"{{receipt}}","points":{{points}}}' } as HttpCall,
  },
  etims: {
    on: false, unit: 'oscu' as 'oscu' | 'vscu', env: 'sandbox' as 'sandbox' | 'production', vscuUrl: 'http://127.0.0.1:8088',
    pin: '', branch: '00', serial: '', offline: 'stop' as 'stop' | 'later', taxable: 'inclusive' as 'inclusive' | 'net',
    itemClass: '', kraLogo: '', cuId: '', taxpayer: '', ready: false,
  },
  ojo: { on: false, items: false, host: '' },
  roles: [
    { id: 'admin', name: 'Owner', perms: Object.keys(PERMS) as Perm[] },
    { id: 'manager', name: 'Manager', perms: ['sell', 'discount', 'price', 'refund', 'drawer', 'cash', 'products', 'stock', 'customers', 'reports'] },
    { id: 'cashier', name: 'Cashier', perms: ['sell', 'cash'] },
  ] as Role[],
  words: {} as Record<string, string>,
  backup: { on: true, folder: '', keep: 14 },
};
export type Settings = typeof defaults;

/** The five tax labels KRA defines for eTIMS (OSCU specification v2.0, section 4.1). */
export const KENYA_TAXES: Tax[] = [
  { code: 'A', name: 'Exempt', rate: 0 }, { code: 'B', name: 'VAT 16%', rate: 16 }, { code: 'C', name: 'Zero rated', rate: 0 },
  { code: 'D', name: 'Non-VAT', rate: 0 }, { code: 'E', name: 'VAT 8%', rate: 8 },
];

/** Whether this business serves food: tables, orders and the kitchen are shown only then. */
export const serves = (s: Pick<Settings, 'business'>) => s.business.type !== 'shop';
const STAFF: Role[] = [{ id: 'waiter', name: 'Waiter', perms: ['orders'] }, { id: 'cook', name: 'Cook', perms: ['kitchen'] }];
const EXTRA: Record<string, Perm[]> = { manager: ['orders', 'void', 'kitchen'], cashier: ['orders'] };
/** Gives existing roles what a restaurant needs and adds a waiter and a cook. */
export const restaurantRoles = (roles: Role[]): Role[] => [...roles.map((r) => ({ ...r, perms: [...new Set([...r.perms, ...(EXTRA[r.id] ?? [])])] })), ...STAFF.filter((x) => !roles.some((r) => r.id === x.id))];

export function mergeSettings(saved: any): Settings {
  const merge = (base: any, over: any): any => {
    if (over === undefined || over === null) return structuredClone(base);
    if (Array.isArray(base) || typeof base !== 'object' || typeof over !== 'object' || Array.isArray(over)) return over;
    const out: any = { ...over };
    for (const k of Object.keys(base)) out[k] = merge(base[k], over[k]);
    return out;
  };
  return merge(defaults, saved ?? {});
}
export const permsOf = (s: Settings, role: string): Perm[] => (role === 'admin' ? (Object.keys(PERMS) as Perm[]) : s.roles.find((r) => r.id === role)?.perms ?? []);
