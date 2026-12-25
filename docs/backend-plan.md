# Backend plan: from Supabase to our own server

Goal: the shop, admin panel, login, images and payments run on Katta's own Node server and PostgreSQL database. We build and test everything on this computer first. The live site keeps running on Supabase until the switch.

**Status, 26 December 2026:** steps 1 to 5 are built and tested on this computer. Still to do: Razorpay test keys, Google sign-in, a mailbox, steps 6 to 8.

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
- **Images:** 323 files, about 280 MB, are in Supabase storage. Another 3,634, about 250 MB, load from havells.com. Sizes are estimates from samples.
- **Switch day:** pause orders briefly, take a final backup, load it, compare, then point the website and the Razorpay webhook at the new server. Supabase stays untouched as the way back.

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
| Permission from Havells, or your distributor, to host their photos | 6 |
| A full Supabase backup, made by the owner so the password stays private | 7 |
| The server | 8 |
