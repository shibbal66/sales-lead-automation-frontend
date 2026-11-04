# Frontend reliability rollout

Deploy the companion backend changes before this frontend. No new SQL migration is required.

The backend adds authenticated `GET /api/campaigns/:id/leads/run`, checks campaign ownership, and returns the current manual BullMQ job's state and bounded delivery counts. The frontend queries this on opening a manual campaign and every 45 seconds, so queued/running/deferred/completed/failed state survives page reloads. It refreshes the visible campaign and leads while monitoring. This also avoids claiming that HTTP 202 means emails were sent.

Google's authorized redirect URI must match the backend's `GOOGLE_REDIRECT_URI` and the frontend callback (`https://<frontend>/auth/google/callback`) for the SPA flow. The callback forwards both `code` and `state` with credentials. Production API state cookies use Secure, HttpOnly and SameSite=None for cross-site callback requests; local development uses Lax. Browser policies may still block third-party cookies: use frontend/API domains under the same site for those environments. State remains random, browser-bound and single-use.

Initial email feedback checks delivery counts and reasons, including quota exhaustion and unconfirmed Gmail delivery. Manual mode descriptions now explain that clicking Send emails starts generation and sending; there is no per-email draft approval promise.

User-specific Zustand caches reset on login identity changes and logout. API responses belonging to an earlier session are discarded, and a delayed refresh cannot install old credentials into a new session.

Billing return checks the server for an active/trialing Stripe subscription with bounded polling. The page shows pending/error states instead of asserting payment success from a URL or swallowed request failure. An existing active subscription proves the account is active; it does not independently prove which checkout or upgrade succeeded.

The main feature pages load as separate chunks. Test setup supplies browser Storage objects explicitly for Node 24 compatibility. The independent SPA fallback script loads Vite production env files rather than assuming shell variables contain local env configuration.

Verification: `npm test`, `npm run lint`, `npx tsc --noEmit -p tsconfig.app.json`, and `npm run build`. Existing React Fast Refresh warnings remain non-blocking. Validate Google sign-in/linking in a browser, manual campaign lifecycle, account switching, and Stripe test-mode delayed activation after deployment.
