"use client";

import { useState, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  PackageX,
  Package,
  CheckCircle2,
  XCircle,
  PackageCheck,
  ExternalLink,
  Eye,
  Clock,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  AppImage,
  Button,
  FilterDropdown,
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
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import {
  adminOrderReturnService,
  adminUserService,
  merchantService,
  orderService,
  warehouseService,
} from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatCurrency, formatDateTime } from "@/shared/lib/utils";
import type { OrderReturn, ReturnReasonType, ReturnStatus } from "@/types";
import { useTranslation } from "@/hooks";
import {
  RETURN_REASON_TYPES,
  returnReasonLabelKey,
} from "@/lib/domain/return-reasons";

const TABS: Array<{ key: ReturnStatus; labelKey: string }> = [
  { key: "REQUESTED", labelKey: "statuses.return.REQUESTED" },
  { key: "APPROVED", labelKey: "statuses.return.APPROVED" },
  { key: "ITEM_RECEIVED", labelKey: "statuses.return.ITEM_RECEIVED" },
  { key: "REJECTED", labelKey: "statuses.return.REJECTED" },
];

const STATUS_CFG: Record<
  ReturnStatus,
  {
    labelKey: string;
    variant: "default" | "info" | "success" | "warning" | "danger";
  }
> = {
  REQUESTED: { labelKey: "statuses.return.REQUESTED", variant: "warning" },
  APPROVED: { labelKey: "statuses.return.APPROVED", variant: "info" },
  ITEM_RECEIVED: {
    labelKey: "statuses.return.ITEM_RECEIVED",
    variant: "success",
  },
  REJECTED: { labelKey: "statuses.return.REJECTED", variant: "danger" },
  REFUNDED: { labelKey: "statuses.return.REFUNDED", variant: "success" },
  CANCELLED: { labelKey: "statuses.return.CANCELLED", variant: "default" },
};

const TONE = {
  default: "neutral",
  info: "info",
  success: "success",
  warning: "warning",
  danger: "danger",
} as const;

const REFUND_TONE: Record<
  string,
  "neutral" | "warning" | "success" | "danger"
> = {
  NOT_REQUIRED: "neutral",
  PENDING: "warning",
  REFUNDED: "success",
  FAILED: "danger",
};

type DialogState =
  | { kind: "idle" }
  | { kind: "detail"; r: OrderReturn }
  | { kind: "approve"; r: OrderReturn }
  | { kind: "reject"; r: OrderReturn }
  | { kind: "received"; r: OrderReturn };

function DetailItem({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="text-gray-500">{label}</p>
      <div className="font-medium text-gray-900">{children}</div>
    </div>
  );
}

