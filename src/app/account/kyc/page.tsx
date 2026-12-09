"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck,
  FileText,
  Clock,
  CheckCircle2,
  Check,
  XCircle,
  Loader2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/shared/ui";
import Sidebar from "@/components/layout/Sidebar";
import AuthGuard from "@/components/auth/AuthGuard";
import { useTranslation } from "@/hooks";
import { kycService } from "@/lib/services";
import { getKycStatus } from "@/lib/domain/status/kyc";
import { qk } from "@/lib/query-keys";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatDateTime } from "@/shared/lib/utils";
import type { KycProfile, KycStatus } from "@/types";

const DOC_TYPES = [
  { value: "ID_CARD", labelKey: "myKyc.documentTypes.ID_CARD" },
  { value: "PASSPORT", labelKey: "myKyc.documentTypes.PASSPORT" },
  {
    value: "DRIVER_LICENSE",
    labelKey: "myKyc.documentTypes.DRIVER_LICENSE",
  },
  { value: "DOCUMENT", labelKey: "myKyc.documentTypes.DOCUMENT" },
];

const KYC_STATUS_ICON: Record<KycStatus, typeof Clock> = {
  DRAFT: FileText,
  SUBMITTED: Clock,
  IN_REVIEW: Clock,
  APPROVED: CheckCircle2,
  REJECTED: XCircle,
};

const KYC_STATUS_BADGE: Record<KycStatus, string> = {
  DRAFT: "border-gray-300 bg-gray-50 text-gray-700",
  SUBMITTED: "border-amber-300 bg-amber-50 text-amber-700",
  IN_REVIEW: "border-sky-300 bg-sky-50 text-sky-700",
  APPROVED: "border-emerald-200/80 bg-emerald-50 text-emerald-700",
  REJECTED: "border-rose-300 bg-rose-50 text-rose-700",
};

