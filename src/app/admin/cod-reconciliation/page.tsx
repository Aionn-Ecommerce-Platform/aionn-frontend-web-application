"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coins,
  Eye,
  Loader2,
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
import { merchantService } from "@/lib/services";
import {
  adminCodReconciliationService,
  type CodReconciliation,
  type CodReconciliationStatus,
} from "@/lib/services/payout.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatCurrency, formatDateTime } from "@/shared/lib/utils";

const STATUSES: CodReconciliationStatus[] = ["PENDING", "REMITTED", "MISMATCH"];

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function statusVariant(status: CodReconciliationStatus) {
  if (status === "REMITTED") return "success";
  if (status === "MISMATCH") return "danger";
  return "warning";
}

function statusLabelKey(status: CodReconciliationStatus) {
  if (status === "REMITTED") return "adminCod.statusRemitted";
  if (status === "MISMATCH") return "adminCod.statusMismatch";
  return "adminCod.statusPending";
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

function AdminCodInner() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<
    "" | CodReconciliationStatus
  >("");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search.trim(), 300);
  const [detailRow, setDetailRow] = useState<CodReconciliation | null>(null);
  const [collected, setCollected] = useState("");
  const [carrierFee, setCarrierFee] = useState("");
  const [remittanceRef, setRemittanceRef] = useState("");
  const [note, setNote] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      "admin-cod-reconciliations",
      statusFilter,
      debouncedSearch,
      page,
    ],
    queryFn: () =>
      adminCodReconciliationService.list(
        statusFilter || undefined,
        page - 1,
        pageSize,
        debouncedSearch,
      ),
  });

  const rows = useMemo(() => data?.content ?? [], [data]);
  const totalPages = Math.max(1, data?.totalPages ?? 1);
  const { data: stats } = useQuery({
    queryKey: ["admin-cod-reconciliation-stats"],
    queryFn: () => adminCodReconciliationService.stats(),
  });

  const merchantIds = useMemo(
    () => [...new Set(rows.map((row) => row.merchantId))],
    [rows],
  );
  const { data: storeNames } = useQuery({
    queryKey: ["admin-cod-stores", merchantIds.join(",")],
    queryFn: async () => {
      const merchants = await Promise.all(
        merchantIds.map((id) => merchantService.get(id).catch(() => null)),
      );
      return new Map(
        merchants
          .filter((row): row is NonNullable<typeof row> => row !== null)
          .map((row) => [row.merchantId, row.name]),
      );
    },
    enabled: merchantIds.length > 0,
  });

  const mutation = useMutation({
    mutationFn: () =>
      adminCodReconciliationService.reconcile(detailRow!.codId, {
        collectedAmount: Number(collected),
        carrierFee: carrierFee ? Number(carrierFee) : undefined,
        remittanceRef: remittanceRef.trim() || undefined,
        note: note.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success(t("adminCod.reconcileSuccess"));
      setDetailRow(null);
      setCollected("");
      setCarrierFee("");
      setRemittanceRef("");
      setNote("");
      qc.invalidateQueries({ queryKey: ["admin-cod-reconciliations"] });
      qc.invalidateQueries({ queryKey: ["admin-cod-reconciliation-stats"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  function openDetail(row: CodReconciliation) {
    setDetailRow(row);
    setCollected(String(row.expectedAmount));
    setCarrierFee(row.carrierFee != null ? String(row.carrierFee) : "");
    setRemittanceRef(row.remittanceRef ?? "");
    setNote(row.note ?? "");
  }

  const detailStoreName = detailRow
    ? (storeNames?.get(detailRow.merchantId) ?? detailRow.merchantId)
    : null;
  const detailActionable =
    detailRow !== null && detailRow.status !== "REMITTED";

  return (
    <div className="min-h-screen">
      <AdminHeader icon={Coins} title={t("adminCod.title")} />

      <AdminStats
        stats={[
          {
            label: t("adminCod.statsTotal"),
            value: stats?.total ?? 0,
            icon: Coins,
          },
          {
            label: t("adminCod.statusPending"),
            value: stats?.pending ?? 0,
            icon: Clock,
            iconClass: "text-amber-300",
          },
          {
            label: t("adminCod.statusRemitted"),
            value: stats?.remitted ?? 0,
            icon: CheckCircle2,
            iconClass: "text-emerald-300",
          },
          {
            label: t("adminCod.statusMismatch"),
            value: stats?.mismatch ?? 0,
            icon: AlertTriangle,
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
            placeholder={t("adminCod.searchPlaceholder")}
            ariaLabel={t("adminCod.searchPlaceholder")}
            fullWidth
          />
        </div>
        <FilterDropdown
          label={t("common.status")}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value as "" | CodReconciliationStatus);
            setPage(1);
          }}
          options={[
            { value: "", label: t("adminCod.statusAll") },
            ...STATUSES.map((status) => ({
              value: status,
              label: t(statusLabelKey(status)),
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
      ) : rows.length === 0 ? (
        <AdminEmpty
          icon={Coins}
          title={
            (stats?.total ?? 0) === 0
              ? t("adminCod.empty")
              : t("common.noResults")
          }
          description={t("adminCod.description")}
        />
      ) : (
        <>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>{t("adminCod.order")}</th>
                <th className={centerTh}>{t("adminCod.store")}</th>
                <th className={centerTh}>{t("adminCod.expected")}</th>
                <th className={centerTh}>{t("common.status")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const storeName =
                  storeNames?.get(row.merchantId) ?? row.merchantId;
                return (
                  <tr key={row.codId} className={adminRow}>
                    <td className={`${adminTd} text-center`}>
                      <p className="mx-auto max-w-[190px] truncate text-sm font-semibold text-white">
                        {row.orderId}
                      </p>
                      {row.trackingCode && (
                        <p className="mx-auto max-w-[190px] truncate text-xs text-slate-400">
                          {t("adminCod.tracking")}: {row.trackingCode}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDateTime(row.createdAt, locale)}
                      </p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <p className="mx-auto max-w-[180px] truncate text-sm font-medium text-white">
                        {storeName}
                      </p>
                    </td>
                    <td className={`${adminTd} whitespace-nowrap text-center`}>
                      <p className="text-sm font-semibold text-white">
                        {formatCurrency(
                          row.expectedAmount,
                          row.currency,
                          locale,
                        )}
                      </p>
                      {row.collectedAmount != null && (
                        <p className="mt-0.5 text-xs text-slate-400">
                          {t("adminCod.collected")}:{" "}
                          {formatCurrency(
                            row.collectedAmount,
                            row.currency,
                            locale,
                          )}
                        </p>
                      )}
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <AdminPill tone={statusVariant(row.status)}>
                        {t(statusLabelKey(row.status))}
                      </AdminPill>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <RowActionButton
                        icon={Eye}
                        label={t("common.view")}
                        onClick={() => openDetail(row)}
                      />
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

      {detailRow && (
        <Modal
          isOpen
          onClose={() => setDetailRow(null)}
          title={t("adminCod.modalTitle")}
          size="2xl"
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-gray-400 bg-gray-50 p-4">
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  {detailStoreName ?? "—"}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {detailRow.orderId}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {formatDateTime(detailRow.createdAt, locale)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold text-gray-900">
                  {formatCurrency(
                    detailRow.expectedAmount,
                    detailRow.currency,
                    locale,
                  )}
                </p>
                <AdminPill
                  tone={statusVariant(detailRow.status)}
                  className="mt-1"
                >
                  {t(statusLabelKey(detailRow.status))}
                </AdminPill>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <DetailItem label={t("adminCod.order")}>
                {detailRow.orderId}
              </DetailItem>
              <DetailItem label={t("adminCod.store")}>
                {detailStoreName ?? "—"}
              </DetailItem>
              <DetailItem label={t("adminCod.tracking")}>
                {detailRow.trackingCode ?? "—"}
              </DetailItem>
              <DetailItem label={t("common.date")}>
                {formatDateTime(detailRow.createdAt, locale)}
              </DetailItem>
              <DetailItem label={t("adminCod.expected")}>
                {formatCurrency(
                  detailRow.expectedAmount,
                  detailRow.currency,
                  locale,
                )}
              </DetailItem>
              <DetailItem label={t("adminCod.collected")}>
                {detailRow.collectedAmount != null
                  ? formatCurrency(
                      detailRow.collectedAmount,
                      detailRow.currency,
                      locale,
                    )
                  : "—"}
              </DetailItem>
              <DetailItem label={t("adminCod.feeLabel")}>
                {detailRow.carrierFee != null
                  ? formatCurrency(
                      detailRow.carrierFee,
                      detailRow.currency,
                      locale,
                    )
                  : "—"}
              </DetailItem>
              <DetailItem label={t("adminCod.netAmount")}>
                {detailRow.netAmount != null
                  ? formatCurrency(
                      detailRow.netAmount,
                      detailRow.currency,
                      locale,
                    )
                  : "—"}
              </DetailItem>
              {detailRow.remittedAt && (
                <DetailItem label={t("adminCod.remittedAt")}>
                  {formatDateTime(detailRow.remittedAt, locale)}
                </DetailItem>
              )}
              {detailRow.remittanceRef && (
                <DetailItem label={t("adminCod.remittanceRef")}>
                  {detailRow.remittanceRef}
                </DetailItem>
              )}
              {detailRow.note && (
                <DetailItem label={t("adminCod.noteLabel")}>
                  {detailRow.note}
                </DetailItem>
              )}
            </div>

            {detailActionable && (
              <div className="space-y-3 rounded-xl border border-gray-300 p-4">
                <p className="text-sm font-semibold text-gray-900">
                  {t("adminCod.reconcileAction")}
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label={t("adminCod.collectedLabel")}
                    type="number"
                    min="0"
                    value={collected}
                    onChange={(e) => setCollected(e.target.value)}
                  />
                  <Input
                    label={t("adminCod.feeLabel")}
                    type="number"
                    min="0"
                    value={carrierFee}
                    onChange={(e) => setCarrierFee(e.target.value)}
                  />
                  <Input
                    label={t("adminCod.remittanceRefLabel")}
                    value={remittanceRef}
                    onChange={(e) => setRemittanceRef(e.target.value)}
                  />
                  <Input
                    label={t("adminCod.noteLabel")}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              </div>
            )}

            {detailActionable && (
              <div className="flex flex-wrap justify-end gap-2 border-t border-gray-400 pt-4">
                <Button
                  size="admin"
                  variant="success"
                  loading={mutation.isPending}
                  disabled={!collected || Number(collected) < 0}
                  onClick={() => mutation.mutate()}
                >
                  {t("adminCod.confirm")}
                </Button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function AdminCodReconciliationPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN"]}>
      <AdminCodInner />
    </AuthGuard>
  );
}
