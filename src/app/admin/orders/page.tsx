"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Package,
  ShoppingBag,
  Truck,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  Badge,
  Button,
  FilterDropdown,
  Input,
  Modal,
  Pagination,
  RowActionButton,
  Textarea,
  AppImage,
} from "@/shared/ui";
import {
  AdminEmpty,
  AdminHeader,
  AdminPill,
  AdminSearch,
  AdminStats,
  AdminTable,
  adminPrimaryClass,
  adminRow,
  adminTd,
  adminOutlineClass,
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import {
  orderService,
  adminUserService,
  merchantService,
  paymentService,
  productService,
} from "@/lib/services";
import { getOrderStatus } from "@/lib/domain/status/order";
import { getPaymentStatus } from "@/lib/domain/status/payment";
import { getRefundState } from "@/lib/domain/status/refund";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatCurrency, formatDateTime } from "@/shared/lib/utils";
import { getProductCoverImage } from "@/shared/lib/media";
import { formatVariantLabel } from "@/shared/lib/product-utils";
import { useDebounce, useTranslation } from "@/hooks";
import { useAuthStore } from "@/stores/auth.store";
import { hasRole } from "@/shared/lib/role-utils";
import type { Order } from "@/types";

const PAGE_SIZE = 50;

const ORDER_FILTERS = [
  { key: "all", statuses: null, labelKey: "common.all" },
  {
    key: "placed",
    statuses: ["PENDING", "APPROVED"],
    labelKey: "common.pending",
  },
  {
    key: "preparing",
    statuses: ["PREPARING"],
    labelKey: "orders.statusPreparing",
  },
  { key: "shipped", statuses: ["SHIPPED"], labelKey: "orders.statusShipped" },
  {
    key: "completed",
    statuses: ["COMPLETED"],
    labelKey: "orders.statusCompleted",
  },
  {
    key: "cancelled",
    statuses: ["CANCELLED", "REJECTED"],
    labelKey: "orders.statusCancelled",
  },
] as const;

type OrderFilterKey = (typeof ORDER_FILTERS)[number]["key"];

