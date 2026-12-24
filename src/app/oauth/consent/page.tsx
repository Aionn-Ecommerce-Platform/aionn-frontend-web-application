"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { Button } from "@/shared/ui";
import AuthGuard from "@/components/auth/AuthGuard";
import { useTranslation } from "@/hooks";
import {
  scopeLabelKey,
  ucpIdentityService,
  type OAuthAuthorizeParams,
} from "@/lib/services/ucp-identity.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { useAuthStore } from "@/stores";

/**
 * OAuth 2.0 consent screen for UCP identity linking.
 *
 * The UCP Adapter's authorization endpoint validates the request and redirects
 * here with the original query parameters. The signed-in customer reviews the
 * requested scopes; the decision is posted back to the adapter, which answers
 * with the redirect (code + state + iss, or error=access_denied) to the platform.
 */
function ConsentInner() {
  const { t } = useTranslation();
  const search = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const [submitting, setSubmitting] = useState<"approve" | "deny" | null>(
    null,
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  const params = useMemo<OAuthAuthorizeParams>(
    () => ({
      response_type: search.get("response_type") ?? "",
      client_id: search.get("client_id") ?? "",
      redirect_uri: search.get("redirect_uri") ?? "",
      scope: search.get("scope") ?? "",
      state: search.get("state") ?? undefined,
      code_challenge: search.get("code_challenge") ?? "",
      code_challenge_method: search.get("code_challenge_method") ?? "",
    }),
    [search],
  );

  const { data, isLoading, error } = useQuery({
    queryKey: ["oauth-consent", params],
    queryFn: () => ucpIdentityService.getConsentInfo(params),
    retry: false,
  });

  async function decide(approve: boolean) {
    setSubmitting(approve ? "approve" : "deny");
    setSubmitError(null);
    try {
      const res = await ucpIdentityService.submitConsent(params, approve);
      window.location.assign(res.redirect_to);
    } catch (err) {
      setSubmitError(getErrorMessage(err));
      setSubmitting(null);
    }
  }

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-gray-300 bg-white p-6 sm:p-8 shadow-sm">
        {isLoading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="animate-spin text-brand" size={32} />
          </div>
        ) : error || !data ? (
          <div className="text-center space-y-3">
            <XCircle className="mx-auto text-red-500" size={40} />
            <h1 className="text-lg font-bold text-gray-950">
              {t("oauthConsent.invalidTitle")}
            </h1>
            <p className="text-sm text-gray-600">
              {error ? getErrorMessage(error) : t("oauthConsent.invalidBody")}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="text-center">
              <ShieldCheck className="mx-auto text-brand" size={40} />
              <h1 className="mt-3 text-xl font-extrabold text-gray-950">
                {t("oauthConsent.title", { name: data.client_name })}
              </h1>
              {user?.email && (
                <p className="mt-1 text-sm text-gray-500">
                  {t("oauthConsent.signedInAs", { email: user.email })}
                </p>
              )}
            </div>

            <div>
              <p className="text-sm font-semibold text-gray-800 mb-2">
                {t("oauthConsent.requested")}
              </p>
              <ul className="space-y-2">
                {data.scopes.map((s) => {
                  const key = scopeLabelKey(s.scope);
                  return (
                    <li
                      key={s.scope}
                      className="flex items-start gap-2 text-sm text-gray-700"
                    >
                      <CheckCircle2
                        size={16}
                        className="mt-0.5 shrink-0 text-emerald-600"
                      />
                      <span>{key ? t(key) : s.description}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <p className="text-xs text-gray-500 leading-relaxed">
              {t("oauthConsent.revokeHint")}
            </p>

            {submitError && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {submitError}
              </p>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => decide(false)}
                loading={submitting === "deny"}
                disabled={submitting !== null}
              >
                {t("oauthConsent.deny")}
              </Button>
              <Button
                className="flex-1 bg-brand hover:bg-brand-strong text-white"
                onClick={() => decide(true)}
                loading={submitting === "approve"}
                disabled={submitting !== null}
              >
                {t("oauthConsent.approve")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OAuthConsentPage() {
  return (
    <AuthGuard requiredRoles={["BUYER"]}>
      <Suspense fallback={null}>
        <ConsentInner />
      </Suspense>
    </AuthGuard>
  );
}
