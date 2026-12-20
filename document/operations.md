# Operations and Configuration

## 1. Environment

Copy `.env.example` to `.env.local` for development. Only values prefixed with `NEXT_PUBLIC_` are embedded into browser bundles; treat every such value as public. `NEXT_PUBLIC_*` values are inlined at build time, so changing one requires rebuilding and redeploying the frontend.

Required integrated-development values:

- `NEXT_PUBLIC_APP_URL`: public storefront URL, for example `http://localhost:3000`.
- `NEXT_PUBLIC_API_URL`: API base URL including `/api/v1`, for example `http://localhost:8080/api/v1`.
- `NEXT_PUBLIC_API_ORIGIN`: API origin without `/api/v1`; used for the Content Security Policy `connect-src` entries. Defaults to the origin of `NEXT_PUBLIC_API_URL`.

Browser authentication providers:

- `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`: Google reCAPTCHA site key for registration.
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID`: Google OAuth client ID for social login.
- `NEXT_PUBLIC_FACEBOOK_APP_ID`: Facebook app ID for social login.

Browser payment provider:

- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`: Stripe publishable key used by Stripe.js for checkout, 3D Secure, saved cards, and Connect onboarding.

Shipping parcel fallback:

- Parcel weight and dimensions are resolved by the backend through `shipping.default-dimensions`; the frontend quote request sends only `skuId` and quantity. No frontend environment variables are required.

Repository tooling and end-to-end overrides:

- `AIONN_BACKEND_PATH`: backend checkout used by `npm run check:api`, default `../aionn-modulith-backend`. When the directory does not exist the API contract check logs a warning and exits successfully, so set this path when validating against another checkout.
- `E2E_API_URL`: backend API used by Playwright, default `http://127.0.0.1:8080/api/v1`.
- `E2E_FRONTEND_URL`: frontend URL used by Playwright, default `http://127.0.0.1:3000`.
- `E2E_EXTERNAL_FRONTEND`: when set to a non-empty value, Playwright skips its `npm run dev` web server and expects the frontend at `E2E_FRONTEND_URL`.

Provider identifiers and publishable keys are optional until their feature is exercised. Server-side secrets, including Stripe webhook secrets, Stripe Connect secrets, VNPay hash secrets, and OAuth client secrets, remain in the backend or deployment secret manager.

## 2. Backend integration requirements

- CORS allow-list on the backend must include the storefront origin (`SECURITY_CORS_ALLOWED_ORIGINS` in the modulith runtime and in the gateway) and allow credentials, because auth uses cookies, `Authorization`, `X-Merchant-Id`, `Idempotency-Key`, and `X-XSRF-TOKEN`.
- Production auth cookies must be `Secure` and use the configured `SameSite` policy; the frontend origin must use HTTPS in production.
- Payment return URLs configured on the backend must match frontend routes:
  - `VNPAY_FRONTEND_RETURN_URL` points to `${NEXT_PUBLIC_APP_URL}/payments/return` (default local value `http://localhost:3000/payments/return`).
  - Stripe Connect `payment.stripe.connect.return-url` points to `/merchant/settings/stripe/return` and `payment.stripe.connect.refresh-url` points to `/merchant/settings/stripe/refresh` (both default to `http://localhost:3000/...`).
- Stripe webhooks and VNPay callbacks are handled by the backend. The frontend only renders payment status and forwards VNPay return query parameters that land directly on `/payments/return`.
- See the [backend operations guide](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/blob/main/docs/operations/backend-operations.md) and [payment module](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/blob/main/docs/modules/05-payment.md) for runtime configuration.

## 3. Production build

```powershell
npm ci
npm run verify
npm run start
```

Deploy the output of `npm run build` with Node.js 22. Set `NEXT_PUBLIC_*` variables in the build environment before `npm run build`, because they are embedded into the browser bundle. Do not deploy `.env.local`, test reports, coverage output, caches, editor state, or agent worktrees.

## 4. Security headers

`next.config.ts` applies CSP, HSTS, frame denial, MIME sniffing protection, referrer policy, and permissions policy.

- `script-src`: `'self'`, `'unsafe-inline'`, plus `'unsafe-eval'` only in development, Google accounts, Facebook Connect, Stripe.js, Google, and Google static hosts.
- `frame-src`: `'self'`, Google accounts, Facebook, Stripe.js and Stripe hooks, Google, and Shufti Pro (`app.shuftipro.com`, `*.shuftipro.com`).
- `connect-src`: `'self'`, `NEXT_PUBLIC_API_ORIGIN`, its WebSocket/WSS variants, Cloudinary API/CDN, Google accounts, Facebook Graph, Stripe API, and Nominatim (`nominatim.openstreetmap.org`).
- `img-src`, `media-src`, `font-src`, `style-src`: self, data/blob/https images, Google Fonts, and Google accounts as needed by the UI.
- `frame-ancestors 'none'` and `X-Frame-Options: DENY`; `object-src 'none'`; `form-action 'self'`.
- `Permissions-Policy` allows camera and microphone only for self and `https://app.shuftipro.com`; geolocation and interest cohort are disabled.

`next.config.ts` also sets Next.js remote image patterns (Cloudinary, Unsplash, DummyJSON, Wikimedia, QR server, Google and Facebook profile pictures) and permanent redirects from `/shops*` to `/merchants*`. Review provider origins whenever an external integration changes.

## 5. Observability and failures

- Unexpected browser failures use the shared logger and route error boundaries.
- Authentication refresh and logout behavior are centralized in the API client and auth store.
- Provider failures must produce a stable user-facing state rather than a blank or crashed page.
- Source maps, browser telemetry, and deployment monitoring are configured by the hosting platform and must not expose secrets.

## 6. Release verification

Before release, verify:

- `npm ci` succeeds from the lockfile.
- `npm run verify` succeeds; when validating API contracts, run it with the modulith backend available at `AIONN_BACKEND_PATH`.
- Playwright passes against the intended backend environment.
- Production environment variables use the correct HTTPS origins and build-time public provider identifiers.
- Backend CORS, cookie, CSRF, and payment return URLs match the production frontend origin.
- `.env.local`, build caches, coverage, reports, and local tooling directories are absent from the release artifact.
