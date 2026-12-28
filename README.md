# Pizza RES-POS

Supermarket point of sale for Windows, Linux and macOS, by [Pizza Technologies](https://pizzatechnologies.dpdns.org).

Selling works without internet. All data stays in the shop. Everything a shop changes (look, words, taxes, payment types, receipts, roles, points) is changed in **Settings**, not in code.

## Install

Installers are built by the "Test and build installers" workflow in the **Actions** tab. Open the latest run and download the file for your system.

| System | File | First time you open it |
| --- | --- | --- |
| Windows 10 or later | `Pizza-RES-POS-…-windows-setup.exe` | Windows shows "Windows protected your PC". Choose **More info**, then **Run anyway**. |
| macOS 13 or later | `…-mac-universal.dmg` (Intel and Apple chips) | macOS blocks it once. Open **System Settings, Privacy & Security**, then **Open Anyway**. |
| Linux | `.deb` (Debian, Ubuntu, Mint) or `.AppImage` (others) | Mark the AppImage as executable. |

The warnings appear because the installers are not signed with a paid certificate. To remove them for customers, buy a Windows code-signing certificate and join the Apple Developer Program, then add both to `electron-builder.yml`.

On first start choose **Yes, this is the shop computer**, pick the country, and set the owner's PIN.

## More tills, phones and tablets

1. On the shop computer: **Settings, Tills and phones**, turn on **Let other devices in the shop connect**, then **Connect a till**.
2. On the new computer: install Pizza RES-POS, choose **No, join a shop that is already set up**, and type the address and code.

Each till keeps its own copy. If the shop computer or network is off, tills keep selling and send their sales when it returns. Selling on credit, spending points, refunds and reports need the shop computer. Phones and tablets open the same address in a browser and need the shop computer on.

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

Pizza RES-POS can keep the points itself, or use the supermarket's existing system: **Settings, Points, Another points system**. The other system needs a web API that can look up a card, add points and use points. Enter its address, key and paths, then **Test the connection**. `{{card}}`, `{{points}}`, `{{amount}}` and `{{receipt}}` are filled in. Points earned during an outage are queued and sent later, each with an `Idempotency-Key` so a repeat can be ignored.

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
npm test           # engine, eTIMS (simulated KRA server), tills, points, import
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

Translations are in `shared/languages.ts`. The till, payment, cash-up and receipt words are translated into Kiswahili, French, Spanish, Portuguese and Arabic; back-office screens are in English. Have a native speaker check them before selling in a new market.

The speed measurements and design are in [`docs/superpowers`](docs/superpowers/specs/2026-12-28-pizza-pos-design.md).
