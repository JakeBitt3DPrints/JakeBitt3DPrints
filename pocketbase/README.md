# PocketBase hooks: receipts, giveaway claims, gift cards, email

These two files run inside PocketBase (v0.23 or newer) on the TrueNAS:

| File | What it is |
|---|---|
| `pb_hooks/jb_receipts.pb.js` | All the routes (PocketBase loads this one) |
| `pb_hooks/jb_lib.js` | Shared code the routes use |

## Install or update (one command)

TrueNAS → **System → Shell**, paste:

```
curl -fsSL https://raw.githubusercontent.com/JakeBitt3DPrints/jakebitt3dprints/main/pocketbase/install-hooks.sh | sudo bash
```

It finds the PocketBase app, writes the files into its `pb_hooks` folder (backing up old copies), asks for the Resend key once, restarts PocketBase and lists the folder. If PocketBase can't see a `pb_hooks` folder, it prints exactly which storage to add in the app's settings. Run the same command again any time to update.

No internet on the NAS? `install-hooks-standalone.sh` has the files built in. In the shell type `sudo bash <<'JBINSTALL'`, press Enter, paste the whole file, then type `JBINSTALL` and press Enter.

**By hand:** copy both files into the `pb_hooks` folder next to `pb_data`, and restart PocketBase.

Check it's running: https://pb.jakebitt3dprints.com/api/jb/ping

## Settings (optional)

Easiest: open jakebitt3dprints.com/admin → Settings → Email receipts. The Resend key you saved there is sent to the server automatically when you sign in (stored in the superuser-only `jb_settings` collection; it's never sent back out). "Send test email" checks it works.

Or put these in `pb_hooks/jb_secrets.json` (the installer writes it) or as PocketBase environment variables:

- `RESEND_API_KEY` – turns on email receipts. Without it `/api/receipt/email` answers 404 and the app uses its own key.
- `RECEIPT_FROM` – default `JakeBitt3DPrints <receipts@receipts.jakebitt3dprints.com>`
- `RECEIPT_REPLY_TO` – reply-to address
- `SITE_URL` – default `https://jakebitt3dprints.com`

## On startup it adds anything missing (never changes or deletes)

- Collections, if missing (all superuser-only): `jb_settings`, `customers`, `giveaways`, `giveaway_codes`, `giveaway_entries`, `giveaway_winners`, `vouchers`
- `sales`: `receipt_token` (+ unique index when not empty), `receipt_on_table_until`, `giveaway_code` → giveaway_codes, `customer` → customers, `receipt_claimed_at`, `receipt_emailed_at` (set whenever the server emails the receipt)
- `products`: `giveaway_entries`
- It logs a warning if a private collection has a public list/view rule.

## Field names the hooks read (for the app chat)

**giveaways:** `title`, `slug`, `status` (`draft`/`open`/`closed`/`drawn`), `description`, `prize` (or `prizes` JSON `[{"name","rank","quantity"}]`; the same prize listed several times in a row is merged into one with a quantity), `starts_at`, `ends_at`, `draw_at`, `rules` (markdown, may use `{title} {prize} {ends} {draw}`), `entry_rules` JSON (`texts`). A giveaway counts as drawn once it has any `giveaway_winners` row. Also accepted: `name`, `start_at`/`end_at`, `draw_date`, `rules_md`, `active`.

**giveaway_entries** written by the server: `giveaway, name, email, phone, source` (`receipt`/`stall_slip`/`admin`), `code, event, note, numbers` (JSON array), `entries, disqualified, customer`. Numbers continue from the highest number already used in that giveaway (reads `numbers`, `first_number`/`last_number` and `number`).

## Entering

The only way to get entries on the website is claiming the giveaway code on a receipt (once per receipt). There's no free-entry or code form. The app can still add entries with `/api/giveaway/admin/enter`. An IP that asks for 20 receipt codes that don't exist in an hour is blocked for the hour.

## Routes

| Route | Who | Notes |
|---|---|---|
| `GET /api/receipt/{token}` | public | no fee/source/notes/local_id/customer details |
| `GET /api/receipt/now?tag=stall` | public | NFC pad; shortens `receipt_on_table_until` to now + 20 s |
| `POST /api/receipt/email` `{token,email}` | public + superuser | 3/token/h, 20/IP/h (superuser not limited) |
| `POST /api/receipt/{token}/claim` `{name,email,phone,agree,send_receipt}` | public | also emails the receipt when `send_receipt` is true and it wasn't emailed before; the only public way to get entries; returns `all` (every entry the same person has, matched by customer, email or phone) |
| `POST /api/receipt/{token}/saved` | public | sets `receipt_claimed_at` |
| `GET /api/receipt/{token}/pass` | public | 501 until Apple Wallet is set up |
| `POST /api/giveaway/admin/enter` | superuser | errors: `code_used`, `code_not_found`, `already_drawn` |
| `GET /api/giveaway/current`, `GET /api/giveaway/{slug}` | public | winners as "First L." |
| `GET /api/giveaway/{slug}/rules` | public | `{"markdown": …}` |
| `GET /api/voucher/{code}` | public | only kind, title, amount, percent, balance, min_spend, expires_at, status |
| `GET /api/jb/ping`, `GET /api/jb/status` | public / superuser | health check |
| `GET/POST /api/jb/settings` `{resend_api_key, receipt_from, receipt_reply_to}` | superuser | key is never returned (only `re_…abcd`) |
| `POST /api/jb/test-email` `{to}` | superuser | sends a test email |