function KycInner() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const { data, isLoading: loading } = useQuery({
    queryKey: qk.myKyc,
    queryFn: () => kycService.list(),
  });
  const refetch = () => qc.invalidateQueries({ queryKey: qk.myKyc });
  const [starting, setStarting] = useState(false);
  const [verification, setVerification] = useState<{
    kycId: string;
    url: string;
  } | null>(null);

  async function handleStartVerification(profile?: KycProfile) {
    setStarting(true);
    try {
      let kycId = profile?.kycId;
      const needsNewProfile =
        !profile ||
        profile.status === "REJECTED" ||
        !profile.providerApplicantId;
      if (needsNewProfile) {
        const created = await kycService.create();
        kycId = created.kycId;
      }
      if (!kycId) return;
      const session = await kycService.generateSession(kycId);
      setVerification({ kycId, url: session.verificationUrl });
      void refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setStarting(false);
    }
  }

  async function handleCloseVerification() {
    const current = verification;
    setVerification(null);
    if (!current) return;
    try {
      await kycService.refreshStatus(current.kycId);
    } catch {
      // The next list refresh still shows the last known status.
    }
    void refetch();
  }

  // Shufti runs inside an iframe, so the only reliable completion signal is
  // pulling the provider status while the frame is open.
  useEffect(() => {
    if (!verification) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const updated = await kycService.refreshStatus(verification.kycId);
        if (cancelled) return;
        if (updated.status === "APPROVED" || updated.status === "REJECTED") {
          setVerification(null);
          void qc.invalidateQueries({ queryKey: qk.myKyc });
          if (updated.status === "APPROVED") {
            toast.success(t("myKyc.verifiedToast"));
          } else {
            toast.error(t("myKyc.rejectedToast"));
          }
        }
      } catch {
        // Provider may not have a result yet; keep polling.
      }
    };
    const interval = window.setInterval(() => void poll(), 10000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [verification, qc, t]);

  const approvedProfile = data?.find((p) => p.status === "APPROVED");

  return (
    <div className="member-page bg-transparent min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <div className="flex gap-8">
          <Sidebar />
          <div className="flex-1 min-w-0">
            <div className="mb-6">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-950 tracking-tight">
                {t("myKyc.title")}
              </h1>
            </div>

            {loading ? (
              <div className="bg-white rounded-2xl border border-gray-400 shadow-xs p-16 flex justify-center">
                <Loader2 className="animate-spin text-brand" size={32} />
              </div>
            ) : data && data.length > 0 ? (
              <div className="space-y-4">
                {approvedProfile && (
                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50 shadow-xs p-6 sm:p-7">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl text-emerald-600 flex items-center justify-center shrink-0">
                        <CheckCircle2 size={20} />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-emerald-950">
                          {t("myKyc.verifiedTitle")}
                        </h3>
                        <p className="text-xs sm:text-sm text-emerald-800 mt-0.5">
                          {t("myKyc.verifiedDescription")}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {data.map((profile) => {
                  const config = getKycStatus(profile.status);
                  const Icon = KYC_STATUS_ICON[profile.status];
                  const documentType = DOC_TYPES.find(
                    (item) => item.value === profile.docType,
                  );
                  const canVerify = profile.status !== "APPROVED";
                  const verifyLabel =
                    profile.status === "REJECTED"
                      ? t("myKyc.retryVerification")
                      : profile.providerApplicantId
                        ? t("myKyc.continueVerification")
                        : t("myKyc.startVerification");

                  return (
                    <div
                      key={profile.kycId}
                      className="bg-white rounded-2xl border border-gray-400 shadow-xs p-6 sm:p-7"
                    >
                      <div className="flex items-center justify-between mb-5 border-b border-gray-100 pb-4">
                        <div className="flex items-center gap-3.5">
                          <div className="w-10 h-10 rounded-xl text-brand flex items-center justify-center shrink-0">
                            <Icon size={20} />
                          </div>
                          <h3 className="text-base font-bold text-gray-950">
                            {documentType
                              ? t(documentType.labelKey)
                              : profile.docType}
                          </h3>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${KYC_STATUS_BADGE[profile.status]}`}
                        >
                          {profile.status === "APPROVED" && <Check size={12} />}
                          {t(config.labelKey)}
                        </span>
                      </div>

                      <div className="space-y-2 text-sm">
                        {profile.provider && (
                          <div className="flex justify-between">
                            <span className="text-gray-500">
                              {t("myKyc.provider")}
                            </span>
                            <span className="text-gray-900 capitalize">
                              {profile.provider}
                            </span>
                          </div>
                        )}
                        {profile.submittedAt && (
                          <div className="flex justify-between">
                            <span className="text-gray-500">
                              {t("myKyc.submittedAt")}
                            </span>
                            <span className="text-gray-900">
                              {formatDateTime(profile.submittedAt, locale)}
                            </span>
                          </div>
                        )}
                        {profile.approvedAt && (
                          <div className="flex justify-between">
                            <span className="text-gray-500">
                              {t("myKyc.approvedAt")}
                            </span>
                            <span className="text-gray-900">
                              {formatDateTime(profile.approvedAt, locale)}
                            </span>
                          </div>
                        )}
                        {profile.rejectReason && (
                          <div className="mt-3 p-3 bg-red-50 rounded-xs">
                            <p className="text-xs font-medium text-red-900">
                              {t("myKyc.rejectReason")}
                            </p>
                            <p className="text-xs text-red-700 mt-1">
                              {profile.rejectReason}
                            </p>
                          </div>
                        )}
                        {profile.reviewNote && (
                          <div className="mt-3 p-3 bg-gray-50 rounded-xs">
                            <p className="text-xs font-medium text-gray-900">
                              {t("myKyc.reviewNote")}
                            </p>
                            <p className="text-xs text-gray-700 mt-1">
                              {profile.reviewNote}
                            </p>
                          </div>
                        )}
                      </div>

                      {canVerify && (
                        <div className="mt-4 flex flex-wrap gap-3 border-t border-gray-100 pt-4">
                          <Button
                            size="sm"
                            onClick={() => handleStartVerification(profile)}
                            loading={starting}
                          >
                            {verifyLabel}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-gray-400 shadow-xs p-12 text-center">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full mb-4">
                  <ShieldCheck className="text-brand" size={28} />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  {t("myKyc.emptyTitle")}
                </h3>
                <p className="text-sm text-gray-500 mb-6">
                  {t("myKyc.emptyDescription")}
                </p>
                <Button
                  onClick={() => handleStartVerification()}
                  loading={starting}
                >
                  {t("myKyc.startVerification")}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {verification && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 sm:p-6">
          <div className="flex h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-gray-300 px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-gray-950">
                  {t("myKyc.verificationTitle")}
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  {t("myKyc.verificationHint")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCloseVerification()}
                aria-label={t("common.close")}
                className="shrink-0 cursor-pointer rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>
            <iframe
              src={verification.url}
              title={t("myKyc.verificationTitle")}
              allow="camera; microphone; fullscreen; autoplay; clipboard-write"
              allowFullScreen
              className="min-h-0 flex-1 border-0 bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function KycPage() {
  return (
    <AuthGuard>
      <KycInner />
    </AuthGuard>
  );
}
