# Amit RJ Mart development instructions

## Architecture and delivery

- This directory contains the React, TypeScript and Vite storefront, the Admin/Supreme views, and an Express server. Netlify builds with `npm run build:frontend`, serves `dist-frontend`, and proxies `/api/*` to the configured API origin.
- The linked Express code uses a server-side local JSON state file. The separately supplied Supabase production candidate is a different server revision. Pair the frontend with the intended API revision and verify the contracts in staging before any release.
- Keep real environment files, session keys, state, production exports, and customer information out of commits, fixtures, client bundles and logs. Use a temporary isolated database and synthetic identities for automated checks.
- Production deployment, merge, database access, SQL migration, and changes to authentication or payment architecture require the user's explicit approval.

## Pricing and inventory

- Maintain independent retail and Goni or wholesale rates from their authoritative inputs. A bag's equivalent per-kilogram rate may differ from the retail 1 kg rate.
- Preserve category and product pack sizes, decimal stock, existing rounding and tax rules, configured payment rates, MRP visibility and Smart Saving behavior. Keep established Tally pricing batches and calculation order. Surface invalid or missing authoritative prices before accepting checkout.
- Keep stock in its Tally base unit and convert explicitly weighted selections before deducting inventory. Preserve the existing fulfillment states and idempotent order submission. Opening a UPI app does not establish a verified payment.

## Tally and management settings

- Keep existing website product IDs stable since placement, settings and order records reference them. Names can serve as a legacy mapping only when their match is unambiguous.
- For the linked server, Tally supplies catalog metadata, rates and inventory unless an existing Admin stock override applies. Keep website-owned media, customer-facing names, placement and Goni settings through sync. Confirm ownership for ambiguous fields before changing precedence.
- Admin owns product placement and operational catalog changes. Admin and Supreme can manage category Goni settings. Featured settings and system-wide controls require Supreme. Enforce permissions at API routes, validate settings, and acknowledge a save after persistence succeeds.
- Report a sales voucher as synced only when Tally acknowledges it with a confirmed reference. Preserve current customer, Admin and Supreme features and layouts.

## Verification

- Run `npm run lint`, `npm test`, `npm run build:frontend`, and `npm run build`. Run `npm run test:integration` after the combined build. The integration test starts a loopback server with synthetic data in a fresh temporary folder.
- Review checkout amounts, payment states, decimal and zero stock, Goni eligibility, placement across refresh, settings across restart, and role boundaries. Record what still needs browser, Tally or staging verification.
- Keep changes reversible and focused. Update the stabilisation log when a fix is verified or blocked. Roll back code independently from stored state.
