"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/shared/ui";
import { consentService, legalDocumentService } from "@/lib/services";
import type { ConsentResponse } from "@/lib/services/consent.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/stores/auth.store";
import { useTranslation } from "@/hooks";
import { getErrorMessage } from "@/shared/lib/errors";

type ConsentTab = "terms" | "privacy";

export default function ConsentGate() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const pathname = usePathname();
  const isLegalPage =
    pathname === "/terms" ||
    pathname === "/privacy" ||
    pathname.startsWith("/policy/");
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isInitializing = useAuthStore((s) => s.isInitializing);
  const [activeTab, setActiveTab] = useState<ConsentTab>("terms");
  const [saving, setSaving] = useState(false);

  const {
    data: consents,
    isLoading: consentsLoading,
    isError: consentsError,
    refetch: refetchConsents,
  } = useQuery({
    queryKey: qk.consents,
    queryFn: () => consentService.getMyConsents(),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  const {
    data: versions,
    isLoading: versionsLoading,
    isError: versionsError,
    refetch: refetchVersions,
  } = useQuery({
    queryKey: ["consent", "versions"],
    queryFn: () => consentService.getVersions(),
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
  });

  const latest = new Map<string, ConsentResponse>();
  for (const consent of consents ?? []) {
    if (!latest.has(consent.consentType)) {
      latest.set(consent.consentType, consent);
    }
  }
  const terms = latest.get("TERMS_OF_SERVICE");
  const privacy = latest.get("PRIVACY_POLICY");
  const needsConsent = Boolean(
    versions && !(terms?.agreed && privacy?.agreed),
  );
  // A failed consent lookup must not silently unlock the app: keep the gate
  // open in a retry state until both queries succeed.
  const gateError = consentsError || versionsError;

  const open =
    isAuthenticated &&
    !isInitializing &&
    !isLegalPage &&
    !consentsLoading &&
    !versionsLoading &&
    (needsConsent || gateError);

  const termsDocument = useQuery({
    queryKey: ["legal-document", "terms", locale],
    queryFn: () => legalDocumentService.get("terms", locale),
    enabled: open,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const privacyDocument = useQuery({
    queryKey: ["legal-document", "privacy", locale],
    queryFn: () => legalDocumentService.get("privacy", locale),
    enabled: open,
    staleTime: 0,
    refetchOnMount: "always",
  });
  // Record consent only for the exact versions whose text is on screen.
  const documentsReady =
    Boolean(versions) &&
    termsDocument.data?.version === versions?.termsVersion &&
    privacyDocument.data?.version === versions?.privacyVersion;
  const documentsLoading =
    termsDocument.isLoading || privacyDocument.isLoading;

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  async function accept() {
    if (saving || !documentsReady || !versions) return;
    const requiredTermsVersion = versions.termsVersion;
    const requiredPrivacyVersion = versions.privacyVersion;
    setSaving(true);
    try {
      await consentService.agreeTerms(requiredTermsVersion);
      await consentService.agreePrivacy(requiredPrivacyVersion);
      await qc.invalidateQueries({ queryKey: qk.consents });
      toast.success(t("consentGate.success"));
    } catch (err) {
      toast.error(getErrorMessage(err, t("consentGate.error")));
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const activeDocument =
    activeTab === "terms" ? termsDocument : privacyDocument;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-gate-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl sm:max-h-[88vh]">
        <div className="flex items-center gap-3 border-b border-gray-200 px-5 py-4 sm:px-8 sm:py-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
            <ShieldCheck size={18} />
          </div>
          <h2
            id="consent-gate-title"
            className="text-lg font-extrabold tracking-tight text-gray-950 sm:text-xl"
          >
            {t("consentGate.title")}
          </h2>
        </div>

        <div className="flex border-b border-gray-200 px-5 sm:px-8">
          <button
            type="button"
            onClick={() => setActiveTab("terms")}
            className={`flex-1 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === "terms"
                ? "border-brand text-brand"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            {t("auth.termsOfService")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("privacy")}
            className={`flex-1 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === "privacy"
                ? "border-brand text-brand"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            {t("auth.privacyPolicy")}
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto bg-white px-5 py-5 sm:px-8 sm:py-6">
          <div className="w-full">
            {gateError ? (
              <div className="py-10 text-center">
                <p className="text-sm text-gray-600">
                  {t("consentGate.loadError")}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    if (consentsError) void refetchConsents();
                    if (versionsError) void refetchVersions();
                  }}
                >
                  {t("common.retry")}
                </Button>
              </div>
            ) : documentsLoading ? (
              <div className="flex justify-center py-16">
                <Loader2 size={28} className="animate-spin text-brand" />
              </div>
            ) : !documentsReady || !activeDocument.data ? (
              <div className="py-10 text-center">
                <p className="text-sm text-gray-600">
                  {t("consentGate.documentError")}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    void termsDocument.refetch();
                    void privacyDocument.refetch();
                  }}
                >
                  {t("common.retry")}
                </Button>
              </div>
            ) : (
              <article className="w-full space-y-4">
                <div>
                  <h3 className="text-lg font-extrabold text-gray-950">
                    {activeDocument.data.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-gray-600 sm:text-sm">
                    {activeDocument.data.intro}
                  </p>
                </div>
                {activeDocument.data.sections.map((section, index) => (
                  <section key={section.title} className="space-y-1">
                    <h4 className="flex items-start gap-2 text-sm font-bold text-gray-900">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">
                        {index + 1}
                      </span>
                      {section.title}
                    </h4>
                    <p className="whitespace-pre-line pl-7 text-xs leading-relaxed text-gray-600 sm:text-sm">
                      {section.body}
                    </p>
                  </section>
                ))}
              </article>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-gray-200 px-5 py-4 sm:px-8">
          <Button
            onClick={accept}
            loading={saving}
            disabled={saving || !documentsReady || gateError}
            className="bg-brand hover:bg-brand-strong text-white font-bold rounded-xl px-8 py-3"
          >
            {t("consentGate.accept")}
          </Button>
        </div>
      </div>
    </div>
  );
}
