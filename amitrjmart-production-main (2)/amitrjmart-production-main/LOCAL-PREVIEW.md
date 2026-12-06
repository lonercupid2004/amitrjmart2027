# Check and preview Amit RJ Mart locally

Run these commands in the application directory containing `package.json`. Use Node.js 22 and npm.

Create a private `.env` in this directory. Set your own distinct values for `AMIT_ADMIN_PASSWORD` and `AMIT_SUPREME_PASSWORD` with at least 14 characters each, and a random `COOKIE_SECRET` with at least 32 characters. Use test credentials and a new local state file. Keep the file outside any ZIP or commit. Use `admin` and `supreme` as the management usernames. If a local Tally instance is running and you want the preview isolated, set `TALLY_URL=http://127.0.0.1:9` in the private local configuration.

## Development and checks

```powershell
npm ci
$env:NODE_ENV = 'development'
$env:AMIT_BIND_HOST = '127.0.0.1'
$env:AMIT_PORT = '3001'
npm run dev
```

Open [the local storefront](http://localhost:3001). Stop the server with Ctrl+C to run the combined production preview below. The Express development server provides both Vite and the local API.

```powershell
npm run lint
npm test
npm run build:frontend
npm run build
npm run test:integration
```

## Publish a build on your computer

```powershell
$env:NODE_ENV = 'production'
$env:AMIT_BIND_HOST = '127.0.0.1'
$env:AMIT_PORT = '3001'
npm start
```

Open [the local production build](http://localhost:3001). Express serves the built `dist` frontend and the API on the same origin. If port 3000 shows `Cannot GET /` while `/api/health` works, it is serving an API-only process. Use the storefront port shown in the startup log. If port 3001 is taken, choose another unused port and open the matching localhost address. The separate `dist-frontend` output is the Netlify frontend artifact and requires a compatible API for checkout or sign-in.

## Manual acceptance

1. Sign up with a test name, Indian mobile number, and a private four-digit PIN. Sign out and sign in again. A legacy customer with an existing password can enter that password once to activate a PIN.
2. Sign in to the same Admin or Supreme account in two separate browser profiles. The second successful sign-in should leave the first profile unable to use management routes. The first profile returns to the storefront on focus or within the next session check.
3. From Supreme, publish two **website** notices. The homepage should show one red notice containing the second message. A customer-only notice is visible to signed-in customers.

The local preview uses the linked Express API and local state. Treat the separate Supabase API and Windows Tally bridge as separate release dependencies.
