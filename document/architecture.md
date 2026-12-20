# System Architecture

## 1. System model

Aionn Frontend is a Next.js App Router application. Routes compose feature views; features own business-facing UI; shared packages own reusable infrastructure and primitives.

```text
app -> features -> shared
app -> shared
features -X-> other feature internals
shared -X-> features or app
```

The architecture check in `scripts/check-architecture.mjs` enforces these dependency directions.

## 2. Canonical structure

```text
src/
  app/                 route shells, metadata, layouts, route errors
  features/<domain>/   domain UI, hooks, and feature-local components
  components/          cross-feature composed components
  hooks/               application-wide hooks
  stores/              client state with explicit ownership
  lib/                 application services and query keys
  shared/
    api/                HTTP transport and response-envelope handling
    lib/                framework-independent utilities
    types/              backend-facing TypeScript contracts
    ui/                 reusable UI primitives
  i18n/                 locale state, translation lookup, and messages
```

Features expose their public surface through `index.ts`. Code outside a feature does not import its internal files. Route-only composition stays in `src/app`; cross-feature components live in `src/components`.

## 3. Data and state

- TanStack Query owns remote server state and cache invalidation.
- Zustand stores own authentication, cart, locale, and guest recommendation state (`auth.store`, `cart.store`, `locale.store`, `guest-recommendation.store`).
- Component state owns temporary form and presentation state.
- Query keys come from `src/lib/query-keys.ts`.
- HTTP calls go through `src/shared/api`; components do not call `fetch` directly for application APIs.
- The only persisted auth value is the cached `user` profile under `aionn-auth` in `localStorage`. Tokens stay in memory and are reset on rehydration; the refresh token lives in the backend session cookie.

## 4. Authentication and authorization

Access tokens remain in memory in the shared API client (`tokenStore`). Refresh tokens stay in the backend session cookie, and every request uses `credentials: "include"`.

Refresh uses CSRF double-submit protection: the client fetches `GET /auth/csrf` and sends the token as `X-XSRF-TOKEN` on `POST /auth/refresh`. Both `src/shared/api` and `src/lib/services/auth.service.ts` use this flow.

- Refresh is single-flight: concurrent requests that hit `401`/`403` share one in-flight refresh.
- After a successful refresh, the original request is retried once. If it still returns `401` or refresh fails, tokens are cleared and the unauthorized handler logs the session out.
- Auth endpoints (`/auth/login`, `/auth/social-login`, `/auth/csrf`, `/auth/refresh`) never trigger refresh retries.
- `AuthInitializer` registers the unauthorized handler and calls `authStore.bootstrap()` on startup. Bootstrap restores the session via refresh; a transient profile fetch failure does not log the user out.
- `AuthGuard` protects customer, merchant, and administrator views with `requiredRoles` and `deniedRoles`, preserving the full redirect URL including the query string for deep links such as payment returns. UI guards improve navigation but never replace backend authorization.

Every authenticated request carries `Authorization: Bearer <token>`, `Accept-Language` from the locale store, and `credentials: "include"`. Merchant console requests also carry `X-Merchant-Id` after the console resolves the active merchant through `setActiveMerchantId`. Requests marked idempotent carry `Idempotency-Key` (a caller-provided value or a generated UUID).

## 5. External providers and integrations

Browser integrations are configured through environment variables and the Content Security Policy in `next.config.ts`. Secret provider keys never belong in browser variables.

- Stripe: publishable key for Stripe.js. Checkout supports standard PaymentIntents, 3D Secure completion on `/payments/return`, and saved cards through SetupIntent flows on `/account/payment-methods`. Merchant onboarding uses Stripe Connect and returns to `/merchant/settings/stripe/return` or `/refresh`.
- VNPay: checkout redirects the browser to VNPay. The backend `VNPAY_FRONTEND_RETURN_URL` points to `/payments/return`; signed return parameters (`vnp_SecureHash`) that land on the storefront are forwarded to the backend `/payments/vnpay/return` endpoint, and the page then waits for the backend payment status.
- Identity providers: Google and Facebook login through `NEXT_PUBLIC_GOOGLE_CLIENT_ID` and `NEXT_PUBLIC_FACEBOOK_APP_ID`; registration uses Google reCAPTCHA with `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`.
- KYC: Shufti Pro hosted verification runs in an iframe on `/account/kyc`.
- Media: uploads and remote images use Cloudinary through `https://api.cloudinary.com` and `res.cloudinary.com`.
- Geocoding: merchant warehouse location selection uses Leaflet with Nominatim/OpenStreetMap endpoints (`nominatim.openstreetmap.org`).
- Realtime: notifications and chat connect to backend WebSocket/STOMP endpoints (SockJS/STOMP clients) derived from `NEXT_PUBLIC_API_ORIGIN` or `NEXT_PUBLIC_API_URL`.

## 6. Completion criteria

- Architecture, API-contract, encoding, translation, and design checks pass.
- TypeScript and ESLint pass without new suppressions.
- Unit coverage and dead-code checks pass.
- The production build succeeds with production-safe configuration.
- Important customer flows pass Playwright against an available backend.