function ReturnOrderItems({ orderId }: { orderId: string }) {
  const { t, locale } = useTranslation();
  const { data: order, isLoading } = useQuery({
    queryKey: ["admin-return-order", orderId],
    queryFn: async () => {
      const page = await orderService.adminList({
        search: orderId,
        page: 0,
        size: 5,
      });
      return (
        page.content.find((entry) => entry.orderId === orderId) ??
        page.content[0] ??
        null
      );
    },
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-4">
        <Loader2 className="animate-spin text-purple-600" size={20} />
      </div>
    );
  }
  if (!order) return null;

  return (
    <div className="rounded-xl border border-gray-400 p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          <Package size={14} />
          {t("adminReturns.orderItems", { count: order.items.length })}
        </p>
        {order.orderSn && (
          <p className="text-xs text-gray-500">
            {t("adminReturns.orderSn")}: {order.orderSn}
          </p>
        )}
      </div>
      <div className="space-y-1">
        {order.items.map((item) => (
          <div
            key={item.skuId}
            className="flex items-center gap-3 border-b border-gray-300 py-2.5 last:border-0"
          >
            {item.imageUrl ? (
              <AppImage
                src={item.imageUrl}
                alt={item.productName ?? item.skuId}
                width={96}
                height={96}
                className="h-12 w-12 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gray-100">
                <Package size={18} className="text-gray-400" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-gray-900">
                {item.productName ?? item.skuId}
              </p>
              {item.variantLabel && (
                <p className="truncate text-xs text-gray-500">
                  {item.variantLabel}
                </p>
              )}
              <p className="truncate text-[11px] text-gray-400">{item.skuId}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xs text-gray-500">x{item.qty}</p>
              <p className="text-sm font-semibold text-gray-900">
                {formatCurrency(
                  item.unitPrice * item.qty,
                  order.currency,
                  locale,
                )}
              </p>
              {item.qty > 1 && (
                <p className="text-[11px] text-gray-400">
                  {formatCurrency(item.unitPrice, order.currency, locale)} /{" "}
                  {t("adminOrders.each")}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between border-t border-gray-400 pt-2 text-sm">
        <span className="text-gray-500">{t("adminReturns.orderTotal")}</span>
        <span className="font-semibold text-gray-900">
          {formatCurrency(order.totalAmount, order.currency, locale)}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-gray-500">
        {t("adminReturns.orderTotalHint")}
      </p>
    </div>
  );
}

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function AdminOrderReturnsInner() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [tab, setTab] = useState<ReturnStatus>("REQUESTED");
  const [search, setSearch] = useState("");
  const [reasonFilter, setReasonFilter] = useState<"all" | ReturnReasonType>(
    "all",
  );
  const [dialog, setDialog] = useState<DialogState>({ kind: "idle" });
  const [refundAmount, setRefundAmount] = useState<number | "">("");
  const [currency, setCurrency] = useState("VND");
  const [warehouseId, setWarehouseId] = useState("");
  const [reason, setReason] = useState("");
  const [itemCondition, setItemCondition] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-returns", tab],
    queryFn: () => adminOrderReturnService.listByStatus(tab, 100),
  });
  const items = (data ?? []).filter((item) => {
    const matchesReason =
      reasonFilter === "all" || item.reasonType === reasonFilter;
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      item.returnId.toLowerCase().includes(term) ||
      item.orderId.toLowerCase().includes(term) ||
      item.userId.toLowerCase().includes(term) ||
      (item.recipientName ?? "").toLowerCase().includes(term) ||
      (item.recipientPhone ?? "").toLowerCase().includes(term);
    return matchesReason && matchesSearch;
  });

  const PAGE_SIZE = 20;
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = items.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const buyerIds = [...new Set((data ?? []).map((item) => item.userId))];
  const { data: buyerProfiles } = useQuery({
    queryKey: ["admin-return-buyers", buyerIds.join(",")],
    queryFn: async () => {
      const rows = await Promise.all(
        buyerIds.map((id) => adminUserService.get(id).catch(() => null)),
      );
      return new Map(
        rows
          .filter((row): row is NonNullable<typeof row> => row !== null)
          .map((row) => [row.userId, row]),
      );
    },
    enabled: buyerIds.length > 0,
  });

  const merchantIds = [...new Set((data ?? []).map((item) => item.merchantId))];
  const { data: merchantNames } = useQuery({
    queryKey: ["admin-return-merchants", merchantIds.join(",")],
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

  const returnWarehouseIds = [
    ...new Set(
      (data ?? [])
        .map((item) => item.returnWarehouseId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const { data: returnWarehouses } = useQuery({
    queryKey: ["admin-return-warehouses", returnWarehouseIds.join(",")],
    queryFn: async () => {
      const rows = await Promise.all(
        returnWarehouseIds.map((id) =>
          warehouseService.get(id).catch(() => null),
        ),
      );
      return new Map(
        rows
          .filter((row): row is NonNullable<typeof row> => row !== null)
          .map((row) => [row.warehouseId, row]),
      );
    },
    enabled: returnWarehouseIds.length > 0,
  });

  const { data: warehouseCatalogPage } = useQuery({
    queryKey: ["admin-return-warehouse-catalog"],
    queryFn: () => warehouseService.adminList({ page: 0, size: 100 }),
  });

  const { data: returnCounts } = useQuery({
    queryKey: ["admin-return-counts"],
    queryFn: async () => {
      const lists = await Promise.all(
        TABS.map((entry) =>
          adminOrderReturnService.listByStatus(entry.key, 100),
        ),
      );
      return TABS.reduce<Record<string, number>>((acc, entry, index) => {
        acc[entry.key] = lists[index]?.length ?? 0;
        return acc;
      }, {});
    },
  });

  function refresh() {
    qc.invalidateQueries({ queryKey: ["admin-returns"] });
    qc.invalidateQueries({ queryKey: ["admin-return-counts"] });
  }

  const approveMu = useMutation({
    mutationFn: (vars: {
      returnId: string;
      refundAmount?: number;
      currency?: string;
      returnWarehouseId?: string | null;
    }) =>
      adminOrderReturnService.approve(vars.returnId, {
        refundAmount: vars.refundAmount,
        currency: vars.currency,
        returnWarehouseId: vars.returnWarehouseId,
      }),
    onSuccess: () => {
      toast.success(t("adminReturns.approveSuccess"));
      closeDialog();
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const rejectMu = useMutation({
    mutationFn: (vars: { returnId: string; reason: string }) =>
      adminOrderReturnService.reject(vars.returnId, vars.reason),
    onSuccess: () => {
      toast.success(t("adminReturns.rejectSuccess"));
      closeDialog();
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const receivedMu = useMutation({
    mutationFn: (vars: { returnId: string; itemCondition: string }) =>
      adminOrderReturnService.confirmItemReceived(
        vars.returnId,
        vars.itemCondition,
      ),
    onSuccess: () => {
      toast.success(t("adminReturns.receivedSuccess"));
      closeDialog();
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const retryRefundMu = useMutation({
    mutationFn: (returnId: string) =>
      adminOrderReturnService.retryRefund(returnId),
    onSuccess: (updated) => {
      setDialog((current) =>
        current.kind === "detail" && current.r.returnId === updated.returnId
          ? { kind: "detail", r: updated }
          : current,
      );
      if (updated.refundStatus === "REFUNDED") {
        toast.success(t("adminReturns.retryRefundSuccess"));
      } else {
        toast.error(t("adminReturns.retryRefundFailed"));
      }
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  function openDialog(s: DialogState) {
    setDialog(s);
    if (s.kind === "approve") {
      setRefundAmount(s.r.refundAmount ?? "");
      setCurrency(s.r.currency ?? "VND");
      setWarehouseId(s.r.returnWarehouseId ?? "");
    } else if (s.kind === "reject") {
      setReason("");
    } else if (s.kind === "received") {
      setItemCondition("");
    }
  }

  function closeDialog() {
    setDialog({ kind: "idle" });
    setRefundAmount("");
    setCurrency("VND");
    setWarehouseId("");
    setReason("");
    setItemCondition("");
  }

  function submitDialog() {
    if (dialog.kind === "approve") {
      if (!warehouseId.trim()) {
        toast.error(t("adminReturns.warehouseRequired"));
        return;
      }
      approveMu.mutate({
        returnId: dialog.r.returnId,
        refundAmount: refundAmount === "" ? undefined : Number(refundAmount),
        currency: refundAmount === "" ? undefined : currency,
        returnWarehouseId: warehouseId.trim(),
      });
    } else if (dialog.kind === "reject") {
      if (!reason.trim()) {
        toast.error(t("adminReturns.reasonRequired"));
        return;
      }
      rejectMu.mutate({ returnId: dialog.r.returnId, reason: reason.trim() });
    } else if (dialog.kind === "received") {
      if (!itemCondition.trim()) {
        toast.error(t("adminReturns.conditionRequired"));
        return;
      }
      receivedMu.mutate({
        returnId: dialog.r.returnId,
        itemCondition: itemCondition.trim(),
      });
    }
  }

  const isMutating =
    approveMu.isPending || rejectMu.isPending || receivedMu.isPending;

  const detailReturn = dialog.kind === "detail" ? dialog.r : null;
  const detailBuyer = detailReturn
    ? buyerProfiles?.get(detailReturn.userId)
    : null;
  const detailEvidence = detailReturn
    ? [
        ...new Set(
          detailReturn.evidenceUrls?.length
            ? detailReturn.evidenceUrls
            : detailReturn.evidenceUrl
              ? [detailReturn.evidenceUrl]
              : [],
        ),
      ]
    : [];
  const detailWarehouse =
    detailReturn?.returnWarehouseId != null
      ? returnWarehouses?.get(detailReturn.returnWarehouseId)
      : undefined;

  const warehouseCatalog = warehouseCatalogPage?.content ?? [];
  const merchantWarehouses =
    dialog.kind === "approve"
      ? warehouseCatalog.filter(
          (warehouse) => warehouse.merchantId === dialog.r.merchantId,
        )
      : [];
  const approveWarehouses =
    merchantWarehouses.length > 0 ? merchantWarehouses : warehouseCatalog;
  const warehouseLabel = (warehouse: (typeof warehouseCatalog)[number]) => {
    const name =
      warehouse.pickupName ?? warehouse.address ?? warehouse.warehouseId;
    const merchant = merchantNames?.get(warehouse.merchantId);
    return merchant ? `${name} — ${merchant}` : name;
  };

  return (
    <div className="min-h-screen">
      <AdminHeader icon={PackageX} title={t("adminReturns.title")} />

      <AdminStats
        columns="lg:grid-cols-5"
        stats={[
          {
            label: t("adminConsole.stats.total"),
            value: TABS.reduce(
              (sum, entry) => sum + (returnCounts?.[entry.key] ?? 0),
              0,
            ),
            icon: PackageX,
            iconClass: "text-purple-300",
          },
          ...TABS.map((entry) => ({
            label: t(entry.labelKey),
            value: returnCounts?.[entry.key] ?? 0,
            icon:
              entry.key === "ITEM_RECEIVED"
                ? PackageCheck
                : entry.key === "REJECTED"
                  ? XCircle
                  : entry.key === "APPROVED"
                    ? CheckCircle2
                    : Clock,
            iconClass:
              entry.key === "ITEM_RECEIVED"
                ? "text-emerald-300"
                : entry.key === "REJECTED"
                  ? "text-rose-300"
                  : entry.key === "APPROVED"
                    ? "text-sky-300"
                    : "text-amber-300",
          })),
        ]}
      />

      <div className="mb-5 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-64 flex-1">
            <AdminSearch
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder={t("adminReturns.searchPlaceholder")}
              fullWidth
            />
          </div>
          <FilterDropdown
            label={t("common.status")}
            value={tab}
            onChange={(value) => {
              setTab(value as ReturnStatus);
              setPage(1);
            }}
            options={TABS.map((tabOption) => ({
              value: tabOption.key,
              label: t(tabOption.labelKey),
            }))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterDropdown
            label={t("merchant.returns.colReason")}
            value={reasonFilter}
            onChange={(value) => {
              setReasonFilter(value as "all" | ReturnReasonType);
              setPage(1);
            }}
            options={[
              { value: "all", label: t("common.all") },
              ...RETURN_REASON_TYPES.map((type) => ({
                value: type,
                label: t(returnReasonLabelKey(type)),
              })),
            ]}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : items.length === 0 ? (
        <AdminEmpty
          icon={PackageX}
          title={t("adminReturns.emptyTitle")}
          description={t("adminReturns.emptyDescription")}
        />
      ) : (
        <>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>
                  {t("adminReturns.orderMerchantColumn")}
                </th>
                <th className={centerTh}>{t("adminPayments.buyer")}</th>
                <th className={centerTh}>{t("adminReturns.reason")}</th>
                <th className={centerTh}>{t("common.status")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((r) => {
                const cfg = STATUS_CFG[r.status];
                const buyer = buyerProfiles?.get(r.userId);
                return (
                  <tr key={r.returnId} className={adminRow}>
                    <td className={`${adminTd} text-center`}>
                      <p
                        className="mx-auto max-w-[170px] truncate text-sm font-medium text-white"
                        title={r.orderId}
                      >
                        {r.orderId}
                      </p>
                      <p
                        className="mx-auto max-w-[170px] truncate text-xs text-slate-300"
                        title={merchantNames?.get(r.merchantId) ?? undefined}
                      >
                        {merchantNames?.get(r.merchantId) ?? "—"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatDateTime(r.requestedAt, locale)}
                      </p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <p className="mx-auto max-w-[160px] truncate text-sm font-medium text-white">
                        {buyer?.displayName ?? buyer?.username ?? "—"}
                      </p>
                      {buyer?.email && (
                        <p className="mx-auto max-w-[160px] truncate text-xs text-slate-400">
                          {buyer.email}
                        </p>
                      )}
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <AdminPill tone="info">
                        {t(returnReasonLabelKey(r.reasonType))}
                      </AdminPill>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <AdminPill tone={TONE[cfg.variant]}>
                        {t(cfg.labelKey)}
                      </AdminPill>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <div className="flex items-center justify-center gap-1">
                        <RowActionButton
                          icon={Eye}
                          label={t("common.view")}
                          onClick={() => openDialog({ kind: "detail", r })}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </AdminTable>
          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      {dialog.kind !== "idle" && (
        <Modal
          isOpen
          onClose={closeDialog}
          size="2xl"
          title={
            dialog.kind === "approve"
              ? t("adminReturns.approveTitle")
              : dialog.kind === "reject"
                ? t("adminReturns.rejectTitle")
                : dialog.kind === "received"
                  ? t("adminReturns.receivedTitle")
                  : dialog.kind === "detail"
                    ? t("adminReturns.detailTitle")
                    : ""
          }
        >
          <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
            {dialog.kind === "detail" && detailReturn && (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <DetailItem label={t("adminReturns.returnColumn")}>
                    {detailReturn.returnId}
                  </DetailItem>
                  <DetailItem label={t("common.status")}>
                    <AdminPill
                      tone={TONE[STATUS_CFG[detailReturn.status].variant]}
                    >
                      {t(STATUS_CFG[detailReturn.status].labelKey)}
                    </AdminPill>
                  </DetailItem>
                  <DetailItem label={t("adminReturns.orderColumn")}>
                    {detailReturn.orderId}
                  </DetailItem>
                  <DetailItem label={t("adminReturns.merchant")}>
                    {merchantNames?.get(detailReturn.merchantId) ?? "—"}
                  </DetailItem>
                  <DetailItem label={t("adminPayments.buyer")}>
                    {detailBuyer?.displayName ?? detailBuyer?.username ?? "—"}
                    {detailBuyer?.email && (
                      <span className="block text-xs font-normal text-gray-500">
                        {detailBuyer.email}
                      </span>
                    )}
                  </DetailItem>
                  <DetailItem label={t("adminReturns.requestedAt")}>
                    {formatDateTime(detailReturn.requestedAt, locale)}
                  </DetailItem>
                  <DetailItem label={t("adminReturns.refund")}>
                    {detailReturn.refundAmount != null && detailReturn.currency
                      ? formatCurrency(
                          detailReturn.refundAmount,
                          detailReturn.currency,
                          locale,
                        )
                      : "—"}
                  </DetailItem>
                  {detailReturn.refundStatus &&
                    detailReturn.refundStatus !== "NOT_REQUIRED" && (
                      <DetailItem label={t("adminReturns.refundStatus")}>
                        <AdminPill
                          tone={
                            REFUND_TONE[detailReturn.refundStatus] ?? "neutral"
                          }
                        >
                          {t(
                            `statuses.returnRefund.${detailReturn.refundStatus}`,
                          )}
                        </AdminPill>
                      </DetailItem>
                    )}
                  {detailReturn.itemCondition && (
                    <DetailItem label={t("adminReturns.itemCondition")}>
                      {detailReturn.itemCondition}
                    </DetailItem>
                  )}
                  {(detailReturn.recipientName ||
                    detailReturn.recipientPhone) && (
                    <DetailItem label={t("adminReturns.recipient")}>
                      {detailReturn.recipientName ?? "—"}
                      {detailReturn.recipientPhone && (
                        <span className="block text-xs font-normal text-gray-500">
                          {detailReturn.recipientPhone}
                        </span>
                      )}
                    </DetailItem>
                  )}
                  {detailReturn.returnWarehouseId && (
                    <DetailItem label={t("adminReturns.returnWarehouse")}>
                      {detailWarehouse?.pickupName ??
                        detailWarehouse?.address ??
                        detailReturn.returnWarehouseId}
                      {detailWarehouse?.pickupName &&
                        detailWarehouse.address && (
                          <span className="block text-xs font-normal text-gray-500">
                            {detailWarehouse.address}
                          </span>
                        )}
                    </DetailItem>
                  )}
                  {detailReturn.decidedAt && (
                    <DetailItem label={t("adminReturns.decidedAt")}>
                      {formatDateTime(detailReturn.decidedAt, locale)}
                    </DetailItem>
                  )}
                  {detailReturn.receivedAt && (
                    <DetailItem label={t("adminReturns.receivedAt")}>
                      {formatDateTime(detailReturn.receivedAt, locale)}
                    </DetailItem>
                  )}
                </div>

                {detailReturn.refundStatus === "FAILED" && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                    <p className="font-semibold">
                      {t("adminReturns.refundFailedTitle")}
                    </p>
                    {detailReturn.refundFailureReason && (
                      <p className="mt-1 text-xs">
                        {t("adminReturns.refundFailureReason", {
                          reason: detailReturn.refundFailureReason,
                        })}
                      </p>
                    )}
                    <p className="mt-1 text-xs">
                      {t("adminReturns.refundAttempts", {
                        count: detailReturn.refundAttempts ?? 0,
                      })}
                    </p>
                    <Button
                      variant="danger"
                      size="admin"
                      className="mt-3"
                      loading={retryRefundMu.isPending}
                      onClick={() =>
                        retryRefundMu.mutate(detailReturn.returnId)
                      }
                    >
                      {t("adminReturns.retryRefund")}
                    </Button>
                  </div>
                )}

                <ReturnOrderItems orderId={detailReturn.orderId} />

                <div className="rounded-xl border border-gray-400 p-4">
                  <p className="text-gray-500">{t("adminReturns.reason")}</p>
                  <AdminPill tone="info">
                    {t(returnReasonLabelKey(detailReturn.reasonType))}
                  </AdminPill>
                  <p className="mt-2 whitespace-pre-line text-gray-900">
                    {detailReturn.reason}
                  </p>
                  {detailReturn.rejectionReason && (
                    <p className="mt-2 text-rose-600">
                      {t("adminReturns.rejectReason", {
                        reason: detailReturn.rejectionReason,
                      })}
                    </p>
                  )}
                  {detailEvidence.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-3">
                      {detailEvidence.map((url, index) => (
                        <a
                          key={`${url}-${index}`}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-purple-600 hover:underline"
                        >
                          <ExternalLink size={12} />
                          {t("adminReturns.viewEvidenceIndexed", {
                            index: index + 1,
                          })}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {dialog.kind === "approve" && (
              <>
                <ReturnOrderItems orderId={dialog.r.orderId} />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      {t("adminReturns.refundAmount")}
                    </label>
                    <input
                      type="number"
                      value={refundAmount}
                      onChange={(e) =>
                        setRefundAmount(
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      min={0}
                      className="w-full rounded-lg border border-gray-400 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      {t("adminReturns.currency")}
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full rounded-lg border border-gray-400 bg-white px-3 py-2 text-sm"
                    >
                      <option value="VND">VND</option>
                      <option value="USD">USD</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    {t("adminReturns.returnWarehouse")}
                    <span className="ml-0.5 text-red-500">*</span>
                  </label>
                  <select
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    required
                    className="w-full rounded-lg border border-gray-400 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">
                      {t("adminReturns.selectWarehouse")}
                    </option>
                    {approveWarehouses.map((warehouse) => (
                      <option
                        key={warehouse.warehouseId}
                        value={warehouse.warehouseId}
                      >
                        {warehouseLabel(warehouse)}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {dialog.kind === "reject" && (
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  {t("adminReturns.rejectReasonRequired")}
                </label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={4}
                  className="w-full rounded-lg border border-gray-400 px-3 py-2 text-sm"
                />
              </div>
            )}

            {dialog.kind === "received" && (
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  {t("adminReturns.conditionRequiredLabel")}
                </label>
                <textarea
                  value={itemCondition}
                  onChange={(e) => setItemCondition(e.target.value)}
                  rows={3}
                  placeholder={t("adminReturns.conditionPlaceholder")}
                  className="w-full rounded-lg border border-gray-400 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              {dialog.kind === "detail" && detailReturn ? (
                <>
                  {(detailReturn.status === "REQUESTED" ||
                    detailReturn.status === "APPROVED") && (
                    <Button
                      size="admin"
                      variant="danger"
                      onClick={() =>
                        openDialog({ kind: "reject", r: detailReturn })
                      }
                    >
                      {t("adminReturns.rejectAction")}
                    </Button>
                  )}
                  {detailReturn.status === "REQUESTED" && (
                    <Button
                      size="admin"
                      variant="success"
                      onClick={() =>
                        openDialog({ kind: "approve", r: detailReturn })
                      }
                    >
                      {t("adminReturns.approveAction")}
                    </Button>
                  )}
                  {detailReturn.status === "APPROVED" && (
                    <Button
                      size="admin"
                      variant="success"
                      onClick={() =>
                        openDialog({ kind: "received", r: detailReturn })
                      }
                    >
                      {t("adminReturns.confirmReceived")}
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <Button
                    size="admin"
                    variant="outline"
                    onClick={closeDialog}
                    disabled={isMutating}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    size="admin"
                    variant={dialog.kind === "reject" ? "danger" : "success"}
                    onClick={submitDialog}
                    loading={isMutating}
                  >
                    {t("common.confirm")}
                  </Button>
                </>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function AdminOrderReturnsPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminOrderReturnsInner />
    </AuthGuard>
  );
}
