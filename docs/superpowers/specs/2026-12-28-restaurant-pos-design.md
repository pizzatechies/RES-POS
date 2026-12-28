# Pizza RES-POS: one app for restaurants and supermarkets

Approved 28 Dec 2026 ("Build one app for both"). Text marked *(builder's call)* was not discussed with the owner.

## Why
The Pizza POS page sells to restaurants, but its app only suits places that order and pay at the counter: no tables, no
kitchen tickets, no recipes. This app closes that gap and still runs a supermarket, so one installer serves every customer.

## What it does
- **First start:** choose Restaurant, Supermarket or Both, then country, currency, tax and language. Can be changed later.
- **Tables:** the owner draws the floor plan. Colour *and words* show free, eating, food ready and bill printed.
- **Orders:** dine-in, takeaway and delivery. Sizes, extras and notes such as "no onions". Items can be kept for later.
  Move or merge tables. Split the bill by item or evenly. Tips. Service charge.
- **Kitchen:** orders go by station (grill, bar) to a kitchen screen and, if there is one, a printer. Cooks mark food ready
  and the waiter sees it. Cancelled items are shown to the kitchen too.
- **Recipes:** selling a burger takes the bun and beef out of stock. Extras can use stock as well.
- **Look:** dark, with the gold of the Pizza Technologies logo, and large touch buttons. Colours, logo, words, layout and
  receipts are changed in Settings.
- **Footer:** the logo and "Powered by Pizza Technologies", the name linked to https://pizzatechnologies.dpdns.org. There is
  no setting that removes it.
- **Kept from Pizza POS:** Windows, Linux and macOS, selling without internet, up to 10,000,000 products, more tills and
  phones, the shop's own points or an outside points system, KRA eTIMS, imports, stock, reports, backups.

## Not in this version
Automatic M-Pesa requests, online booking, delivery-app links, code-signing certificates, recipes inside recipes.

## Approaches
1. **Copy the Pizza POS engine here and add the restaurant side (chosen).** Keeps tested work. Shared fixes must be made in
   both repositories.
2. Start from zero. Repeats weeks of tested work for no gain the customer sees.
3. Add it to the Pizza POS repository. One codebase, but the owner asked for it in this one, and it would change an app
   that is already being sold.

## Rules that matter
- The server prices everything. A browser never decides a price, an extra's price or the service charge.
- Money is whole minor units, quantity is thousandths.
- An order keeps the prices it was taken at, even if the menu changes before the guest pays.
- One open order for each table. Two waiters opening the same table land on the same order.
- Every action that a retry could repeat carries an id, and repeating it changes nothing.
- An item the kitchen has received can only be cancelled with permission and a reason.
- Tables, orders and the kitchen live on the shop computer. If it is off, a connected till still sells at the counter.
- Service charge is a line on the sale with its own tax label, because countries tax it differently. Tips are not sales and
  carry no tax.

## Builder's calls
- *(builder's call)* Name and identity: **Pizza RES-POS**, its own app id, data folder and port 4690, so it can sit beside Pizza
  POS on one computer. A Pizza POS backup can be restored into it.
- *(builder's call)* Splitting evenly makes one receipt with several payments. Splitting by item makes a receipt for each payment.
- *(builder's call)* Counter sales with kitchen items get an order number and appear in the kitchen.
- *(builder's call)* Kitchen printers are network or cable receipt printers. A USB printer installed on the computer prints
  receipts, not kitchen tickets.
- *(builder's call)* A station can work from paper only. Its food then counts as served once sent, and changes made within the hour
  are still printed. Paid orders nobody marked as handed over are cleared after 12 hours.
