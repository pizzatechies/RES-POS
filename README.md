# Pizza RES-POS

Point of sale for restaurants, cafés, bars, shops and supermarkets, on Windows, Linux and macOS. By [Pizza Technologies](https://pizzatechnologies.dpdns.org).

Selling works without internet. All data stays with the business. Everything an owner changes (look, words, taxes, payment types, receipts, roles, floor plan, kitchen, points) is changed in **Settings**, not in code.

## Install

Installers are built by the "Test and build installers" workflow in the **Actions** tab. Open the latest run and download the file for your system.

| System | File | First time you open it |
| --- | --- | --- |
| Windows 10 or later | `Pizza-RES-POS-…-windows-setup.exe` | Windows shows "Windows protected your PC". Choose **More info**, then **Run anyway**. |
| macOS 13 or later | `…-mac-universal.dmg` (Intel and Apple chips) | macOS blocks it once. Open **System Settings, Privacy & Security**, then **Open Anyway**. |
| Linux | `.deb` (Debian, Ubuntu, Mint) or `.AppImage` (others) | Mark the AppImage as executable. |

The warnings appear because the installers are not signed with a paid certificate. To remove them for customers, buy a Windows code-signing certificate and join the Apple Developer Program, then add both to `electron-builder.yml`.

On first start choose **Yes, this is the shop computer**, say whether it is a restaurant, a shop or both, pick the country, and set the owner's PIN. The kind of business can be changed later in **Settings, Shop**.

## Restaurant

**Set it up**

1. **Settings, Tables and tips:** draw the floor plan. Add areas and tables, drag each table to its place, and set its seats and shape. Service charge and tips are on the same page.
2. **Settings, Kitchen:** add a station for each place food is made, such as Kitchen, Grill and Bar. Every station has its own screen. Add a network printer if you want paper tickets, and switch on **This station works from paper only** if nobody there uses a screen.
3. **Products:** for each dish, choose where it is made, which choices it offers (sizes, extras, how it is cooked) and its recipe. Selling the dish then takes its ingredients out of stock.
4. **Settings, Staff and roles:** a Waiter and a Cook role are ready. A waiter takes orders but does not take payment unless you allow it.

**Use it**

- **Tables:** tap a table, add dishes, then **Send to the kitchen**. Colours show which tables are free, waiting for food, ready to be served, eating and waiting to pay. Takeaway and delivery orders sit beside the plan.
- **Kitchen:** open this page on a screen or tablet in the kitchen and choose its station. Tap **Ready** and the waiter is told.
- **Paying:** split the bill by what each guest had or evenly, add a tip, and use any mix of payment types. The parts always add up to the whole bill.
- **Till:** counter sales work too, for eating there or taking away. The receipt carries a number to call.
- Cancelling food the kitchen has started needs a manager and a reason, and shows in **Reports**.

Orders, tables and the kitchen live on the shop computer. If it is off, other tills can still sell at the counter, but tables and kitchen screens wait until it is back, and the till says so. If a kitchen printer is off, tickets wait and print in order when it returns.

Not included yet: M-Pesa payment requests sent to the guest's phone, online table booking, and links to delivery apps.

## More tills, phones and tablets

1. On the shop computer: **Settings, Tills and phones**, turn on **Let other devices in the shop connect**, then **Connect a till**.
2. On the new computer: install Pizza RES-POS, choose **No, join a shop that is already set up**, and type the address and code.

Each till keeps its own copy. If the shop computer or network is off, tills keep selling and send their sales when it returns. Selling on credit, spending points, refunds and reports need the shop computer. Phones and tablets, such as a waiter's phone or a kitchen tablet, open the same address in a browser and need the shop computer on.

Use a private Wi-Fi with a password. Traffic between tills is not encrypted, and a connected till is trusted.

## Products

**Products, Import a spreadsheet** reads `.xlsx` or `.csv`. A name and a price column are enough; barcode, cost, tax, category, unit, stock and SKU are recognised when present. Rows with problems are listed and the rest are saved. For very large lists use CSV (an Excel sheet holds about 1 million rows).

Barcodes printed by weighing scales work too. Labels starting with 20 (5-digit item number, then grams) are set up already; add your scale's own layout in **Settings, Till screen**.

## Barcode scanners

Plug the scanner in and scan. USB, wireless and Bluetooth scanners that act as a keyboard need no set-up. **Settings, Scanner** has a test: it shows the code, the product it belongs to, and what to change if the scanner is set up differently.

- A scan is recognised wherever the cursor is, so it never lands in a price, a count or the cash box. If a scan cannot be used, the till beeps and says why.
- It works in the till, deliveries, stock counts, refunds (scan the receipt, then the items), product barcodes and points cards.
- Scanners may end each code with Enter or Tab. With nothing at the end, product barcodes still work.
- Reads EAN-8, EAN-13, UPC-A, UPC-E, scale labels, shop codes, and GS1 codes in 2D barcodes (product number and weight). 2D codes need a 2D scanner.
- **Counter scanners on a serial cable or COM port:** choose the port and speed in **Settings, Scanner**, on the computer it is plugged into. On Linux, add the user to the `dialout` group first.

Scanners that only offer the USB "HID POS" or "OPOS" mode have to be switched to USB keyboard or COM port mode with a code in their manual. Phone cameras cannot scan.

## Receipt printers and cash drawers

**Settings, Printer** offers any printer installed on the computer, or a network receipt printer by its address (port 9100). The network or cable option prints fastest and is the one that opens the cash drawer. Those print Western letters only, so for Arabic and similar scripts choose the printer installed on the computer.

## Points

Pizza RES-POS can keep the points itself, or use the supermarket's existing system: **Settings, Points, Another points system**. The other system needs a web API that can look up a card, add points and use points. Enter its address, key and paths, then **Test the connection**. `{{card}}`, `{{points}}`, `{{amount}}` and `{{receipt}}` are filled in. Most supermarket chains do not publish such an API, so the chain has to agree and give you its address and a key. Points earned during an outage are queued and sent later, each with an `Idempotency-Key` so a repeat can be ignored.

## Ojo Sentinels

Pizza RES-POS can report to Ojo Sentinels, which checks the tills against cameras, stock and payments. It is off until you connect it, and the app works the same with or without it: selling never waits for Ojo Sentinels.

1. In Ojo Sentinels, sign in as the owner and open **Setup, Payment & till feeds**. Add a **Till system**, choose the store, and copy the address. Each shop needs its own.
2. On the shop computer, open **Settings, Ojo Sentinels**, paste the address and press **Connect**. The address is checked first, and nothing is recorded there by the check. Other tills need no setup: the shop computer reports for all of them.
3. Use the same staff names in both, so that Ojo Sentinels knows who was at the till. The tills appear there as `T1`, `T2` and so on.

**What is sent:** every sale and refund (receipt number, till, cashier, time, amount and how it was paid, with the M-Pesa code) and cash taken out of the drawer. A sale paid in two ways is sent as two parts, and a tip counts as money taken, so cash, M-Pesa and card each add up. Customer details are never sent. Sales made before connecting are not sent, unless one of them is refunded.

**Products:** off at first. Turn on **Also send the products on each sale** once your products are in Ojo Sentinels with the same codes or barcodes, because it holds any sale with a product it does not know until you review it. Restaurants usually leave this off, since dishes have no stock of their own. Ojo Sentinels counts whole units, so 0.35 kg does not lower its stock.

**When it cannot be reached,** sales wait on the shop computer and go out in order later. Ojo Sentinels counts a sale twice if it is sent twice, so a sale that was cut off halfway is listed under **Needs a look** and is only sent again if you say so.

**Locking a till in Ojo Sentinels does not stop the till here.** The sale goes through, Ojo Sentinels raises its alert, and the sale is listed under **Needs a look**. To stop someone from selling, switch them off in **Settings, Staff and roles**.

**KRA:** let only one system send invoices. When eTIMS is on here, keep KRA off **Live** in Ojo Sentinels, or every sale is reported to KRA twice.

## KRA eTIMS receipts (Kenya)

**Before live use, Pizza Technologies must be certified by KRA as a third-party integrator**, or the shop must be approved to integrate its own system. Start at the eTIMS portal; the contact is timsupport@kra.go.ke.

1. Request OSCU or VSCU in the shop's eTIMS account and get the device serial number.
   - **OSCU** signs online.
   - **VSCU** is KRA's program running on the shop computer. It signs for up to 24 hours without internet.
2. **Settings, KRA eTIMS**: enter the PIN, branch, serial number and **KRA test server**, then **Activate**.
3. Load the KRA item list, choose the usual item class, add the KRA logo file, and switch eTIMS on.
4. Run KRA's test cases. Test receipts say they are not valid for tax.
5. After approval, activate again with **Live**.

What it does: sends each sale and refund, prints the signature, control unit number and QR code KRA returns, reports stock changes, and marks reprints as COPY. It refuses to sell more than the recorded stock, and allows one credit note for each receipt, because KRA does.

If KRA does not answer, sales pause until it does. A shop can choose order slips instead, and print the tax receipt once it is signed.

Confirm these two with KRA during testing: whether the taxable amount is sent including or before tax (there is a switch), and the web address inside the QR code.

After reinstalling, enter **Last invoice number KRA has** when activating, so numbering carries on.

## Backups

A copy is saved every day. In **Settings, Backups**, choose a USB disk or a folder that syncs to Google Drive, OneDrive or Dropbox. Backup files contain customer details, so keep them private. After going back to a backup, connected tills send their sales again.

## For developers

Needs Node 22.18 or later.

```bash
npm ci
npm run build
npm start          # http://127.0.0.1:4690, data in ./data
npm test           # engine, restaurant, eTIMS (simulated KRA server), tills, points, import
npm run test:browser
npm run bench 1000000
npm run package    # installers for the system you are on, in ./release
```

| Folder | What is in it |
| --- | --- |
| `server/` | The shop's engine: SQLite, selling, eTIMS, points, tills, printing |
| `shared/` | Prices, receipt layout, settings and translations used by both sides |
| `web/` | The screens |
| `desktop/` | The installed app |

Translations are in `shared/languages.ts`. The till, tables, orders, kitchen, payment, cash-up and receipt words are translated into Kiswahili, French, Spanish, Portuguese and Arabic; back-office screens are in English. Have a native speaker check them before selling in a new market.

The selling engine is shared with Pizza POS, the supermarket-only app. A fix made in one has to be copied to the other.

## Speed

Measured with 10,000,000 products on a 4-core Linux machine with 15 GB of memory. Run `npm run bench 10000000` to measure your own.

| | Typical | Slowest 1% |
| --- | --- | --- |
| Scan a barcode | 0.02 ms | 0.06 ms |
| Search by two words | 37 ms | 51 ms |
| Search by three words | 42 ms | 91 ms |
| Finish a 20-item sale | 2.3 ms | 17 ms |
| Send 4 dishes to the kitchen | 0.9 ms | 3.3 ms |
| Pay for a kitchen order | 1.8 ms | 4.8 ms |

Importing all ten million from a CSV file took about 7 minutes, during which other tills waited at most 1 second. The database was 1.9 GB and the app used 261 MB of memory. These are the engine's own times, without drawing the screen or printing.

The design is in [`docs/superpowers`](docs/superpowers/specs/2026-12-28-restaurant-pos-design.md).
