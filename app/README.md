# Coaching app

The client app and Calum's coach view, at `/app/`. Plain JavaScript modules, no build step.

- `js/core.js` holds the rules for who can read and write what. The server and the demo both run it.
- `../functions/api/[[path]].js` is the server (Cloudflare Pages Functions): logins, invites, sessions, storage in a D1 database.
- With no database connected, the app opens as a demo with made-up people, saved only in that browser.

## Switching it on

1. Create a D1 database and run `db/schema.sql` on it.
2. In the Pages project, bind it as `DB` for Production.
3. Add a secret called `SETUP_CODE` (any long random text).
4. Redeploy, open `/app/#/setup`, and create the coach login with that code. It only works once. Then delete the secret.

Clients never sign themselves up. The coach adds them and sends the invite link.

## Test locally

`npx wrangler pages dev . --d1 DB` for the real thing, or any static file server for the demo.
