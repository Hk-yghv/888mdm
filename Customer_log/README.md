# Customer Portal

This mobile-first, read-only React PWA can be deployed independently or embedded in the main frontend:

- `npm run build` creates a standalone Vite build in `Customer_log/dist` for Vercel.
- `npm run build:embedded` creates assets in `frontend/public/customer_log/` for the main frontend at `/customer_log/`.
- The main frontend production build installs the portal dependencies from this directory's lockfile before embedding it.

## Development

1. Install the portal dependencies with `npm install` from this directory.
2. Run the backend on port `5000`, the main frontend, and `npm run dev` from this directory. The portal's Vite server proxies `/api` requests to the backend, so local development does not require CORS configuration.
3. Open `http://localhost:5174/customer_log/`; the main frontend uses this URL for QR sign-in while in development.

Set `VITE_API_URL` to override the API endpoint. Set `VITE_CUSTOMER_PORTAL_URL` in the main frontend when the deployed portal is not at `/customer_log/` on the same origin. In production, set `CUSTOMER_PORTAL_ORIGIN` to the portal's exact origin when it is hosted on another origin.

## Vercel

Set the Vercel project Root Directory to `Customer_log`, Build Command to `npm run build`, and Output Directory to `dist`. If the backend is hosted separately, set `VITE_API_URL` to its `/api` URL in Vercel and allow the deployed portal origin with the backend's `CUSTOMER_PORTAL_ORIGIN`. Set `VITE_CUSTOMER_PORTAL_URL` in the main frontend to the standalone portal's URL so generated QR codes open the right site.

QR credentials are reusable until staff regenerates or revokes them. Regenerating a code invalidates existing sessions for that customer.

The QR URL contains an encrypted credential payload instead of the raw credential. This prevents a casual QR scan from displaying the original token, but the QR remains a bearer credential and should be revoked if it is shared. Downloaded customer QR codes are JPEG images.

Customers can scan the QR with the portal camera view or choose an image from their device. Camera access requires HTTPS (localhost is supported) and browser permission. QR images are decoded locally in the browser and are not uploaded.
