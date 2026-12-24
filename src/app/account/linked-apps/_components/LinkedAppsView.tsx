"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Link2, Loader2, Unlink } from "lucide-react";
import toast from "react-hot-toast";
import { Button, EmptyState, Modal } from "@/shared/ui";
import AuthGuard from "@/components/auth/AuthGuard";
import MemberPageLayout from "@/components/layout/MemberPageLayout";
import {
  isOAuthLink,
  linkDisplayName,
  scopeLabelKey,
  ucpIdentityService,
  type UcpIdentityLink,
} from "@/lib/services/ucp-identity.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatDateTime } from "@/shared/lib/utils";
import { useTranslation } from "@/hooks";

const QUERY_KEY = ["ucp-identity-links"];

function LinkedAppsInner() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [revoking, setRevoking] = useState<UcpIdentityLink | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => ucpIdentityService.listLinks(),
  });

  // Active links first, newest first within each group.
  const links = [...(data ?? [])].sort((a, b) => {
    if ((a.status === "ACTIVE") !== (b.status === "ACTIVE")) {
      return a.status === "ACTIVE" ? -1 : 1;
    }
    return (b.linkedAt ?? "").localeCompare(a.linkedAt ?? "");
  });

  const revokeMutation = useMutation({
    mutationFn: (link: UcpIdentityLink) => ucpIdentityService.revokeLink(link),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(t("linkedApps.revokeSuccess"));
      setRevoking(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <MemberPageLayout contentClassName="flex-1 min-w-0 max-w-4xl">
      <div>
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-950 tracking-tight">
            {t("linkedApps.title")}
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            {t("linkedApps.description")}
          </p>
        </div>

        {isLoading ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="animate-spin text-brand" size={32} />
          </div>
        ) : isError ? (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-sm text-red-800">
            {getErrorMessage(error)}
          </div>
        ) : links.length === 0 ? (
          <EmptyState
            icon={Link2}
            title={t("linkedApps.emptyTitle")}
            description={t("linkedApps.emptyDescription")}
          />
        ) : (
          <div className="space-y-3">
            {links.map((link) => {
              const active = link.status === "ACTIVE";
              return (
                <div
                  key={link.linkId}
                  className="rounded-2xl border border-gray-300 bg-white p-4 sm:p-5 shadow-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-gray-950">
                          {linkDisplayName(link)}
                        </p>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            active
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                              : "border-rose-300 bg-rose-50 text-rose-700"
                          }`}
                        >
                          {active
                            ? t("linkedApps.statusActive")
                            : t("linkedApps.statusRevoked")}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-gray-300 bg-gray-50 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                          {isOAuthLink(link)
                            ? t("linkedApps.typeOAuth")
                            : t("linkedApps.typeDirect")}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        {t("linkedApps.linkedAt", {
                          date: formatDateTime(link.linkedAt, locale),
                        })}
                        {!active && link.expiresAt
                          ? ` · ${t("linkedApps.revokedAt", {
                              date: formatDateTime(link.expiresAt, locale),
                            })}`
                          : ""}
                      </p>
                      {link.scopes.length > 0 && (
                        <ul className="mt-3 space-y-1">
                          {link.scopes.map((scope) => {
                            const key = scopeLabelKey(scope);
                            return (
                              <li
                                key={scope}
                                className="text-sm text-gray-700 flex items-start gap-2"
                              >
                                <span className="mt-2 h-1.5 w-1.5 rounded-full bg-gray-400 shrink-0" />
                                <span>{key ? t(key) : scope}</span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                    {active && (
                      <Button
                        variant="outline"
                        onClick={() => setRevoking(link)}
                        className="shrink-0 border-red-300 text-red-700 hover:bg-red-50"
                      >
                        <Unlink size={15} className="mr-1.5" />
                        {t("linkedApps.revoke")}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        isOpen={revoking !== null}
        onClose={() => setRevoking(null)}
        title={t("linkedApps.revokeTitle")}
      >
        <div className="space-y-4">
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-800 flex items-start gap-2">
            <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
            <p>
              {t("linkedApps.revokeWarning", {
                name: revoking ? linkDisplayName(revoking) : "",
              })}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setRevoking(null)}
              disabled={revokeMutation.isPending}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={() => revoking && revokeMutation.mutate(revoking)}
              loading={revokeMutation.isPending}
              className="bg-red-600 hover:bg-red-700"
            >
              {t("linkedApps.revokeConfirm")}
            </Button>
          </div>
        </div>
      </Modal>
    </MemberPageLayout>
  );
}

export default function AccountLinkedAppsPage() {
  return (
    <AuthGuard requiredRoles={["BUYER"]}>
      <LinkedAppsInner />
    </AuthGuard>
  );
}
