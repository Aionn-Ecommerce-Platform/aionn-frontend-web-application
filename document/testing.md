# Testing and Quality

## 1. Strategy

Tests protect behavior, boundaries, accessibility, and failure modes. Coverage is a signal, not a reason to weaken assertions or test implementation details.

| Area                                 | Strategy                                      |
| ------------------------------------ | --------------------------------------------- |
| Pure utilities and domain helpers    | Vitest unit tests                             |
| Hooks, stores, forms, and components | Testing Library with user-visible assertions  |
| Accessibility-sensitive UI           | Testing Library and `vitest-axe`              |
| API transport and services           | Typed request/response and failure-path tests |
| Customer journeys and route guards   | Playwright in Chromium                        |
| Architecture and repository rules    | Scripts under `scripts/`                      |

## 2. Test rules

- Tests are deterministic and do not call the public internet.
- External providers are mocked or use an explicit sandbox outside the default CI suite.
- Prefer accessible roles and names over CSS selectors in browser tests.
- Seed only the data required by the scenario and isolate mutable test state.
- Cover success, validation, authorization, empty, unavailable, and retryable failure behavior where relevant.

## 3. Coverage

`npm run test:cov` enforces thresholds only for `src/lib/domain/*.ts`:

| Metric     | Threshold |
| ---------- | --------- |
| Statements | 80        |
| Branches   | 75        |
| Functions  | 75        |
| Lines      | 80        |

Tests elsewhere still run in the suite and are expected for changed behavior, but they are not part of the configured coverage threshold.

## 4. Commands

```powershell
npm test
npm run test:cov
npm run e2e
npm run verify
```

`npm run verify` runs encoding, API-contract, i18n hardcode, architecture, and design-token checks, followed by type-check, ESLint, unit coverage, dead-code analysis (knip), and the production build. `npm run check:api` needs the backend source at `AIONN_BACKEND_PATH` (default `../aionn-modulith-backend`); if the directory is missing it prints a warning and skips instead of failing.

## 5. Playwright

Playwright runs in Chromium against a manually started, seeded backend. Defaults and overrides:

- `E2E_API_URL` (default `http://127.0.0.1:8080/api/v1`) is passed to the frontend web server as `NEXT_PUBLIC_API_URL`.
- `E2E_FRONTEND_URL` (default `http://127.0.0.1:3000`) is the base URL and the web server health URL.
- By default Playwright starts `npm run dev -- --hostname 127.0.0.1`; setting `E2E_EXTERNAL_FRONTEND` to a non-empty value disables that web server and expects an already running frontend at `E2E_FRONTEND_URL`. In that mode, start the frontend yourself with the matching API URL.

Use the backend [testing strategy](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/blob/main/docs/conventions/testing-strategy.md) for local E2E setup and the [demo environment](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/blob/main/docs/operations/demo-environment.md) for seed accounts instead of duplicating backend fixtures in this repository.

## 6. Completion criteria

- Relevant unit and browser tests pass.
- Coverage meets the configured thresholds for `src/lib/domain/*.ts`.
- Assertions describe observable behavior and are not weakened to hide a defect.
- TypeScript, ESLint, dead-code, architecture, API-contract, i18n, design-token, and production-build gates pass.
