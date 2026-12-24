import {
  ApiError,
  clearUnauthorizedSession,
  refreshSession,
  tokenStore,
} from "@/shared/api";

/**
 * Client for the UCP Adapter identity-linking endpoints.
 *
 * UCP responses are plain protocol JSON (not the `{ data }` envelope used by
 * `/api/v1`), so these calls go through a small dedicated fetch helper that
 * still reuses the signed-in buyer's access token and the shared refresh flow.
 */
const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_ORIGIN ||
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/v1\/?$/, "") ||
  "http://localhost:8080";

export interface UcpIdentityLink {
  linkId: string;
  platformId: string;
  platformSubject: string;
  customerId: string;
  status: string;
  scopes: string[];
  linkedAt: string;
  expiresAt: string | null;
  metadata: Record<string, unknown>;
}

interface OAuthScopeInfo {
  scope: string;
  description: string;
}

interface OAuthConsentInfo {
  client_id: string;
  client_name: string;
  scopes: OAuthScopeInfo[];
}

/** Parameters of an OAuth 2.0 authorization request, forwarded to the consent page. */
export interface OAuthAuthorizeParams {
  response_type: string;
  client_id: string;
  redirect_uri: string;
  scope: string;
  state?: string;
  code_challenge: string;
  code_challenge_method: string;
}

interface UcpErrorBody {
  messages?: { code?: string; content?: string }[];
  error?: string;
  error_description?: string;
}

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // crypto.randomUUID needs a secure context; getRandomValues is available everywhere.
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function ucpRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "DELETE";
    body?: unknown;
    query?: Record<string, string | undefined>;
    idempotent?: boolean;
  } = {},
): Promise<T> {
  const url = new URL(`${API_ORIGIN}${path}`);
  for (const [k, v] of Object.entries(options.query ?? {})) {
    if (v !== undefined) url.searchParams.set(k, v);
  }
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  // UCP rejects mutating requests without a JSON content type, even when bodiless.
  if (method !== "GET") headers["Content-Type"] = "application/json";
  // One key per user action, kept unchanged when the request is retried after a refresh.
  if (options.idempotent) headers["Idempotency-Key"] = newIdempotencyKey();
  const body =
    options.body !== undefined ? JSON.stringify(options.body) : undefined;
  const send = () => {
    const token = tokenStore.getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    else delete headers.Authorization;
    return fetch(url.toString(), { method, headers, body });
  };

  let res = await send();
  if (res.status === 401) {
    // Reuse the shared client's single-flight refresh, then replay the exact same request.
    const refreshed = await refreshSession();
    if (refreshed.tokens) {
      res = await send();
      if (res.status === 401) clearUnauthorizedSession();
    } else if (refreshed.rejected) {
      // Transient refresh failures keep the session; only a rejection ends it.
      clearUnauthorizedSession();
    }
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const err = (json ?? {}) as UcpErrorBody;
    const first = err.messages?.[0];
    throw new ApiError(
      first?.content ?? err.error_description ?? `HTTP ${res.status}`,
      { status: res.status, errorCode: first?.code ?? err.error, raw: json },
    );
  }
  return json as T;
}

export const ucpIdentityService = {
  /** Links between the signed-in customer and partner platforms (including OAuth grants). */
  listLinks() {
    return ucpRequest<UcpIdentityLink[]>("/ucp/v1/identity/links");
  },

  revokeLink(link: Pick<UcpIdentityLink, "platformId" | "platformSubject">) {
    return ucpRequest<void>(
      `/ucp/v1/identity/links/${encodeURIComponent(link.platformId)}/${encodeURIComponent(link.platformSubject)}`,
      { method: "DELETE", idempotent: true },
    );
  },

  /** Validates an authorization request and returns what the consent screen should show. */
  getConsentInfo(params: OAuthAuthorizeParams) {
    return ucpRequest<OAuthConsentInfo>("/ucp/oauth2/consent", {
      query: { ...params },
    });
  },

  /** Records the customer's decision; the response carries the redirect back to the platform. */
  submitConsent(params: OAuthAuthorizeParams, approve: boolean) {
    return ucpRequest<{ redirect_to: string }>("/ucp/oauth2/consent", {
      method: "POST",
      body: { ...params, decision: approve ? "approve" : "deny" },
    });
  },
};

/** Display name for a link: OAuth grants carry the client name in their metadata. */
export function linkDisplayName(link: UcpIdentityLink): string {
  const name = link.metadata?.client_name;
  return typeof name === "string" && name.trim() ? name : link.platformId;
}

/** Scope strings that have a translated, human-readable label. */
const KNOWN_SCOPES = new Set([
  "dev.ucp.shopping.cart:manage",
  "dev.ucp.shopping.checkout:manage",
  "dev.ucp.shopping.order:read",
]);

/** i18n key for a UCP scope, or null when the scope has no translated label. */
export function scopeLabelKey(scope: string): string | null {
  return KNOWN_SCOPES.has(scope)
    ? `linkedApps.scopes.${scope.replace(/[.:]/g, "_")}`
    : null;
}

/** True when the link was created through the OAuth 2.0 authorization flow. */
export function isOAuthLink(link: UcpIdentityLink): boolean {
  return link.metadata?.link_type === "oauth";
}
