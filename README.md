# Aionn Frontend

Aionn Frontend is a Next.js App Router application for the Aionn e-commerce platform. It contains the public storefront, customer account, merchant console, and administration console.

## Local development

Requirements:

- Node.js 22
- npm
- A running Aionn backend for integrated flows: either the modular monolith (`../aionn-modulith-backend`) or the API gateway from the microservices stack (`../aionn-microservices`)

Create the local environment file:

```powershell
Copy-Item .env.example .env.local
```

Install dependencies and start the application:

```powershell
npm ci
npm run dev
```

The frontend starts on `http://localhost:3000`. The default API URL is `http://localhost:8080/api/v1`.

## Verification

```powershell
npm run verify
```

The verification pipeline checks encoding, API contracts, translations, architecture, design tokens, TypeScript, ESLint, unit-test coverage, dead code, and the production build.

`npm run check:api` compares frontend API calls with backend controllers. It reads the backend from `AIONN_BACKEND_PATH` (default `../aionn-modulith-backend`) and skips with a warning when that directory is absent, so run it with the modulith checkout available before release.

Run Playwright after starting and seeding the backend manually:

```powershell
npm run e2e
```

Playwright uses `E2E_API_URL` (default `http://127.0.0.1:8080/api/v1`), `E2E_FRONTEND_URL` (default `http://127.0.0.1:3000`), and `E2E_EXTERNAL_FRONTEND` (set to a non-empty value such as `true` to target an already running frontend instead of starting `npm run dev`).

## Documentation

- [Architecture](document/architecture.md): application layers, feature boundaries, state, API access, authentication, and external providers.
- [Coding conventions](document/coding-conventions.md): TypeScript, React, UI, API/error handling, comments, configuration, and repository gates.
- [Testing](document/testing.md): unit, integration, Playwright, coverage, and quality gates.
- [Operations](document/operations.md): environment variables, backend integration requirements, production build, security headers, and release verification.

## Backend references

- [Modulith backend documentation](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/tree/main/docs)
- [Backend architecture](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/blob/main/docs/architecture/aionn-backend-architecture.md)
- [Identity module](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/blob/main/docs/modules/01-identity.md)
- [Payment module](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/blob/main/docs/modules/05-payment.md)
- [Backend operations](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/blob/main/docs/operations/backend-operations.md)
- [Backend testing strategy](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/blob/main/docs/conventions/testing-strategy.md)
- [Demo environment](https://github.com/Aionn-Ecommerce-Platform/aionn-modulith-backend/blob/main/docs/operations/demo-environment.md)

Documentation describes the current system. Historical refactor plans and completed checklists do not belong in the repository.
