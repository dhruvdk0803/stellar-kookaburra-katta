# Backend plan: from Supabase to our own server

Goal: the shop, admin panel, login, images and payments run on Katta's own Node server and PostgreSQL database. We build and test everything on this computer first. The live site keeps running on Supabase until the switch.

**Status, 26 December 2026:** steps 1 to 5 are built and tested on this computer. Step 6 is done, Havells photos included. Still to do: Razorpay test keys, Google sign-in, a mailbox, steps 7 and 8.

**Do not merge the `redesign-ui` branch into `main` before the switch.** `main` feeds the live site, which has no Node server yet, so the new website would find no products there.

**To run it:** double-click `start-katta.cmd`. Local sign-ins are in `server/.env`.

## What we are building

```
Browser  ->  Node server (one program)  ->  PostgreSQL
              |- the website files
              |- /api/...    products, cart, orders, login, admin
              |- /media/...  product images, resized as needed
              |- Razorpay, WhatsApp and email
```

| Part | Choice | Why |
|---|---|---|
| Server | Node 24, TypeScript, Fastify | Same language as the website, small and fast |
| Database | PostgreSQL 17 | What Supabase uses underneath, so data and rules move over directly |
| Database access | Plain SQL files and the `pg` package | The stock and payment rules are already written and working in SQL |
| Login | Our own, with a secure cookie | Page scripts can't read it, unlike today's token in browser storage |
| Images | A folder on the server, resized with `sharp` | No storage bill, and no pictures loaded from other companies' sites |

It lives in this repo under `server/`. One program serves the website and the API from the same address.

## Rules that must not change

These exist today and are carried over exactly. Each one gets an automatic test.

**Prices and discount**
- The server works out every total from database prices. A price sent by the browser is ignored.
- If the total changed since the customer saw it, the order stops and the new total is shown.
- The random discount is per customer, rises with each piece, and never passes 5%. The secret behind it must be copied over, or every customer's discount changes.

**Stock**
- UPI on Delivery takes the stock when the order is placed. Cancelling puts it back once.
- Razorpay takes the stock when the payment is captured. If something sold out in between, the paid order stays and is marked "check stock".
- Two people buying the last item at the same moment can't both get it.
- A customer can have at most 3 unconfirmed UPI on Delivery orders.

**Payments**
- A Razorpay payment counts only when its signature, order, amount and captured status all match.
- The webhook still confirms a payment if the customer closes the page early.
- A paid order can't go back to pending, a cancelled order can't be reopened, and a Razorpay order can't be cancelled from the admin panel.

**Alerts and history**
- The owner gets one WhatsApp message per order, and a failed message never blocks an order.
- Old orders keep the product name and photo even after the product is deleted.

## Database

Kept: `products`, `categories`, `brands`, `orders`, `order_items`, `reviews`, `discount_settings`, `discount_secret`, and the category and brand count views.

New:
- `users`: email, password hash, name, phone, role. Replaces Supabase's hidden login table and `profiles`.
- `sessions`: who is signed in, so one device or all devices can be signed out.
- `google_accounts`: links a Google sign-in to a user.
- `email_tokens`: one-time links for confirming an email or resetting a password.
- `media`: every image, where it came from, and its size.

Dropped once we confirm they hold nothing useful: `cart_items` and `discount_tiers`, which the site no longer uses, and the `apollo_*_snapshot` tables, which are old safety copies.

The repo can't rebuild the live database: `categories.parent_id`, `products.images` and the whole `reviews` table were made by hand in Supabase. So the starting point has to be a full backup, not the SQL files.

Supabase protects data with rules inside the database. In our setup the browser never reaches the database, so those checks move into the API: signed in, owns this order, or is an admin.

## API

| Area | Addresses |
|---|---|
| Catalogue | `GET /api/catalog`, `/api/products/:id`, `/api/products/:id/related`, `/api/search`, `/api/categories`, `/api/brands` |
| Reviews | `GET` and `POST /api/products/:id/reviews` |
| Login | `POST /api/auth/register`, `/login`, `/logout`, `/forgot-password`, `/reset-password`, `/confirm-email`; `GET /api/auth/me`, `/google` |
| Customer | `GET /api/me/orders`, `/api/me/orders/:id`; `PATCH /api/me` |
| Checkout | `POST /api/cart/discount`, `/api/checkout/upi`, `/api/checkout/razorpay`, `/api/checkout/razorpay/verify` |
| Razorpay | `POST /api/webhooks/razorpay` |
| Admin | `/api/admin/...` for products, categories, brands, orders, customers, discounts, imports and uploads |
| Health | `GET /api/health` |

Safety on all of it: input checks, limits on login and checkout attempts, protection against requests from other sites, admin checks on the server, and a record of every admin change.

On the website, 11 files still talk to Supabase, down from 24 before the redesign. Most of it is in `src/api/`. Screens and designs stay as they are.

## Order of work

1. **Foundation.** Server, local database, tables, health check, tests. Sample products come from the public catalogue, which needs no password.
2. **Catalogue.** Products, search, categories, brands and reviews. The shop runs without Supabase.
3. **Login.** Register, sign in, reset password, Google.
4. **Orders and payments.** Discount, UPI on Delivery, Razorpay in test mode, webhook, WhatsApp alert.
5. **Admin.** Every screen, plus uploads and CSV import.
6. **Images.** Copy pictures to our own storage and resize them.
7. **Real data rehearsal.** Load a full backup locally and compare counts and totals with Supabase.
8. **Your server.** Set it up, with daily backups and HTTPS, then switch over.

Each step ends with something you can open and try.

## Moving the data

