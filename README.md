# Katta Interiors

The website of Katta Interiors, live at https://www.kattainterior.in. The website is in `src/`, our own server (API and database) in `server/`. How it all fits together: `docs/backend-plan.md`.

## Putting a change live

Push to `main`. The server picks it up by itself within a few minutes, tests it and puts it live. A green tick next to the commit on GitHub means it is live; a red cross means it wasn't, and the site still runs the version before it.

- Try bigger changes on another branch first. Only `main` goes live.
- Products, prices, photos and orders are not in here. They are changed in the admin panel.
- **This repository is public.** Never commit passwords, keys or customer details.

## Local development

```bash
npm install && npm --prefix server install
npm run server      # the API; copy server/.env.example to server/.env first
npm run dev         # the website
node --test tests/*.test.mjs && npm --prefix server test
```

# The old Supabase setup

Everything below describes the backend used before December 2026. The live site doesn't use it any more.

## Razorpay payment setup

The checkout uses Razorpay Standard Checkout and Supabase Edge Functions. The
server recalculates prices from the database, so browser cart prices are never
trusted.

1. Copy `.razorpay.env.example` to `.razorpay.env` and fill in the Supabase
   access token, Razorpay API keys, and a new webhook secret. Do not commit it.
2. Run `bash scripts/setup-razorpay.sh` in a reviewed environment. It applies
   all pending Supabase migrations, sets Supabase secrets, deploys the Razorpay functions, and
   removes the legacy PhonePe functions and secrets.
3. In Razorpay Dashboard, enable automatic payment capture. Add the webhook URL
   printed by the script, use the same webhook secret, and subscribe to
   `payment.captured` and `order.paid`.
4. Make a test-mode payment before swapping to live Razorpay keys.

The webhook is a recovery path if a customer closes the page before the browser
can complete the normal signature-verification call.

## Backend release checks

Apply database migrations before deploying the three Razorpay Edge Functions,
then deploy the storefront. The 2026-09-26 migrations restrict profile and
order writes, align product primary images, and make payment confirmation and
stock updates one database operation. Both payment functions require the new
`confirm_razorpay_payment` database function.

In a staging project, check these flows with test-mode Razorpay keys before a
live release:

- Review existing `profiles` rows with `role = 'admin'` and confirm each owner;
  the new rule prevents future self-promotion but cannot identify past edits.
- Edit a product's gallery and option images in Admin, save, then open it from
  search and from its direct product URL.
- Try to change a customer profile's `role` and to insert an order with a
  browser session; both writes must be denied.
- Pay for an in-stock product and confirm the order appears once, its payment
  ID is stored, and stock decreases once even if verification and webhook both run.
- Reduce stock between checkout and payment capture; the paid order must show
  `inventory_issue` to staff and the customer, without taking stock negative.
- Test an abandoned checkout and an invalid webhook signature. Neither may
  mark an order as paid.