const ORDER_TONE = {
  default: "neutral",
  info: "info",
  success: "success",
  warning: "warning",
  danger: "danger",
} as const;

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function AdminOrdersInner() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const userRoles = useAuthStore((s) => s.user?.roles ?? []);
  const canOverrideShipping = hasRole(userRoles, "SYSTEM_ADMIN");
  const [activeTab, setActiveTab] = useState<OrderFilterKey>("all");
  const [storeFilter, setStoreFilter] = useState("");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [shipOpen, setShipOpen] = useState(false);
  const [shipmentId, setShipmentId] = useState("");
  const [shipReason, setShipReason] = useState("");
  const [completeOpen, setCompleteOpen] = useState(false);
  const [completeReason, setCompleteReason] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const filterKey = `${activeTab}|${storeFilter}|${debouncedSearch.trim()}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (next: number) =>
    setPageState({ key: filterKey, page: next });

  const activeFilter =
    ORDER_FILTERS.find((filter) => filter.key === activeTab) ??
    ORDER_FILTERS[0];
  const statusParam = activeFilter.statuses?.join(",");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      "admin-orders",
      {
        tab: activeTab,
        merchantId: storeFilter,
        search: debouncedSearch.trim(),
        page,
      },
    ],
    queryFn: () =>
      orderService.adminList({
        status: statusParam,
        merchantId: storeFilter || undefined,
        search: debouncedSearch.trim() || undefined,
        page: page - 1,
        size: PAGE_SIZE,
      }),
  });

  const orders = data?.content ?? [];
  const totalElements = data?.totalElements ?? 0;
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  const userIds = [...new Set(orders.map((order) => order.userId))];

  const { data: orderUsers } = useQuery({
    queryKey: ["admin-order-users", userIds.join(",")],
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

  const { data: storeOptionsPage } = useQuery({
    queryKey: ["admin-order-store-options"],
    queryFn: () => merchantService.listPaged(0, 100),
  });
  const storeOptions = storeOptionsPage?.content ?? [];

  const detailSkuIds = selectedOrder?.items.map((item) => item.skuId) ?? [];
  const { data: detailProducts = [] } = useQuery({
    queryKey: ["admin-order-detail-products", detailSkuIds.join(",")],
    queryFn: () => productService.resolveBySkuIds(detailSkuIds),
    enabled: detailSkuIds.length > 0,
  });
  const detailSkuLookup = new Map<
    string,
    {
      product: (typeof detailProducts)[number];
      variant: (typeof detailProducts)[number]["variants"][number];
    }
  >();
  detailProducts.forEach((product) => {
    product.variants.forEach((variant) => {
      detailSkuLookup.set(variant.skuId, { product, variant });
    });
  });

  const { data: orderCounts } = useQuery({
    queryKey: ["admin-order-counts"],
    queryFn: async () => {
      const groups = ORDER_FILTERS.map((filter) => ({
        key: filter.key,
        status: filter.statuses?.join(","),
      }));
      const results = await Promise.all(
        groups.map((group) =>
          orderService
            .adminList({
              status: group.status,
              page: 0,
              size: 1,
            })
            .catch(() => null),
        ),
      );
      return groups.reduce<Record<string, number>>((acc, group, index) => {
        acc[group.key] = results[index]?.totalElements ?? 0;
        return acc;
      }, {});
    },
  });

  function closeDetail() {
    setSelectedOrder(null);
    setShipOpen(false);
    setShipmentId("");
    setShipReason("");
    setCompleteOpen(false);
    setCompleteReason("");
  }

  const shipMutation = useMutation({
    mutationFn: ({
      id,
      shipmentId,
      reason,
    }: {
      id: string;
      shipmentId: string;
      reason: string;
    }) => orderService.ship(id, { shipmentId, reason }),
    onSuccess: () => {
      toast.success(t("adminOrders.shipSuccess"));
      closeDetail();
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const completeMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      orderService.complete(id, reason),
    onSuccess: () => {
      toast.success(t("adminOrders.completeSuccess"));
      closeDetail();
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      orderService.adminCancel(id, reason),
    onSuccess: () => {
      toast.success(t("adminOrders.cancelSuccess"));
      setCancelOpen(false);
      setCancelReason("");
      closeDetail();
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const selectedStatus = selectedOrder
    ? getOrderStatus(selectedOrder.status)
    : null;

  const { data: selectedPayment } = useQuery({
    queryKey: ["order-payment", selectedOrder?.paymentId],
    queryFn: () => paymentService.get(selectedOrder!.paymentId!),
    enabled: !!selectedOrder?.paymentId,
  });

  const selectedRefund = getRefundState(selectedOrder, selectedPayment);

  return (
    <div className="min-h-screen">
      <AdminHeader icon={Package} title={t("adminOrders.title")} />

      <AdminStats
        stats={[
          {
            label: t("merchant.orders.stats.total"),
            value: orderCounts?.all ?? totalElements,
            icon: ShoppingBag,
          },
          {
            label: t("merchant.orders.stats.placed"),
            value: orderCounts?.placed ?? 0,
            icon: Package,
            iconClass: "text-amber-300",
          },
          {
            label: t("merchant.orders.stats.preparing"),
            value: orderCounts?.preparing ?? 0,
            icon: Clock,
            iconClass: "text-sky-300",
          },
          {
            label: t("merchant.orders.stats.shipped"),
            value: orderCounts?.shipped ?? 0,
            icon: Truck,
            iconClass: "text-cyan-300",
          },
          {
            label: t("merchant.orders.stats.completed"),
            value: orderCounts?.completed ?? 0,
            icon: CheckCircle2,
            iconClass: "text-emerald-300",
          },
          {
            label: t("merchant.orders.stats.cancelled"),
            value: orderCounts?.cancelled ?? 0,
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
            placeholder={t("adminOrders.searchPlaceholder")}
            ariaLabel={t("adminOrders.searchPlaceholder")}
            fullWidth
          />
        </div>
        <FilterDropdown
          label={t("common.status")}
          value={activeTab}
          onChange={(value) => {
            setActiveTab(value as OrderFilterKey);
            setPage(1);
          }}
          options={ORDER_FILTERS.map((filter) => ({
            value: filter.key,
            label: t(filter.labelKey),
          }))}
        />
        <FilterDropdown
          label={t("adminOrders.storeFilter")}
          value={storeFilter}
          onChange={(value) => {
            setStoreFilter(value);
            setPage(1);
          }}
          options={[
            { value: "", label: t("common.all") },
            ...storeOptions.map((merchant) => ({
              value: merchant.merchantId,
              label: merchant.name,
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
      ) : orders.length === 0 ? (
        <AdminEmpty
          icon={Package}
          title={t("merchant.orders.emptyTitle")}
          description={t("merchant.orders.emptyDesc")}
        />
      ) : (
        <>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>{t("merchant.orders.tableOrder")}</th>
                <th className={centerTh}>
                  {t("merchant.orders.tableCustomer")}
                </th>
                <th className={centerTh}>{t("merchant.orders.tableTotal")}</th>
                <th className={centerTh}>{t("merchant.orders.tableStatus")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const cfg = getOrderStatus(order.status);
                const buyer = orderUsers?.get(order.userId);
                return (
                  <tr key={order.orderId} className={adminRow}>
                    <td className={`${adminTd} text-center`}>
                      <p
                        className="mx-auto max-w-[150px] truncate text-sm font-semibold text-white"
                        title={order.orderId}
                      >
                        {order.orderId}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatDateTime(order.createdAt, locale)}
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
                      <p className="whitespace-nowrap font-semibold text-white">
                        {formatCurrency(order.totalAmount, order.currency)}
                      </p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      {cfg && (
                        <AdminPill tone={ORDER_TONE[cfg.variant]}>
                          {t(cfg.labelKey)}
                        </AdminPill>
                      )}
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <RowActionButton
                        icon={Eye}
                        label={t("common.view")}
                        onClick={() => setSelectedOrder(order)}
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

      {selectedOrder && (
        <Modal
          isOpen
          onClose={closeDetail}
          title={t("merchant.orders.detailTitle")}
          size="2xl"
        >
          {selectedOrder && (
            <div className="max-h-[80vh] space-y-5 overflow-y-auto pr-2">
              <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-gray-500">
                    {t("merchant.orders.detailOrderSn")}
                  </p>
                  <p className="break-all font-semibold text-gray-900">
                    {selectedOrder.orderSn ?? selectedOrder.orderId}
                  </p>
                  {selectedOrder.orderSn && (
                    <p className="break-all text-xs text-gray-400">
                      {t("merchant.orders.detailSystemId")}:{" "}
                      {selectedOrder.orderId}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-gray-500">
                    {t("merchant.orders.detailOrderDate")}
                  </p>
                  <p className="font-medium text-gray-900">
                    {formatDateTime(selectedOrder.createdAt, locale)}
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">
                    {t("merchant.orders.detailStatus")}
                  </p>
                  {selectedStatus && (
                    <Badge
                      variant={selectedStatus.variant}
                      className="!mt-1 !rounded-full !px-3 !py-1 !text-xs"
                    >
                      {t(selectedStatus.labelKey)}
                    </Badge>
                  )}
                </div>
                <div>
                  <p className="text-gray-500">
                    {t("merchant.orders.tableCustomer")}
                  </p>
                  <p className="font-medium text-gray-900">
                    {orderUsers?.get(selectedOrder.userId)?.displayName ??
                      orderUsers?.get(selectedOrder.userId)?.username ??
                      selectedOrder.userId}
                  </p>
                  {orderUsers?.get(selectedOrder.userId)?.email && (
                    <p className="text-xs text-gray-500">
                      {orderUsers.get(selectedOrder.userId)?.email}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-gray-500">{t("orders.store")}</p>
                  <p className="font-medium text-gray-900">
                    {storeOptions.find(
                      (merchant) =>
                        merchant.merchantId === selectedOrder.merchantId,
                    )?.name ?? selectedOrder.merchantId}
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">
                    {t("merchant.orders.detailPayment")}
                  </p>
                  {selectedPayment ? (
                    <div className="mt-1 space-y-0.5">
                      <Badge
                        variant={
                          getPaymentStatus(selectedPayment.status).variant
                        }
                        className="!rounded-full !px-3 !py-1 !text-xs"
                      >
                        {t(getPaymentStatus(selectedPayment.status).labelKey)}
                      </Badge>
                      <p className="font-medium text-gray-900">
                        {formatCurrency(
                          selectedPayment.amount,
                          selectedPayment.currency,
                          locale,
                        )}{" "}
                        · {selectedPayment.gateway}
                      </p>
                      {selectedPayment.transactionNo && (
                        <p className="text-xs text-gray-500">
                          {t("adminOrders.transactionNo", {
                            value: selectedPayment.transactionNo,
                          })}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="font-medium text-gray-900">—</p>
                  )}
                </div>
                <div>
                  <p className="text-gray-500">{t("orders.refundStatus")}</p>
                  {selectedRefund.kind === "none" ? (
                    <p className="font-medium text-gray-900">
                      {t("orders.refundNone")}
                    </p>
                  ) : (
                    <>
                      <p
                        className={`font-semibold ${
                          selectedRefund.kind === "refunded"
                            ? "text-emerald-700"
                            : "text-amber-700"
                        }`}
                      >
                        {selectedRefund.kind === "refunded"
                          ? t("orders.refunded")
                          : selectedRefund.kind === "partial"
                            ? t("orders.refundPartial")
                            : t("orders.refundPending")}
                      </p>
                      <p className="text-xs text-gray-500">
                        {selectedRefund.kind === "partial"
                          ? `${formatCurrency(selectedRefund.refunded, selectedOrder.currency)} / ${formatCurrency(
                              selectedRefund.refunded +
                                selectedRefund.remaining,
                              selectedOrder.currency,
                            )}`
                          : formatCurrency(
                              selectedRefund.amount,
                              selectedOrder.currency,
                            )}
                      </p>
                      {(selectedRefund.kind === "pending" ||
                        selectedRefund.kind === "partial") && (
                        <p className="mt-1 text-xs text-amber-700">
                          {t("orders.refundAtPayments")}
                        </p>
                      )}
                    </>
                  )}
                </div>
                <div>
                  <p className="text-gray-500">{t("common.total")}</p>
                  <p className="font-bold text-gray-900">
                    {formatCurrency(
                      selectedOrder.totalAmount,
                      selectedOrder.currency,
                    )}
                  </p>
                </div>
              </div>

              <div className="border-t border-gray-400 pt-4">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <Package size={14} />
                  {t("adminOrders.items", {
                    count: selectedOrder.items.length,
                  })}
                </p>
                <div className="space-y-1">
                  {selectedOrder.items.map((item) => {
                    const lookup = detailSkuLookup.get(item.skuId);
                    const product = lookup?.product;
                    const variant = lookup?.variant;
                    const image =
                      item.imageUrl ??
                      (product
                        ? getProductCoverImage(product.imageList)
                        : undefined);
                    const variantLabel =
                      item.variantLabel ??
                      formatVariantLabel(variant?.attributeValues);
                    return (
                      <div
                        key={item.skuId}
                        className="flex items-center gap-3 border-b border-gray-300 py-2.5 last:border-0"
                      >
                        {image ? (
                          <AppImage
                            src={image}
                            alt={
                              item.productName ?? product?.name ?? item.skuId
                            }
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
                            {item.productName ??
                              product?.name ??
                              t("adminInventory.unknownProduct")}
                          </p>
                          {variantLabel && (
                            <p className="truncate text-xs text-gray-500">
                              {variantLabel}
                            </p>
                          )}
                          <p className="truncate text-[11px] text-gray-400">
                            {item.skuId}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs text-gray-500">x{item.qty}</p>
                          <p className="text-sm font-semibold text-gray-900">
                            {formatCurrency(
                              item.unitPrice * item.qty,
                              selectedOrder.currency,
                            )}
                          </p>
                          {item.qty > 1 && (
                            <p className="text-[11px] text-gray-400">
                              {formatCurrency(
                                item.unitPrice,
                                selectedOrder.currency,
                              )}{" "}
                              / {t("adminOrders.each")}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-gray-400 pt-4">
                {canOverrideShipping &&
                  selectedOrder.status === "PREPARING" &&
                  (shipOpen ? (
                    <div className="w-full space-y-3">
                      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                        <AlertCircle size={14} className="mt-0.5 shrink-0" />
                        <p>{t("adminOrders.shipWarning")}</p>
                      </div>
                      <Input
                        label={t("merchant.orders.shipmentId")}
                        value={shipmentId}
                        onChange={(e) => setShipmentId(e.target.value)}
                      />
                      <Textarea
                        label={t("adminOrders.overrideReason")}
                        value={shipReason}
                        onChange={(e) => setShipReason(e.target.value)}
                        placeholder={t("adminOrders.overrideReasonPlaceholder")}
                        rows={2}
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          size="admin"
                          variant="outline"
                          onClick={() => {
                            setShipOpen(false);
                            setShipmentId("");
                            setShipReason("");
                          }}
                        >
                          {t("common.cancel")}
                        </Button>
                        <Button
                          size="admin"
                          className={adminPrimaryClass}
                          loading={shipMutation.isPending}
                          disabled={!shipmentId.trim() || !shipReason.trim()}
                          onClick={() =>
                            shipMutation.mutate({
                              id: selectedOrder.orderId,
                              shipmentId: shipmentId.trim(),
                              reason: shipReason.trim(),
                            })
                          }
                        >
                          {t("adminOrders.markShipped")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      variant="primary"
                      size="admin"
                      onClick={() => setShipOpen(true)}
                    >
                      {t("adminOrders.markShipped")}
                    </Button>
                  ))}
                {canOverrideShipping &&
                  (selectedOrder.status === "SHIPPED" ||
                    selectedOrder.status === "DELIVERED") && (
                    <Button
                      variant="success"
                      size="admin"
                      loading={completeMutation.isPending}
                      onClick={() => {
                        setCompleteReason("");
                        setCompleteOpen(true);
                      }}
                    >
                      {t("adminOrders.markComplete")}
                    </Button>
                  )}
                {["PENDING", "APPROVED", "PREPARING"].includes(
                  selectedOrder.status,
                ) && (
                  <Button
                    variant="danger"
                    size="admin"
                    onClick={() => {
                      setCancelReason("");
                      setCancelOpen(true);
                    }}
                  >
                    {t("adminOrders.cancelOrder")}
                  </Button>
                )}
              </div>
            </div>
          )}
        </Modal>
      )}

      {completeOpen && selectedOrder && (
        <Modal
          isOpen
          onClose={() => {
            setCompleteOpen(false);
            setCompleteReason("");
          }}
          title={t("adminOrders.completeTitle")}
          size="md"
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              {t("adminOrders.completeHelp")}
            </p>
            <Textarea
              label={t("adminOrders.overrideReason")}
              value={completeReason}
              onChange={(e) => setCompleteReason(e.target.value)}
              placeholder={t("adminOrders.overrideReasonPlaceholder")}
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <Button
                size="admin"
                variant="outline"
                onClick={() => {
                  setCompleteOpen(false);
                  setCompleteReason("");
                }}
                disabled={completeMutation.isPending}
              >
                {t("common.cancel")}
              </Button>
              <Button
                size="admin"
                variant="success"
                loading={completeMutation.isPending}
                disabled={!completeReason.trim()}
                onClick={() =>
                  completeMutation.mutate({
                    id: selectedOrder.orderId,
                    reason: completeReason.trim(),
                  })
                }
              >
                {t("adminOrders.markComplete")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {cancelOpen && selectedOrder && (
        <Modal
          isOpen
          onClose={() => {
            setCancelOpen(false);
            setCancelReason("");
          }}
          title={t("adminOrders.cancelTitle")}
          size="md"
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              {t("adminOrders.cancelHelp")}
            </p>
            <Textarea
              label={t("adminOrders.cancelReason")}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder={t("adminOrders.cancelReasonPlaceholder")}
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <Button
                size="admin"
                variant="outline"
                onClick={() => {
                  setCancelOpen(false);
                  setCancelReason("");
                }}
                disabled={cancelMutation.isPending}
              >
                {t("common.cancel")}
              </Button>
              <Button
                size="admin"
                variant="danger"
                loading={cancelMutation.isPending}
                disabled={!cancelReason.trim()}
                onClick={() =>
                  cancelMutation.mutate({
                    id: selectedOrder.orderId,
                    reason: cancelReason.trim(),
                  })
                }
              >
                {t("adminOrders.cancelConfirm")}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminOrdersInner />
    </AuthGuard>
  );
}