- **Customers keep their passwords.** Supabase stores them as standard bcrypt hashes, which our server can check. Everyone signs in once more after the switch.
- **Google customers** are matched by their Google account and keep their orders.
- **Images** are files in one folder; the database stores only their addresses. See "Images" below. Moving them to the server means copying that folder.
- **Switch day:** pause orders briefly, take a final backup, load it, compare, then point the website and the Razorpay webhook at the new server. Supabase stays untouched as the way back.

## Images

```
server/.data/media/
  products/<main category>/<subcategory>/<product>/01-1a2b3c4d.webp
  products/<main category>/<subcategory>/_shared/     photos used by several products
  categories/<category>-1a2b3c4d.webp
  brands/<brand>-1a2b3c4d.webp
  index.json                                          which original each file came from
server/.data/originals/                               untouched originals, for safety
```

- Each photo has a small copy next to it (`.thumb.webp`) for cards and lists.
- Photos uploaded in Admin go into the product's own folder when it is saved.
- Moving a product to another category later does not move its photos, so old links keep working.
- `npm --prefix server run images` copies anything still on Supabase or in the website folder. Run it again after loading the real backup: photos already copied are not downloaded twice, only the links are updated.
- Havells photos: the owner confirmed the distributor's permission on 26 December 2026 (keep that permission in writing). To fetch new ones: `npm --prefix server run images -- --also=havells.com`
- `server/.data` is not in Git. It has to be backed up together with the database.

## The server

Katta runs on the owner's Hetzner server in `/opt/katta`, as its own Docker project beside Scenox Vault. The files come from `deploy/`.

| Part | What it is |
|---|---|
| `katta-app` | Website and API. Runs without admin rights, read-only except for the photos |
| `katta-db` | PostgreSQL 17, reachable only by `katta-app` |
| `/opt/katta/.env` | Passwords and keys, readable by root only. After a change: `docker compose up -d` |
| `/opt/katta/data/media` | Photos |
| `/opt/katta/backups` | Every night at 2:30 India time: database (14 days) and photos. Same disk, so also keep a copy elsewhere |

**Scenox Vault's gateway.** Its Caddy container answers all web traffic. `gateway.sh` lets it reach Katta without changing any Scenox Vault file: it adds Katta's sites from `katta.caddy` to the running settings. A timer checks every 30 seconds and adds them again if the gateway was restarted. Each domain name gets its real certificate by itself once it points to the server.

- **Update Katta: push to `main` on GitHub.** `update.sh` looks every minute, runs the type check and the website's tests, builds, makes a backup, switches over and checks the live site. If any of it fails, the version before stays or comes back. It takes a few minutes; GitHub shows a green tick or a red cross next to the commit.
- What happened: `journalctl -u katta-update -n 40`. Try the same commit again: `rm /opt/katta/.last-commit`.
- Go back by hand: set an older `KATTA_VERSION` in `.env` (list: `docker image ls katta-app`), then `docker compose up -d`. It stays until the next push. The last few versions are kept.
- Going back does not undo a database change, so a new migration must also work with the version before it.
- Pause updates: `systemctl stop katta-update.timer`. Files in `deploy/` are installed by hand; pushing does not change them on the server.
- Open tabs move to a new version by themselves when the visitor opens another page (`src/components/UpdateManager.tsx`). Tabs opened before 26 December 2026, 17:16, need one refresh.
- Make someone an admin: they register on the website, then `/opt/katta/make-admin.sh their@email`.
- Restore a backup: the command is at the top of `backup.sh`.
- Remove Katta completely: stop the two timers, reload the gateway with its own `/etc/caddy/Caddyfile`, disconnect it from `katta_edge`, then `docker compose down`.

Until a mailbox is set in `.env`, customers can register without confirming their email and can't reset a password themselves. Until Razorpay keys are set, only UPI on Delivery is offered.

## Speed

- **Finished pages.** `server/src/pages.ts` draws the home, shop, product, ideas and text pages with the website's own code (`src/entry-server.tsx`) and puts the data and styles inside. The browser takes over from there (`src/lib/serverPage.ts`). Cart, checkout, account and admin are drawn in the browser. If drawing fails, the visitor gets the page that draws itself, and the server log says why.
- A drawn page is kept for up to a minute, and thrown away at once when something is changed in Admin.
- Pages also carry a title, summary and photo for Google and for links shared on WhatsApp.
- **Shop.** It opens with its first 24 products. The whole list follows in a small form (`src/lib/catalogList.ts`) when the page is quiet.
- **Fonts.** `python scripts/make-fonts.py` cuts Anek Latin to the characters and weights used. Run it again after using a new character or weight.
- `npm run build` builds the website, the server's copy of it (`dist-server`) and compressed files.
- What only the browser knows (cart, wishlist, place on the page) must be added after `afterHandover`, or the page is drawn twice.

## Needed on this computer

| Download | From | Size |
|---|---|---|
| `postgresql-17.12-1-windows-x64-binaries.zip` | get.enterprisedb.com, the Windows build linked from postgresql.org | 368 MB |
| Node packages: `fastify` and its cookie, rate-limit, static and upload add-ons, `pg`, `zod`, `sharp`, `bcryptjs`, `nodemailer` | npmjs.com | small |

PostgreSQL would be unpacked on drive D in `D:\katta-postgres`, outside the repo. There's no installer, no Windows service and nothing on drive C, which is nearly full. It runs only while we work, and deleting the folder removes it.

## Needed from the owner, later

| What | For step |
|---|---|
| Razorpay **test** keys, typed by the owner into a private file | 4 |
| A mailbox for sending reset and confirmation emails | 3 (emails are only written to a local file until then) |
| Google sign-in client details | 3 (Google button hidden until then) |
| A full Supabase backup, made by the owner so the password stays private | 7 |
| The server | 8 |
