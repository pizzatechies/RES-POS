# Pizza RES-POS Implementation Plan

> Executed inline (superpowers:executing-plans) in one session. The owner said "build", so there is no second approval stop.

**Goal:** Add tables, orders, a kitchen, choices, recipes, tips and service charge to the Pizza POS engine, chosen at first start.
**Architecture:** A local HTTP server (`server/`) owns a SQLite database and serves the React screens (`web/`). Electron
(`desktop/`) wraps it. Orders live on the shop computer; connected tills pass order requests on to it and take payment themselves.
**Tech stack:** Node 22.18+, node:sqlite with FTS5, React 19, Vite, Electron, electron-builder, node:test, Playwright.
**Spec:** docs/superpowers/specs/2026-12-28-restaurant-pos-design.md

## Global constraints
Money = integer minor units. Quantity = integer thousandths. The server recomputes every total. Repeatable writes carry an
id. No native modules. No internet needed except eTIMS, outside points and links. Footer always shows the logo, "Powered by
Pizza Technologies" and the link. Restaurant screens appear only when `settings.business.type` is `restaurant` or `both`.

## Review focus
1. Two waiters open the same free table at once: one order, both land on it.
2. A phone sends the same items twice after a lost reply: the kitchen gets them once.
3. Bill split by item with a discount and service charge: the parts add up to the whole, to the cent, and nothing is paid twice.
4. A price or an extra changes while a table is eating: the guest pays the price they ordered at.
5. Kitchen printer is off for ten minutes: tickets print when it returns, and the screen said so meanwhile.

## Interfaces
- `shared/settings.ts`: `business: { type: 'restaurant' | 'shop' | 'both' }`, `service: { on, rate, tax, kinds, productId }`,
  `tips: { on, quick: number[] }`, `dining: { askGuests, lateAfter, notes: string[] }`; `serves(s): boolean`; perms `orders`, `void`, `kitchen`.
- `shared/calc.ts`: `priceCart(lines, { taxes, inclusive, cartDisc, service?: { rate, tax } })` returns `service: PricedLine | null`, included in totals.
- `server/menu.ts`: `choose(app, product, mods?: string[]) -> Chosen[]` (`{ id, name, price, use? }`), `listChoices`, `saveChoices`, `listStations`, `saveStations`, `ingredients(app, product, mods, qty) -> { id, qty }[]`.
- `server/orders.ts`: `floor`, `saveFloor`, `openOrder`, `getOrder`, `addItems`, `sendItems`, `editItem`, `voidItem`, `served`, `editOrder`, `moveOrder`, `mergeOrder`, `cancelOrder`, `handOver`, `billFor(app, order, items?)`, `applySale(app, bundle)`.
- `server/kitchen.ts`: `kitchen(app, station?)`, `done(app, ids)`, `recall(app, ids)`, `printTickets` job handler.
- `server/sales.ts`: `checkout(app, auth, input, staff, checkOnly?, bill?: Bill)`; `record` also uses ingredients and calls `applySale`.

## Tasks
- [x] 1. Identity (name, app id, port 4690, data folder) and the v2 schema on top of v1. Tests: a v1 database opens and keeps its sales.
- [x] 2. Business type, roles, first start and sample menu. Tests: a supermarket sees nothing new; a restaurant gets tables, stations, waiter and cook.
- [x] 3. `priceCart` with service charge; choices and recipes in `checkout`, `record` and `refund`. Tests: extras priced by the server, required choices enforced, ingredients leave and return, service taxed under its own label.
- [x] 4. `orders.ts` and its routes. Tests: review focus 1, 2 and 4, move, merge, cancel with permission.
- [x] 5. `kitchen.ts`, station printers, counter orders. Tests: review focus 5, cancelled items reach the kitchen, a repeat does not print twice.
- [x] 6. Paying an order: whole, by item, evenly, tips, from a connected till, with eTIMS. Tests: review focus 3, tip in the drawer count, a till pays a table.
- [x] 7. Look: palette, type, shell. `Shelf.tsx` shared by till and order.
- [x] 8. `Tables.tsx`, `Order.tsx`, `Pay.tsx`, `Kitchen.tsx`, settings for tables, kitchen and service, product form. Browser tests with screenshots.
- [x] 9. Reports, translations, desktop smoke check, installers workflow, README.
- [x] 10. 10,000,000 product measurement, review, push, installers built on all three systems.
