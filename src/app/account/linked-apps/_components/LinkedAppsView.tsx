"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Unlink } from "lucide-react";
import toast from "react-hot-toast";
import { Button, Modal } from "@/shared/ui";
import {
  linkDisplayName,
  ucpIdentityService,
  type UcpIdentityLink,
} from "@/lib/services/ucp-identity.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatDateTime } from "@/shared/lib/utils";
import { useTranslation } from "@/hooks";

const QUERY_KEY = ["ucp-identity-links"];

/** Linked AI apps section rendered inside the AI agent account page. */
export function LinkedAppsSection() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [revoking, setRevoking] = useState<UcpIdentityLink | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => ucpIdentityService.listLinks(),
  });

  // Like the active sessions list: only live links, newest first.
  const links = (data ?? [])
    .filter((link) => link.status === "ACTIVE")
    .sort((a, b) => (b.linkedAt ?? "").localeCompare(a.linkedAt ?? ""));

  const revokeMutation = useMutation({
    mutationFn: (link: UcpIdentityLink) => ucpIdentityService.revokeLink(link),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(t("linkedApps.revokeSuccess"));
      setRevoking(null);
    },
    onError: (err) => {
      // The server may have applied the revoke even when the response was lost.
      qc.invalidateQueries({ queryKey: QUERY_KEY });
      toast.error(getErrorMessage(err));
    },
  });

  let content: ReactNode;
  if (isLoading) {
    content = (
      <div className="py-8 flex justify-center">
        <Loader2 className="animate-spin text-brand" size={24} />
      </div>
    );
  } else if (isError) {
    content = (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-800">
        {getErrorMessage(error)}
      </div>
    );
  } else if (links.length === 0) {
    content = (
      <p className="text-sm text-gray-500 py-2">{t("linkedApps.emptyTitle")}</p>
    );
  } else {
    content = (
      <div className="divide-y divide-gray-300">
        {links.map((link) => (
          <div
            key={link.linkId}
            className="flex flex-col gap-4 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">
                {linkDisplayName(link)}
              </p>
              <p className="mt-0.5 text-xs text-gray-500">
                {t("linkedApps.linkedAt", {
                  date: formatDateTime(link.linkedAt, locale),
                })}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRevoking(link)}
              className="shrink-0 px-0 py-0 text-xs font-semibold text-red-600 hover:bg-transparent hover:text-red-700 hover:underline"
            >
              <Unlink size={12} className="mr-1" />
              {t("linkedApps.revoke")}
            </Button>
          </div>
        ))}
      </div>
    );
  }

  return (
    <section id="linked-apps" className="mt-12">
      <h2 className="mb-4 text-xl sm:text-2xl font-extrabold text-gray-950 tracking-tight">
        {t("linkedApps.title")}
      </h2>

      <div className="rounded-2xl border border-gray-400 bg-white p-5 sm:p-6 shadow-xs">
        {content}
      </div>

      <Modal
        isOpen={revoking !== null}
        onClose={() => {
          if (!revokeMutation.isPending) setRevoking(null);
        }}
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
    </section>
  );
}
