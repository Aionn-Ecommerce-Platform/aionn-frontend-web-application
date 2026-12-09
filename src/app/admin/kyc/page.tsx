"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Loader2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
} from "lucide-react";
import { Badge, FilterDropdown, Modal, RowActionButton } from "@/shared/ui";
import {
  AdminEmpty,
  AdminHeader,
  AdminPill,
  AdminSearch,
  AdminStats,
  AdminTable,
  adminRow,
  adminTd,
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import { useDebounce, useTranslation } from "@/hooks";
import { adminKycService, adminUserService } from "@/lib/services";
import { getKycStatus } from "@/lib/domain/status/kyc";
import { formatDateTime, cn } from "@/shared/lib/utils";
import type { KycProfile, KycStatus } from "@/types";

const STATUS_TABS: KycStatus[] = [
  "SUBMITTED",
  "IN_REVIEW",
  "APPROVED",
  "REJECTED",
];

type KycTab = KycStatus | "ALL";

const DOC_TYPE_OPTIONS = [
  { value: "", labelKey: "common.all" },
  { value: "CCCD", labelKey: "adminKyc.docTypeCccd" },
  { value: "ID_CARD", labelKey: "adminKyc.docTypeIdCard" },
  { value: "CMND", labelKey: "adminKyc.docTypeCmnd" },
  { value: "PASSPORT", labelKey: "adminKyc.docTypePassport" },
  {
    value: "DRIVER_LICENSE",
    labelKey: "adminKyc.docTypeDriverLicense",
  },
  { value: "DOCUMENT", labelKey: "adminKyc.docTypeDocument" },
];

const TONE = {
  default: "neutral",
  info: "info",
  success: "success",
  warning: "warning",
  danger: "danger",
} as const;

const DOC_TONE: Record<string, "purple" | "info" | "neutral"> = {
  CCCD: "purple",
  PASSPORT: "info",
};

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function DetailField({
  label,
  value,
  mono,
  className,
}: {
  label: string;
  value?: string | number | null;
  mono?: boolean;
  className?: string;
}) {
  const text =
    value === null || value === undefined || `${value}`.trim() === ""
      ? "—"
      : `${value}`;
  return (
    <div className={className}>
      <p className="text-gray-500">{label}</p>
      <p className={cn("font-medium text-gray-900", mono && "break-all")}>
        {text}
      </p>
    </div>
  );
}

function AdminKycInner() {
  const { t, locale } = useTranslation();
  const [tab, setTab] = useState<KycTab>("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [docTypeFilter, setDocTypeFilter] = useState("");
  const [selected, setSelected] = useState<KycProfile | null>(null);

  const searchTerm = debouncedSearch.trim() || undefined;

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["admin-kyc", tab, searchTerm],
    queryFn: async (): Promise<KycProfile[]> => {
      if (tab !== "ALL") {
        const result = await adminKycService.listByStatus(tab, searchTerm, 100);
        return result.data ?? [];
      }
      const lists = await Promise.all(
        STATUS_TABS.map((status) =>
          adminKycService.listByStatus(status, searchTerm, 100),
        ),
      );
      return lists
        .flatMap((result) => result.data ?? [])
        .sort((a, b) =>
          (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""),
        );
    },
  });
  const visibleItems = docTypeFilter
    ? items.filter((item) => item.docType === docTypeFilter)
    : items;

  const userIds = [...new Set(items.map((item) => item.userId))];
  const { data: userProfiles } = useQuery({
    queryKey: ["admin-kyc-users", userIds.join(",")],
    queryFn: async () => {
      const rows = await Promise.all(
        userIds.map((id) => adminUserService.get(id).catch(() => null)),
      );
      return new Map(
        rows
          .filter((row): row is NonNullable<typeof row> => row !== null)
          .map((row) => [row.userId, row]),
      );
    },
    enabled: userIds.length > 0,
  });

  const { data: counts } = useQuery({
    queryKey: ["admin-kyc-counts"],
    queryFn: async () => {
      const lists = await Promise.all(
        STATUS_TABS.map((status) =>
          adminKycService.listByStatus(status, undefined, 100),
        ),
      );
      return STATUS_TABS.reduce<Record<string, number>>(
        (acc, status, index) => {
          acc[status] = lists[index]?.data?.length ?? 0;
          return acc;
        },
        {},
      );
    },
  });

  return (
    <div className="min-h-screen">
      <AdminHeader icon={ShieldCheck} title={t("adminKyc.title")} />

      <AdminStats
        stats={[
          {
            label: t("adminConsole.stats.total"),
            value: STATUS_TABS.reduce(
              (sum, status) => sum + (counts?.[status] ?? 0),
              0,
            ),
            icon: ShieldCheck,
          },
          {
            label: t("adminConsole.stats.pending"),
            value: (counts?.SUBMITTED ?? 0) + (counts?.IN_REVIEW ?? 0),
            icon: Clock,
            iconClass: "text-amber-300",
          },
          {
            label: t("adminConsole.stats.approved"),
            value: counts?.APPROVED ?? 0,
            icon: CheckCircle2,
            iconClass: "text-emerald-300",
          },
          {
            label: t("adminConsole.stats.rejected"),
            value: counts?.REJECTED ?? 0,
            icon: XCircle,
            iconClass: "text-rose-300",
          },
        ]}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-64 flex-1">
          <AdminSearch
            value={search}
            onChange={setSearch}
            placeholder={t("adminKyc.searchPlaceholder")}
            fullWidth
          />
        </div>
        <FilterDropdown
          label={t("common.status")}
          value={tab}
          onChange={(value) => setTab(value as KycTab)}
          options={[
            { value: "ALL", label: t("common.all") },
            ...STATUS_TABS.map((status) => ({
              value: status,
              label: t(getKycStatus(status).labelKey),
            })),
          ]}
        />
        <FilterDropdown
          label={t("adminKyc.docType")}
          value={docTypeFilter}
          onChange={setDocTypeFilter}
          options={DOC_TYPE_OPTIONS.map((type) => ({
            value: type.value,
            label: t(type.labelKey),
          }))}
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : visibleItems.length === 0 ? (
        <AdminEmpty
          icon={ShieldCheck}
          title={t("adminKyc.emptyTitle")}
          description={t("adminKyc.emptyDescription")}
        />
      ) : (
        <AdminTable>
          <thead>
            <tr className="border-b border-slate-500/60 bg-white/[0.03]">
              <th className={centerTh}>{t("adminUsers.user")}</th>
              <th className={centerTh}>{t("adminKyc.docType")}</th>
              <th className={centerTh}>{t("common.status")}</th>
              <th className={centerTh}>{t("adminKyc.submittedLabel")}</th>
              <th className={centerTh}>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {visibleItems.map((kyc) => {
              const config = getKycStatus(kyc.status);
              const profile = userProfiles?.get(kyc.userId);
              return (
                <tr key={kyc.kycId} className={adminRow}>
                  <td className={`${adminTd} text-center`}>
                    <p className="text-sm font-semibold text-white">
                      {profile?.displayName ?? profile?.username ?? kyc.userId}
                    </p>
                    {profile?.email && (
                      <p className="text-xs text-slate-400">{profile.email}</p>
                    )}
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <AdminPill tone={DOC_TONE[kyc.docType ?? ""] ?? "neutral"}>
                      {kyc.docType ?? "-"}
                    </AdminPill>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <AdminPill tone={TONE[config.variant]}>
                      {t(config.labelKey)}
                    </AdminPill>
                  </td>
                  <td className={`${adminTd} whitespace-nowrap text-center`}>
                    {kyc.submittedAt
                      ? formatDateTime(kyc.submittedAt, locale)
                      : "—"}
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <RowActionButton
                      icon={Eye}
                      label={t("common.view")}
                      onClick={() => setSelected(kyc)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </AdminTable>
      )}

      {selected !== null && (
        <Modal
          isOpen
          onClose={() => setSelected(null)}
          title={t("adminKyc.title")}
          size="full"
        >
          {selected && (
            <div className="max-h-[80vh] space-y-6 overflow-y-auto pr-2">
              <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-gray-500">{t("adminUsers.user")}</p>
                  <p className="font-medium text-gray-900">
                    {userProfiles?.get(selected.userId)?.displayName ??
                      userProfiles?.get(selected.userId)?.username ??
                      selected.userId}
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">Email</p>
                  <p className="break-all font-medium text-gray-900">
                    {userProfiles?.get(selected.userId)?.email ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">{t("common.phone")}</p>
                  <p className="font-medium text-gray-900">
                    {userProfiles?.get(selected.userId)?.phone ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">{t("adminKyc.docType")}</p>
                  <p className="font-medium text-gray-900">
                    {selected.docType ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">
                    {t("adminKyc.submittedLabel")}
                  </p>
                  <p className="font-medium text-gray-900">
                    {selected.submittedAt
                      ? formatDateTime(selected.submittedAt, locale)
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">{t("common.status")}</p>
                  <Badge
                    variant={getKycStatus(selected.status).variant}
                    className="!mt-1 !rounded-full !px-3 !py-1 !text-xs"
                  >
                    {t(getKycStatus(selected.status).labelKey)}
                  </Badge>
                </div>
                <div>
                  <p className="text-gray-500">
                    {t("adminKyc.approvedAtLabel")}
                  </p>
                  <p className="font-medium text-gray-900">
                    {selected.approvedAt
                      ? formatDateTime(selected.approvedAt, locale)
                      : "—"}
                  </p>
                </div>
              </div>

              <div className="border-t border-gray-300 pt-4">
                <h3 className="mb-2 font-semibold text-gray-900">
                  {t("adminKyc.providerReconciliation")}
                </h3>
                <div className="grid gap-3 rounded-md bg-gray-200 p-4 text-sm sm:grid-cols-2">
                  <DetailField
                    label={t("adminKyc.provider")}
                    value={selected.provider}
                  />
                  <DetailField
                    label={t("adminKyc.providerReference")}
                    value={selected.providerApplicantId}
                    mono
                  />
                  <DetailField
                    label={t("adminKyc.providerStatus")}
                    value={selected.providerReviewStatus}
                  />
                  <DetailField
                    label={t("adminKyc.faceMatchScore")}
                    value={
                      selected.providerFaceMatchScore != null
                        ? `${selected.providerFaceMatchScore}%`
                        : null
                    }
                  />
                  <DetailField
                    label={t("adminKyc.declinedCodes")}
                    value={selected.providerDeclinedCodes}
                    mono
                    className="sm:col-span-2"
                  />
                </div>
              </div>

              {(selected.reviewNote || selected.rejectReason) && (
                <div className="border-t border-gray-300 pt-4">
                  <h3 className="mb-2 font-semibold text-gray-900">
                    {t("common.info")}
                  </h3>
                  <div className="space-y-2 rounded-md bg-gray-200 p-4 text-sm">
                    {selected.reviewNote && (
                      <div className="flex justify-between gap-4">
                        <span className="text-gray-500">
                          {t("adminKyc.noteDescription")}
                        </span>
                        <span className="text-right text-gray-900">
                          {selected.reviewNote}
                        </span>
                      </div>
                    )}
                    {selected.rejectReason && (
                      <div className="flex justify-between gap-4">
                        <span className="text-gray-500">
                          {t("adminKyc.rejectTitle")}
                        </span>
                        <span className="text-right text-rose-600">
                          {selected.rejectReason}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

export default function AdminKycPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminKycInner />
    </AuthGuard>
  );
}
