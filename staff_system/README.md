# Staff System

This mobile-first React app reuses the SYSTEM MDM Dashboard and the Paid/Redeem/Renew, Stock Pawn, Lost/Unlost, Customer Comment, Customer Late, and Installment reports. Authentication uses the existing Account username/password flow and optional Telegram two-factor verification.

## Local development

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Keep the existing `FRONTEND_ORIGIN` value unchanged. Local origins on ports `5176` (Vite dev) and `4173` (Vite preview) are allowed automatically outside production.
4. Start the backend and run `npm run dev` from this folder.

The app defaults to `http://localhost:5000/api/partner-staff` for local development. If the backend runs with `NODE_ENV=production`, set `STAFF_SYSTEM_ORIGIN` explicitly even for local testing; otherwise local development origins are allowed automatically. For a custom local host or port, set the exact staff app origin and restart the backend.

## Deployment

Deploy this folder as its own Vercel project with the project root set to `staff_system`, build command `npm run build`, and output directory `dist`. The included Vercel rewrite supports direct navigation to report URLs.

The production build includes a PWA manifest and service worker so staff can install the portal from a supported browser. On iPhone, use Safari's Share menu and choose “Add to Home Screen”.

Set these values in Vercel Project Settings → Environment Variables (for Production, and Preview if you deploy preview builds):

- `VITE_API_URL`: the absolute Partner_staff API base URL, for example `https://api.example.com/api/partner-staff`. Use an API hostname distinct from the app hostname so authenticated requests include the Origin header required by the backend.
- `STAFF_SYSTEM_ORIGIN` in the backend: the exact HTTPS origin hosting this app, without a trailing slash. Keep `FRONTEND_ORIGIN` configured for the main system.

Vercel does not load `.env.example` automatically. Production builds now fail with a clear message if `VITE_API_URL` is missing, rather than deploying an app that tries to call localhost.

The backend allows credentialed CORS only from the configured frontend origins. Prefer serving the staff app and API on the same site (for example, sibling subdomains), while keeping their hostnames distinct. If they must be on different sites, configure `SESSION_COOKIE_SAME_SITE=None` over HTTPS; browsers may still restrict cross-site cookies.

## API access

The `/api/partner-staff` namespace reuses the existing account login, session, logout, and Telegram 2FA handlers. It exposes only list reads required by the Dashboard and reports, including read-only Target progress, rejects non-read HTTP methods, scopes requests to the signed-in Account's Brand/Subbrands, and checks the requested page's read permission. It does not expose contract, Name, Target, or Accounting write endpoints.
