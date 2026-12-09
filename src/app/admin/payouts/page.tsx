"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Wallet,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCcw,
  Eye,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  Button,
  FilterDropdown,
  Input,
  Modal,
  Pagination,
  RowActionButton,
} from "@/shared/ui";
import {
  AdminEmpty,
  AdminHeader,
  AdminPill,
  AdminSearch,
  AdminStats,
  AdminTable,
  adminRow,
  adminTd,
  adminOutlineClass,
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import { useDebounce, useTranslation } from "@/hooks";
import {
  adminPayoutService,
  type MerchantPayout,
  type PayoutStatus,
} from "@/lib/services/payout.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { merchantService } from "@/lib/services";
import { getPayoutStatus } from "@/lib/domain/status/payout";
import { formatCurrency, formatDateTime } from "@/shared/lib/utils";

const TABS: PayoutStatus[] = ["PENDING", "PROCESSING", "COMPLETED", "FAILED"];

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function payoutTone(status: PayoutStatus) {
  const variant = getPayoutStatus(status).variant;
  return variant === "default" ? "neutral" : variant;
}

function DetailItem({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-gray-500">{label}</p>
      <div className="font-medium text-gray-900">{children}</div>
    </div>
  );
}

function AdminPayoutsInner() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"" | PayoutStatus>("");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search.trim(), 300);
  const [detailPayout, setDetailPayout] = useState<MerchantPayout | null>(null);
  const [completeTarget, setCompleteTarget] = useState<MerchantPayout | null>(
    null,
  );
  const [externalRef, setExternalRef] = useState("");
  const [failTarget, setFailTarget] = useState<MerchantPayout | null>(null);
  const [failReason, setFailReason] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-payouts", statusFilter, debouncedSearch, page],
    queryFn: () =>
      adminPayoutService.list(
        statusFilter || undefined,
        page - 1,
        pageSize,
        debouncedSearch,
      ),
  });
  const payouts = useMemo(() => data?.content ?? [], [data]);
  const totalPages = Math.max(1, data?.totalPages ?? 1);
  const { data: stats } = useQuery({
    queryKey: ["admin-payouts-stats"],
    queryFn: () => adminPayoutService.stats(),
  });

  const merchantIds = useMemo(
    () => [...new Set(payouts.map((item) => item.merchantId))],
    [payouts],
  );
  const { data: storeNames } = useQuery({
    queryKey: ["admin-payout-stores", merchantIds.join(",")],
    queryFn: async () => {
      const rows = await Promise.all(
        merchantIds.map((id) => merchantService.get(id).catch(() => null)),
      );
      return new Map(
        rows
          .filter((row): row is NonNullable<typeof row> => row !== null)
          .map((row) => [row.merchantId, row.name]),
      );
    },
    enabled: merchantIds.length > 0,
  });

  const completeMutation = useMutation({
    mutationFn: ({ id, ref }: { id: string; ref: string }) =>
      adminPayoutService.complete(id, ref),
    onSuccess: () => {
      toast.success(t("adminPayouts.completedToast"));
      setCompleteTarget(null);
      setExternalRef("");
      qc.invalidateQueries({ queryKey: ["admin-payouts"] });
      qc.invalidateQueries({ queryKey: ["admin-payouts-stats"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const failMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminPayoutService.fail(id, reason),
    onSuccess: () => {
      toast.success(t("adminPayouts.failedToast"));
      setFailTarget(null);
      setFailReason("");
      qc.invalidateQueries({ queryKey: ["admin-payouts"] });
      qc.invalidateQueries({ queryKey: ["admin-payouts-stats"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const detailStoreName = detailPayout
    ? storeNames?.get(detailPayout.merchantId)
    : undefined;
  const detailCanAct =
    detailPayout?.status === "PENDING" || detailPayout?.status === "PROCESSING";

  return (
    <div className="min-h-screen">
      <AdminHeader icon={Wallet} title={t("adminPayouts.title")} />

      <AdminStats
        columns="lg:grid-cols-5"
        stats={[
          {
            label: t("adminConsole.stats.total"),
            value: stats?.total ?? 0,
            icon: Wallet,
            iconClass: "text-purple-300",
          },
          {
            label: t(getPayoutStatus("PENDING").labelKey),
            value: stats?.pending ?? 0,
            icon: Clock,
            iconClass: "text-amber-300",
          },
          {
            label: t(getPayoutStatus("PROCESSING").labelKey),
            value: stats?.processing ?? 0,
            icon: RefreshCcw,
            iconClass: "text-sky-300",
          },
          {
            label: t(getPayoutStatus("COMPLETED").labelKey),
            value: stats?.completed ?? 0,
            icon: CheckCircle2,
            iconClass: "text-emerald-300",
          },
          {
            label: t(getPayoutStatus("FAILED").labelKey),
            value: stats?.failed ?? 0,
            icon: XCircle,
            iconClass: "text-rose-300",
          },
        ]}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-64 flex-1">
          <AdminSearch
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder={t("adminPayouts.searchPlaceholder")}
            fullWidth
          />
        </div>
        <FilterDropdown
          label={t("common.status")}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value as "" | PayoutStatus);
            setPage(1);
          }}
          options={[
            { value: "", label: t("common.all") },
            ...TABS.map((status) => ({
              value: status,
              label: t(getPayoutStatus(status).labelKey),
            })),
          ]}
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : isError ? (
        <AdminEmpty
          icon={AlertCircle}
          title={t("common.error")}
          description={getErrorMessage(error)}
          action={
            <Button
              size="admin"
              variant="outline"
              className={adminOutlineClass}
              onClick={() => void refetch()}
            >
              {t("common.tryAgain")}
            </Button>
          }
        />
      ) : payouts.length === 0 ? (
        <AdminEmpty
          icon={Wallet}
          title={t("adminPayouts.empty", {
            status: statusFilter
              ? t(getPayoutStatus(statusFilter).labelKey)
              : t("common.all"),
          })}
          description={t("adminPayouts.emptyDescription")}
        />
      ) : (
        <>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>{t("adminPayouts.payoutColumn")}</th>
                <th className={centerTh}>{t("adminPayouts.storeColumn")}</th>
                <th className={centerTh}>{t("adminPayouts.bankColumn")}</th>
                <th className={centerTh}>{t("adminPayouts.amountColumn")}</th>
                <th className={centerTh}>{t("common.status")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {payouts.map((payout) => {
                const storeName = storeNames?.get(payout.merchantId);
                return (
                  <tr key={payout.payoutId} className={adminRow}>
                    <td className={`${adminTd} text-center`}>
                      <p
                        className="mx-auto max-w-[180px] truncate text-sm font-semibold text-white"
                        title={payout.payoutId}
                      >
                        {payout.payoutId}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatDateTime(payout.requestedAt, locale)}
                      </p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <p className="mx-auto max-w-[170px] truncate text-sm font-medium text-white">
                        {storeName ?? "—"}
                      </p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <p className="text-sm text-slate-200">
                        {payout.bankName ?? "—"}
                      </p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <p className="whitespace-nowrap font-semibold text-white">
                        {formatCurrency(payout.amount, payout.currency, locale)}
                      </p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <AdminPill tone={payoutTone(payout.status)}>
                        {t(getPayoutStatus(payout.status).labelKey)}
                      </AdminPill>
                      {payout.failureReason && (
                        <p
                          className="mx-auto mt-1 max-w-[180px] truncate text-xs text-rose-300"
                          title={payout.failureReason}
                        >
                          {t("adminPayouts.failureReason", {
                            reason: payout.failureReason,
                          })}
                        </p>
                      )}
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <div className="flex items-center justify-center gap-1">
                        <RowActionButton
                          icon={Eye}
                          label={t("common.view")}
                          onClick={() => setDetailPayout(payout)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </AdminTable>
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      {detailPayout && (
        <Modal
          isOpen
          onClose={() => setDetailPayout(null)}
          title={t("adminPayouts.detailTitle")}
          size="2xl"
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-gray-400 bg-gray-50 p-4">
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  {detailStoreName ?? "—"}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {formatDateTime(detailPayout.requestedAt, locale)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold text-gray-900">
                  {formatCurrency(
                    detailPayout.amount,
                    detailPayout.currency,
                    locale,
                  )}
                </p>
                <AdminPill
                  tone={payoutTone(detailPayout.status)}
                  className="mt-1"
                >
                  {t(getPayoutStatus(detailPayout.status).labelKey)}
                </AdminPill>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <DetailItem label={t("adminPayouts.detailPayoutId")}>
                <span className="break-all">{detailPayout.payoutId}</span>
              </DetailItem>
              <DetailItem label={t("adminPayouts.detailRequestedAt")}>
                {formatDateTime(detailPayout.requestedAt, locale)}
              </DetailItem>
              <DetailItem label={t("adminPayouts.detailBank")}>
                {detailPayout.bankName ?? "—"}
              </DetailItem>
              <DetailItem label={t("adminPayouts.detailAccountNo")}>
                {detailPayout.bankAccountNo ?? "—"}
              </DetailItem>
              <DetailItem label={t("adminPayouts.detailAccountName")}>
                {detailPayout.bankAccountName ?? "—"}
              </DetailItem>
              {detailPayout.externalRef && (
                <DetailItem label={t("adminPayouts.detailExternalRef")}>
                  {detailPayout.externalRef}
                </DetailItem>
              )}
              {detailPayout.completedAt && (
                <DetailItem label={t("adminPayouts.detailCompletedAt")}>
                  {formatDateTime(detailPayout.completedAt, locale)}
                </DetailItem>
              )}
              {detailPayout.failedAt && (
                <DetailItem label={t("adminPayouts.detailFailedAt")}>
                  {formatDateTime(detailPayout.failedAt, locale)}
                </DetailItem>
              )}
              {detailPayout.note && (
                <DetailItem label={t("adminPayouts.detailNote")}>
                  {detailPayout.note}
                </DetailItem>
              )}
            </div>

            {detailPayout.failureReason && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-700">
                <p className="font-medium">
                  {t("adminPayouts.detailFailureReason")}
                </p>
                <p className="mt-0.5">{detailPayout.failureReason}</p>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-400 pt-4">
              {detailCanAct && (
                <>
                  <Button
                    size="admin"
                    variant="danger"
                    onClick={() => {
                      setFailTarget(detailPayout);
                      setDetailPayout(null);
                    }}
                  >
                    {t("adminPayouts.reject")}
                  </Button>
                  <Button
                    size="admin"
                    variant="success"
                    onClick={() => {
                      setCompleteTarget(detailPayout);
                      setDetailPayout(null);
                    }}
                  >
                    {t("adminPayouts.complete")}
                  </Button>
                </>
              )}
            </div>
          </div>
        </Modal>
      )}

      <Modal
        isOpen={completeTarget !== null}
        onClose={() => {
          setCompleteTarget(null);
          setExternalRef("");
        }}
        title={t("adminPayouts.completeTitle")}
        size="2xl"
      >
        <div className="space-y-4">
          {completeTarget && (
            <div className="space-y-1 rounded-xl border border-gray-400 bg-gray-50 p-3 text-sm">
              <p>
                <span className="text-gray-500">
                  {t("adminPayouts.amount")}
                </span>{" "}
                <strong>
                  {formatCurrency(
                    completeTarget.amount,
                    completeTarget.currency,
                    locale,
                  )}
                </strong>
              </p>
              <p>
                <span className="text-gray-500">{t("adminPayouts.bank")}</span>{" "}
                {completeTarget.bankName ?? "—"} ·{" "}
                {completeTarget.bankAccountNo ?? "—"}
              </p>
              <p>
                <span className="text-gray-500">
                  {t("adminPayouts.accountName")}
                </span>{" "}
                {completeTarget.bankAccountName ?? "—"}
              </p>
            </div>
          )}
          <Input
            label={t("adminPayouts.bankReference")}
            value={externalRef}
            onChange={(e) => setExternalRef(e.target.value)}
            placeholder="FT24..."
          />
          <div className="flex justify-end gap-2">
            <Button
              size="admin"
              variant="outline"
              onClick={() => {
                setCompleteTarget(null);
                setExternalRef("");
              }}
            >
              {t("adminPayouts.cancel")}
            </Button>
            <Button
              size="admin"
              variant="success"
              loading={completeMutation.isPending}
              disabled={!externalRef.trim()}
              onClick={() =>
                completeTarget &&
                completeMutation.mutate({
                  id: completeTarget.payoutId,
                  ref: externalRef.trim(),
                })
              }
            >
              {t("adminPayouts.confirmComplete")}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={failTarget !== null}
        onClose={() => {
          setFailTarget(null);
          setFailReason("");
        }}
        title={t("adminPayouts.failTitle")}
        size="2xl"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            {t("adminPayouts.failWarning")}
          </div>
          <Input
            label={t("adminPayouts.failureReasonLabel")}
            value={failReason}
            onChange={(e) => setFailReason(e.target.value)}
            placeholder={t("adminPayouts.failureReasonPlaceholder")}
          />
          <div className="flex justify-end gap-2">
            <Button
              size="admin"
              variant="outline"
              onClick={() => {
                setFailTarget(null);
                setFailReason("");
              }}
            >
              {t("adminPayouts.cancel")}
            </Button>
            <Button
              size="admin"
              variant="danger"
              loading={failMutation.isPending}
              disabled={!failReason.trim()}
              onClick={() =>
                failTarget &&
                failMutation.mutate({
                  id: failTarget.payoutId,
                  reason: failReason.trim(),
                })
              }
            >
              {t("adminPayouts.confirmFailure")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminPayoutsPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN"]}>
      <AdminPayoutsInner />
    </AuthGuard>
  );
}
