# Code and UI Conventions

## 1. TypeScript and naming

- TypeScript strict mode is the baseline.
- Components and exported types use PascalCase; hooks start with `use`; services use a domain noun followed by `Service`.
- Avoid `any`, unsafe casts, duplicated backend contracts, and arbitrary abbreviations.
- Prefer immutable inputs and derived values over mirrored state.

## 2. React and Next.js

- Keep route files thin and move substantive UI into a feature.
- Add `"use client"` only where browser APIs, state, effects, or event handlers require it.
- Effects synchronize with external systems; they do not duplicate values that can be derived during render.
- Use `next/image` with an accurate aspect ratio and a `sizes` value for fill images.
- Every async screen provides meaningful loading, empty, and error states.

## 3. API and errors

- Services use the shared API client (`api.get`, `api.post`, `api.put`, `api.patch`, `api.delete`, `api.page`, `api.envelope`) and typed request/response contracts from `src/types`.
- Paginated responses use `api.page` / `requestPage` so envelope and paging parsing stay in one place.
- Mark idempotent mutations with `{ idempotent: true }` or an explicit key; the client sends `Idempotency-Key`. Do not set `Idempotency-Key`, `Authorization`, or `X-Merchant-Id` manually in feature code.
- Merchant console code resolves the active merchant once and stores it through `setActiveMerchantId`; every subsequent console request carries `X-Merchant-Id`.
- Use `anonymous: true` for endpoints that must not send bearer tokens. Use `skipAuthRetry: true` only when a caller must avoid the automatic refresh-and-retry behavior.
- The client sends `credentials: "include"` on every request and attaches `Accept-Language` from the locale store. Do not bypass it with direct `fetch` for backend APIs.
- Failed requests surface as `ApiError` with `status`, `errorCode`, `domain`, `fieldErrors`, `firstFieldError`, and `raw`. Map stable error codes/domains to translated messages and attach `fieldErrors` to the matching form fields.
- User-facing failures use translated messages and preserve actionable backend error details.
- Never swallow an unexpected failure or log tokens, passwords, OTPs, payment data, or unnecessary personal data.

## 4. Styling and accessibility

- Reuse shared UI primitives and design tokens before adding page-local variants.
- Do not use arbitrary hardcoded Tailwind colors such as `bg-[#123456]`; use the design tokens so `npm run check:design` passes.
- Interactive elements use semantic controls, accessible names, keyboard focus, and valid disabled states.
- Visible product text is translated unless it is user-generated or provider-defined data.
- Responsive behavior is part of the component contract.

## 5. Comments

Comments explain only non-obvious constraints, invariants, or architectural decisions. Do not add section-label comments, historical narratives, or comments that repeat the code.

## 6. Configuration

- Browser-visible variables use the `NEXT_PUBLIC_` prefix and must never contain secrets.
- `NEXT_PUBLIC_*` values are inlined at build time; changing one requires a rebuild and redeploy.
- Local values belong in `.env.local`; committed placeholders belong in `.env.example`.
- Production origins, provider identifiers, and public keys come from deployment configuration.

## 7. Repository gates

`npm run verify` is the required pre-push gate. Individual checks:

- `npm run check:encoding`: UTF-8 text files without mojibake markers.
- `npm run check:api`: frontend API calls match backend controller routes; uses `AIONN_BACKEND_PATH` (default `../aionn-modulith-backend`) and skips with a warning if the backend checkout is absent.
- `npm run check:i18n`: visible Vietnamese strings are not hardcoded in TSX components; use translation keys.
- `npm run check:architecture`: enforces `app -> features -> shared` import directions.
- `npm run check:design`: rejects hardcoded arbitrary Tailwind colors in `src`.
- `npm run type-check`, `npm run lint`, `npm run test:cov`, `npm run deadcode`, and `npm run build` cover types, style, coverage, unused code, and the production build.
