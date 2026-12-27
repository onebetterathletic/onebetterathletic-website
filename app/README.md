# Coaching app

The client app and Calum's coach view, at `/app/`. Plain JavaScript modules, no build step.

- `js/core.js` holds the rules for who can read and write what. The server and the demo both run it.
- `../functions/api/[[path]].js` is the server (Cloudflare Pages Functions): logins, invites, sessions, storage in a D1 database.
- With no database connected, the app opens as a demo with made-up people, saved only in that browser.

## Switching it on

1. Create a D1 database. It starts empty: the server makes its own tables the first time it's used.
2. In the Pages project, bind it as `DB` for Production only. Previews then stay a demo.
3. Add a secret called `SETUP_CODE` (any long random text).
4. Redeploy, open `/app/#/setup/<code>`, and create the coach login. It only works once. Then delete the secret.

Clients never sign themselves up. The coach adds them and sends the invite link.

## Plans and payments

- `PLANS` in `js/core.js` says what each plan opens up by default. The coach can change it in the app under Settings. The server only sends a client what their plan covers.
- A missed payment locks a client out until it's paid, unless the coach has set their access to stay open.
- Stripe: point a webhook at `/api/stripe` for `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated` and `customer.subscription.deleted`, and save its signing secret as `STRIPE_WEBHOOK_SECRET`. Customers are matched to clients by email. Without it, the coach sets payment status by hand.

## Programs and diets

- Saved programs sit under a section, a name, a level and a block number, and each block is usually 4 weeks. `js/library.js` lists them, `js/plan.js` lays a session out, `js/blocks.js` moves blocks in and out of a client's program and carries edits through every week of a block.
- The saved programs and diet plans live in the database only. This repository is public, so don't add them here.
- For every change to the app, raise the release number in `index.html` (2 places) and `sw.js`, and add new files to the list in `sw.js`.

## Form videos

- Clients on a plan with `form` film a lift, the phone makes it smaller (`js/shrink.js`, with Mediabunny in `js/clip-tools.js`), and the server keeps it in an R2 bucket bound as `VIDEOS`, Production only. The bucket is private: videos only play through `/api/clip/<id>`, signed in.
- It must stay inside Cloudflare's free 10 GB. The limits are `CLIP` in `js/core.js`: 60 seconds and 30 MB a clip, 10 clips a client, 30 days, 5 GB in all. The `clips` table has a row for every video that is stored or on its way, and one SQL statement checks the limits and saves the place, so uploads at the same moment can't go over.
- Videos go when they're 30 days old. The bucket also has its own rule that deletes anything older than 31 days, in case nobody opens the app.
- To rebuild `clip-tools.js`: bundle the names `shrink.js` uses from the `mediabunny` package with esbuild (`--bundle --format=esm --minify`), and keep the licence line at the top.

## Test locally

`npx wrangler pages dev . --d1 DB --r2 VIDEOS` for the real thing, or any static file server for the demo.
