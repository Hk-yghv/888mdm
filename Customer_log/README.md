# Customer Portal

This mobile-first, read-only React PWA is built from `Customer_log/` into `frontend/public/customer_log/`. The main frontend build then includes it at `/customer_log/`.

## Development

1. Install the portal dependencies with `npm install` from this directory.
2. Run the backend on port `5000`, the main frontend, and `npm run dev` from this directory. The portal's Vite server proxies `/api` requests to the backend, so local development does not require CORS configuration.
3. Open `http://localhost:5174/customer_log/`; the main frontend uses this URL for QR sign-in while in development.

Set `VITE_API_URL` to override the API endpoint. Set `VITE_CUSTOMER_PORTAL_URL` in the main frontend when the deployed portal is not at `/customer_log/` on the same origin. In production, set `CUSTOMER_PORTAL_ORIGIN` to the portal's exact origin when it is hosted on another origin.

QR credentials are reusable until staff regenerates or revokes them. Regenerating a code invalidates existing sessions for that customer.

Customers can scan the QR with the portal camera view or choose an image from their device. Camera access requires HTTPS (localhost is supported) and browser permission. QR images are decoded locally in the browser and are not uploaded.
