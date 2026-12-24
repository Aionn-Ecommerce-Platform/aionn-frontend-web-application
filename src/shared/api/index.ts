import type {
  ApiEnvelope,
  ApiErrorBody,
  AuthTokens,
  PageResult,
} from "@/types";
import { useLocaleStore } from "@/stores/locale.store";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api/v1";

export class ApiError extends Error {
  status: number;
  errorCode?: string;
  domain?: string;
  fieldErrors?: Record<string, string>;
  raw?: unknown;

  constructor(
    message: string,
    options: {
      status: number;
      errorCode?: string;
      domain?: string;
      fieldErrors?: Record<string, string>;
      raw?: unknown;
    },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = options.status;
    this.errorCode = options.errorCode;
    this.domain = options.domain;
    this.fieldErrors = options.fieldErrors;
    this.raw = options.raw;
  }

  get firstFieldError(): string | undefined {
    if (!this.fieldErrors) return undefined;
    const v = Object.values(this.fieldErrors)[0];
    return v;
  }
}

type TokenListener = (tokens: AuthTokens | null) => void;

class TokenStore {
  private accessToken: string | null = null;
  private currentTokens: AuthTokens | null = null;
  private listeners = new Set<TokenListener>();

  setTokens(tokens: AuthTokens | null) {
    this.currentTokens = tokens;
    this.accessToken = tokens?.accessToken ?? null;
    for (const l of this.listeners) l(tokens);
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  getTokens(): AuthTokens | null {
    return this.currentTokens;
  }

  subscribe(listener: TokenListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const tokenStore = new TokenStore();

/**
 * Merchant-scoped backend endpoints require the caller to prove which merchant
 * it is acting for via `X-Merchant-Id`. The seller console resolves its own
 * merchant once and stores it here so every console request carries it.
 */
let activeMerchantId: string | null = null;

export function setActiveMerchantId(merchantId: string | null) {
  activeMerchantId = merchantId;
}

export interface RefreshResult {
  tokens: AuthTokens | null;
  /** True only when the server rejected the refresh (not on transient failures). */
  rejected: boolean;
}

let refreshPromise: Promise<RefreshResult> | null = null;
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

/** Terminal authentication cleanup: clears tokens and lets the app log the buyer out. */
export function clearUnauthorizedSession(): void {
  tokenStore.setTokens(null);
  if (onUnauthorized) onUnauthorized();
}

async function fetchCsrfToken(): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/csrf`, {
      credentials: "include",
    });
    if (!res.ok) return null;
    const envelope = (await res.json()) as ApiEnvelope<{ token: string }>;
    return envelope?.data?.token || null;
  } catch {
    return null;
  }
}

async function performRefresh(): Promise<RefreshResult> {
  try {
    const token = await fetchCsrfToken();
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "X-XSRF-TOKEN": token } : {}),
      },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      // 4xx means the session was rejected; 5xx is transient and keeps the session.
      return { tokens: null, rejected: res.status < 500 };
    }
    const envelope = (await res.json()) as ApiEnvelope<AuthTokens>;
    if (!envelope?.data?.accessToken) return { tokens: null, rejected: true };
    tokenStore.setTokens(envelope.data);
    return { tokens: envelope.data, rejected: false };
  } catch {
    return { tokens: null, rejected: false };
  }
}

export function refreshSession(): Promise<RefreshResult> {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;

  anonymous?: boolean;

  skipAuthRetry?: boolean;
  signal?: AbortSignal;

  idempotent?: boolean | string;
}

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  const rnd = () => Math.random().toString(16).slice(2, 10);
  return `${rnd()}-${rnd().slice(0, 4)}-${rnd().slice(0, 4)}-${rnd().slice(0, 4)}-${rnd()}${rnd().slice(0, 4)}`;
}

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const url = new URL(
    path.startsWith("http") ? path : `${API_BASE_URL}${path}`,
  );
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null) continue;
      url.searchParams.append(k, String(v));
    }
  }
  return url.toString();
}

async function readEnvelope<T>(res: Response): Promise<ApiEnvelope<T> | null> {
  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as ApiEnvelope<T>;
  } catch {
    return null;
  }
}

async function rawFetch(
  url: string,
  init: RequestInit,
  opts: RequestOptions,
): Promise<Response> {
  const headers = new Headers(init.headers);

  if (!headers.has("Accept-Language")) {
    headers.set("Accept-Language", useLocaleStore.getState().locale || "vi");
  }
  if (
    !headers.has("Content-Type") &&
    init.body &&
    typeof init.body === "string"
  ) {
    headers.set("Content-Type", "application/json");
  }
  if (!opts.anonymous) {
    const token = tokenStore.getAccessToken();
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    if (activeMerchantId && !headers.has("X-Merchant-Id")) {
      headers.set("X-Merchant-Id", activeMerchantId);
    }
  }
  if (opts.idempotent && !headers.has("Idempotency-Key")) {
    headers.set(
      "Idempotency-Key",
      typeof opts.idempotent === "string"
        ? opts.idempotent
        : newIdempotencyKey(),
    );
  }

  return fetch(url, {
    ...init,
    headers,
    credentials: "include",
  });
}

const AUTH_PATHS_WITHOUT_REFRESH = [
  "/auth/refresh",
  "/auth/login",
  "/auth/social-login",
  "/auth/csrf",
];

function shouldAttemptRefresh(path: string, opts: RequestOptions): boolean {
  if (opts.anonymous || opts.skipAuthRetry) return false;
  // Match the exact path tail so /auth/login-history isn't treated as /auth/login.
  const normalized = (path.split("?")[0] ?? path).replace(/\/+$/, "");
  return !AUTH_PATHS_WITHOUT_REFRESH.some((authPath) =>
    normalized.endsWith(authPath),
  );
}

function toApiError(
  res: Response,
  envelope: ApiEnvelope<unknown> | null,
): ApiError {
  const errBody = (envelope?.data as ApiErrorBody | null) ?? null;
  return new ApiError(envelope?.message ?? `HTTP ${res.status}`, {
    status: res.status,
    errorCode: errBody?.errorCode,
    domain: errBody?.domain,
    fieldErrors: errBody?.fieldErrors,
    raw: envelope ?? undefined,
  });
}

async function execute<T>(
  path: string,
  opts: RequestOptions,
): Promise<ApiEnvelope<T> | null> {
  const url = buildUrl(path, opts.query);
  const init: RequestInit = {
    method: opts.method ?? "GET",
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    headers: opts.headers,
    signal: opts.signal,
  };

  let res = await rawFetch(url, init, opts);

  if (
    (res.status === 401 || res.status === 403) &&
    shouldAttemptRefresh(path, opts)
  ) {
    const refreshed = await refreshSession();
    if (refreshed.tokens) {
      res = await rawFetch(url, init, opts);
      // A retried call can still 401; clear tokens so refresh doesn't loop.
      if (res.status === 401) clearUnauthorizedSession();
    } else if (res.status === 401 && refreshed.rejected) {
      // Only a rejected refresh ends the session; transient failures keep the tokens.
      clearUnauthorizedSession();
    }
  }

  const envelope = await readEnvelope<T>(res);
  if (!res.ok) throw toApiError(res, envelope);
  return envelope;
}

export async function request<T>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const envelope = await execute<T>(path, opts);
  // 204/no-body is valid for void endpoints; callers expecting data need a body.
  if (envelope === null) return undefined as T;
  return envelope.data;
}

export async function requestEnvelope<T>(
  path: string,
  opts: RequestOptions = {},
): Promise<ApiEnvelope<T>> {
  const envelope = await execute<T>(path, opts);
  if (!envelope) throw new ApiError("Empty response", { status: 204 });
  return envelope;
}

export async function requestPage<T>(
  path: string,
  opts: RequestOptions = {},
): Promise<PageResult<T>> {
  const envelope = await execute<T[]>(path, opts);
  const content = envelope?.data ?? [];
  const paging = envelope?.paging;
  const page = paging?.page ?? 0;
  const size = paging?.size ?? content.length;
  const totalElements = paging?.totalElements ?? content.length;
  const totalPages =
    paging?.totalPages ?? (size > 0 ? Math.ceil(totalElements / size) : 0);

  return { content, page, size, totalElements, totalPages };
}

const api = {
  get: <T>(path: string, opts?: Omit<RequestOptions, "method" | "body">) =>
    request<T>(path, { ...opts, method: "GET" }),
  post: <T>(
    path: string,
    body?: unknown,
    opts?: Omit<RequestOptions, "method" | "body">,
  ) => request<T>(path, { ...opts, method: "POST", body }),
  put: <T>(
    path: string,
    body?: unknown,
    opts?: Omit<RequestOptions, "method" | "body">,
  ) => request<T>(path, { ...opts, method: "PUT", body }),
  patch: <T>(
    path: string,
    body?: unknown,
    opts?: Omit<RequestOptions, "method" | "body">,
  ) => request<T>(path, { ...opts, method: "PATCH", body }),
  delete: <T>(path: string, opts?: Omit<RequestOptions, "method" | "body">) =>
    request<T>(path, { ...opts, method: "DELETE" }),
  envelope: requestEnvelope,
  page: requestPage,
};

export default api;
