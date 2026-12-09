"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  Button,
  FilterDropdown,
  Input,
  Modal,
  Pagination,
  RowActionButton,
  Textarea,
} from "@/shared/ui";
import {
  AdminEmpty,
  AdminPill,
  AdminSearch,
  AdminStats,
  AdminTable,
  adminPrimaryClass,
  adminRow,
  adminTd,
} from "@/features/admin";
import {
  merchantService,
  orderService,
  productService,
  warehouseService,
} from "@/lib/services";
import { stockReservationService } from "@/lib/services/inventory.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatVariantLabel } from "@/shared/lib/product-utils";
import { formatDateTime } from "@/shared/lib/utils";
import { useDebounce, useTranslation } from "@/hooks";
import type { Order, Reservation } from "@/types";

const STATUS_BADGE: Record<
  string,
  { labelKey: string; tone: "purple" | "success" | "neutral" | "danger" }
> = {
  RESERVED: {
    labelKey: "statuses.reservation.RESERVED",
    tone: "purple",
  },
  COMMITTED: {
    labelKey: "statuses.reservation.COMMITTED",
    tone: "success",
  },
  RELEASED: {
    labelKey: "statuses.reservation.RELEASED",
    tone: "neutral",
  },
  EXPIRED: {
    labelKey: "statuses.reservation.EXPIRED",
    tone: "danger",
  },
  FAILED: {
    labelKey: "statuses.reservation.FAILED",
    tone: "danger",
  },
};

const STATUS_VALUES = ["RESERVED", "COMMITTED", "RELEASED", "FAILED"] as const;

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function DetailField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <div className="mt-0.5 break-words text-sm font-medium text-gray-900">
        {children}
      </div>
    </div>
  );
}

export function AdminReservationsPanel({ canManage }: { canManage: boolean }) {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState<"" | Reservation["status"]>(
    "",
  );
  const [page, setPage] = useState(0);
  const size = 20;
  const [selected, setSelected] = useState<Reservation | null>(null);
  const [commitTarget, setCommitTarget] = useState<Reservation | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<Reservation | null>(null);
  const [releaseReason, setReleaseReason] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    skuId: "",
    warehouseId: "",
    orderId: "",
    qty: 1,
    ttlSeconds: 3600,
  });

  const { data, isLoading } = useQuery({
    queryKey: [
      "admin-reservations",
      { status: statusFilter, search: debouncedSearch.trim(), page },
    ],
    queryFn: () =>
      stockReservationService.list({
        status: statusFilter || undefined,
        search: debouncedSearch.trim() || undefined,
        page,
        size,
      }),
  });
  const reservations = useMemo(() => data?.content ?? [], [data]);
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  const { data: holdStats } = useQuery({
    queryKey: ["admin-reservation-stats"],
    queryFn: async () => {
      const [all, reserved, committed, released] = await Promise.all([
        stockReservationService.list({ page: 0, size: 1 }),
        stockReservationService.list({ status: "RESERVED", page: 0, size: 1 }),
        stockReservationService.list({ status: "COMMITTED", page: 0, size: 1 }),
        stockReservationService.list({ status: "RELEASED", page: 0, size: 1 }),
      ]);
      return {
        all: all.totalElements,
        reserved: reserved.totalElements,
        committed: committed.totalElements,
        released: released.totalElements,
      };
    },
  });

  const orderIds = useMemo(
    () => [
      ...new Set(
        reservations
          .map((reservation) => reservation.orderId)
          .filter((id): id is string => !!id),
      ),
    ],
    [reservations],
  );

  const { data: orderMap } = useQuery({
    queryKey: ["admin-reservation-orders", orderIds.join(",")],
    queryFn: async () => {
      const rows = await Promise.all(
        orderIds.map((orderId) =>
          orderService
            .adminList({ search: orderId, page: 0, size: 5 })
            .then(
              (page) =>
                page.content.find((order) => order.orderId === orderId) ?? null,
            )
            .catch(() => null),
        ),
      );
      return new Map(
        rows
          .filter((order): order is Order => order !== null)
          .map((order) => [order.orderId, order]),
      );
    },
    enabled: orderIds.length > 0,
  });

  const { data: merchantPage } = useQuery({
    queryKey: ["admin-reservation-merchants"],
    queryFn: () => merchantService.listPaged(0, 100),
  });
  const merchantMap = useMemo(
    () =>
      new Map(
        (merchantPage?.content ?? []).map((merchant) => [
          merchant.merchantId,
          merchant.name,
        ]),
      ),
    [merchantPage],
  );

  const { data: warehousePage } = useQuery({
    queryKey: ["admin-reservation-warehouses"],
    queryFn: () => warehouseService.adminList({ page: 0, size: 100 }),
  });
  const warehouseMap = useMemo(
    () =>
      new Map(
        (warehousePage?.content ?? []).map((warehouse) => [
          warehouse.warehouseId,
          warehouse,
        ]),
      ),
    [warehousePage],
  );

  const skuIds = useMemo(
    () => [...new Set(reservations.map((reservation) => reservation.skuId))],
    [reservations],
  );
  const { data: products } = useQuery({
    queryKey: ["admin-reservation-products", skuIds.join(",")],
    queryFn: () => productService.resolveBySkuIds(skuIds),
    enabled: skuIds.length > 0,
  });
  const productBySku = useMemo(() => {
    const map = new Map<
      string,
      { productName: string; variantLabel: string }
    >();
    for (const product of products ?? []) {
      for (const variant of product.variants) {
        map.set(variant.skuId, {
          productName: product.name,
          variantLabel: formatVariantLabel(variant.attributeValues),
        });
      }
    }
    return map;
  }, [products]);

  function warehouseName(warehouseId: string) {
    const warehouse = warehouseMap.get(warehouseId);
    const merchantName = warehouse
      ? merchantMap.get(warehouse.merchantId)
      : undefined;
    return warehouse?.pickupName?.trim() || merchantName || warehouseId;
  }

  function describe(reservation: Reservation) {
    const order = reservation.orderId
      ? orderMap?.get(reservation.orderId)
      : undefined;
    const item = order?.items.find(
      (orderItem) => orderItem.skuId === reservation.skuId,
    );
    const warehouse = warehouseMap.get(reservation.warehouseId);
    const merchantId = order?.merchantId ?? warehouse?.merchantId;
    const product = productBySku.get(reservation.skuId);
    return {
      order,
      orderNo: order?.orderSn ?? order?.orderId ?? "—",
      merchantName: merchantId ? (merchantMap.get(merchantId) ?? "—") : "—",
      customerName: order?.recipientName?.trim() || "—",
      customerPhone: order?.recipientPhone?.trim() || "",
      productName:
        item?.productName?.trim() ||
        product?.productName ||
        t("adminReservations.unknownProduct"),
      variantLabel: item?.variantLabel?.trim() || product?.variantLabel || "",
      warehouseName: warehouseName(reservation.warehouseId),
    };
  }

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin-reservations"] });
    void qc.invalidateQueries({ queryKey: ["admin-reservation-stats"] });
  };

  const commitMutation = useMutation({
    mutationFn: (id: string) => stockReservationService.commit(id),
    onSuccess: (updated) => {
      toast.success(t("adminReservations.commitSuccess"));
      setCommitTarget(null);
      setSelected(updated);
      void refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const releaseMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      stockReservationService.release(id, { reason }),
    onSuccess: (updated) => {
      toast.success(t("adminReservations.releaseSuccess"));
      setReleaseTarget(null);
      setReleaseReason("");
      setSelected(updated);
      void refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const reserveMutation = useMutation({
    mutationFn: () => stockReservationService.reserve(createForm),
    onSuccess: (res) => {
      toast.success(t("adminReservations.createSuccess"));
      setCreateOpen(false);
      setSelected(res);
      setPage(0);
      void refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarClock size={18} className="text-purple-300" />
          <h2 className="text-lg font-semibold text-white">
            {t("adminReservations.title")}
          </h2>
        </div>
        {canManage && (
          <Button
            size="admin"
            className={adminPrimaryClass}
            onClick={() => setCreateOpen(true)}
          >
            {t("adminReservations.create")}
          </Button>
        )}
      </div>

      {!canManage && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          {t("adminReservations.readOnlyHelp")}
        </p>
      )}

      <AdminStats
        stats={[
          {
            label: t("adminReservations.statsTotal"),
            value: holdStats?.all ?? "—",
            icon: CalendarClock,
            iconClass: "text-purple-300",
          },
          {
            label: t("adminReservations.statsReserved"),
            value: holdStats?.reserved ?? "—",
            icon: Clock,
            iconClass: "text-purple-300",
          },
          {
            label: t("adminReservations.statsCommitted"),
            value: holdStats?.committed ?? "—",
            icon: CheckCircle2,
            iconClass: "text-emerald-300",
          },
          {
            label: t("adminReservations.statsReleased"),
            value: holdStats?.released ?? "—",
            icon: XCircle,
            iconClass: "text-slate-300",
          },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-64 flex-1">
          <AdminSearch
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(0);
            }}
            placeholder={t("adminReservations.searchPlaceholder")}
            fullWidth
          />
        </div>
        <FilterDropdown
          label={t("common.status")}
          value={statusFilter || "ALL"}
          onChange={(value) => {
            setStatusFilter(
              value === "ALL" ? "" : (value as Reservation["status"]),
            );
            setPage(0);
          }}
          options={[
            { value: "ALL", label: t("common.all") },
            ...STATUS_VALUES.map((status) => ({
              value: status,
              label: t(STATUS_BADGE[status]!.labelKey),
            })),
          ]}
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center rounded-2xl border border-gray-600 bg-white/[0.03] p-12">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : reservations.length === 0 ? (
        <AdminEmpty
          icon={CalendarClock}
          title={t("adminReservations.emptyTitle")}
          description={t("adminReservations.emptyDescription")}
        />
      ) : (
        <AdminTable>
          <thead>
            <tr className="border-b border-slate-500/60 bg-white/[0.03]">
              <th className={centerTh}>
                {t("adminReservations.tableProduct")}
              </th>
              <th className={centerTh}>
                {t("adminReservations.tableStoreWarehouse")}
              </th>
              <th className={centerTh}>{t("common.quantity")}</th>
              <th className={centerTh}>{t("common.status")}</th>
              <th className={centerTh}>{t("adminReservations.expiresAt")}</th>
              <th className={centerTh}>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {reservations.map((reservation) => {
              const info = describe(reservation);
              return (
                <tr key={reservation.reservationId} className={adminRow}>
                  <td className={`${adminTd} text-center`}>
                    <p
                      className="mx-auto max-w-[240px] truncate text-sm font-semibold text-white"
                      title={info.productName}
                    >
                      {info.productName}
                    </p>
                    {info.variantLabel && (
                      <p className="mx-auto max-w-[240px] truncate text-xs text-slate-400">
                        {info.variantLabel}
                      </p>
                    )}
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <p className="mx-auto max-w-[170px] truncate text-sm font-medium text-white">
                      {info.merchantName}
                    </p>
                    <p className="mx-auto max-w-[170px] truncate text-xs text-slate-400">
                      {info.warehouseName}
                    </p>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    {reservation.qty}
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <AdminPill
                      tone={STATUS_BADGE[reservation.status]?.tone ?? "neutral"}
                    >
                      {STATUS_BADGE[reservation.status]
                        ? t(STATUS_BADGE[reservation.status]!.labelKey)
                        : reservation.status}
                    </AdminPill>
                  </td>
                  <td
                    className={`${adminTd} text-center text-xs text-slate-300`}
                  >
                    {reservation.expiresAt
                      ? formatDateTime(reservation.expiresAt, locale)
                      : "—"}
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <RowActionButton
                      icon={Eye}
                      label={t("common.view")}
                      onClick={() => setSelected(reservation)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </AdminTable>
      )}

      <Pagination
        currentPage={page + 1}
        totalPages={totalPages}
        onPageChange={(next) => setPage(next - 1)}
      />

      {selected &&
        (() => {
          const info = describe(selected);
          return (
            <Modal
              isOpen
              onClose={() => setSelected(null)}
              title={t("adminReservations.detailTitle")}
              size="lg"
            >
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold text-gray-900">
                      {info.orderNo}
                    </h2>
                    <p className="mt-1 text-xs text-gray-500">
                      {t("adminReservations.reservationCode")}:{" "}
                      {selected.reservationId}
                    </p>
                  </div>
                  <AdminPill
                    tone={STATUS_BADGE[selected.status]?.tone ?? "neutral"}
                  >
                    {STATUS_BADGE[selected.status]
                      ? t(STATUS_BADGE[selected.status]!.labelKey)
                      : selected.status}
                  </AdminPill>
                </div>

                <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                  <DetailField label={t("adminReservations.tableCustomer")}>
                    {info.customerName}
                  </DetailField>
                  <DetailField label={t("merchant.orders.tableStore")}>
                    {info.merchantName}
                  </DetailField>
                  <DetailField label={t("adminReservations.tableProduct")}>
                    {info.productName}
                    {info.variantLabel && (
                      <span className="block text-xs font-normal text-gray-500">
                        {info.variantLabel}
                      </span>
                    )}
                  </DetailField>
                  <DetailField label={t("adminReservations.tableWarehouse")}>
                    {info.warehouseName}
                  </DetailField>
                  <DetailField label={t("common.quantity")}>
                    {selected.qty}
                  </DetailField>
                  <DetailField label={t("adminReservations.reservedAt")}>
                    {selected.reservedAt
                      ? formatDateTime(selected.reservedAt, locale)
                      : "—"}
                  </DetailField>
                  <DetailField label={t("adminReservations.expiresAt")}>
                    {selected.expiresAt
                      ? formatDateTime(selected.expiresAt, locale)
                      : "—"}
                  </DetailField>
                  <DetailField label={t("adminReservations.decidedAt")}>
                    {selected.decidedAt
                      ? formatDateTime(selected.decidedAt, locale)
                      : "—"}
                  </DetailField>
                </div>

                {selected.status === "RESERVED" && canManage && (
                  <div className="flex flex-wrap justify-end gap-2 border-t border-gray-300 pt-4">
                    <Button
                      variant="success"
                      size="admin"
                      onClick={() => setCommitTarget(selected)}
                      loading={commitMutation.isPending}
                    >
                      {t("adminReservations.commitAction")}
                    </Button>
                    <Button
                      variant="danger"
                      size="admin"
                      onClick={() => setReleaseTarget(selected)}
                    >
                      {t("adminReservations.releaseAction")}
                    </Button>
                  </div>
                )}
              </div>
            </Modal>
          );
        })()}

      {canManage && (
        <Modal
          isOpen={commitTarget !== null}
          onClose={() => setCommitTarget(null)}
          title={t("adminReservations.commitTitle")}
        >
          {commitTarget &&
            (() => {
              const info = describe(commitTarget);
              return (
                <div className="space-y-4">
                  <p className="text-sm text-gray-600">
                    {t("adminReservations.commitWarning")}
                  </p>
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm">
                    <p className="font-semibold text-gray-900">
                      {info.productName}
                    </p>
                    {info.variantLabel && (
                      <p className="text-xs text-gray-500">
                        {info.variantLabel}
                      </p>
                    )}
                    <p className="mt-2 text-xs text-gray-500">
                      {info.merchantName} · {info.warehouseName}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {t("common.quantity")}: {commitTarget.qty}
                    </p>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      size="admin"
                      variant="outline"
                      onClick={() => setCommitTarget(null)}
                      disabled={commitMutation.isPending}
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button
                      size="admin"
                      variant="success"
                      loading={commitMutation.isPending}
                      onClick={() =>
                        commitMutation.mutate(commitTarget.reservationId)
                      }
                    >
                      {t("adminReservations.commitAction")}
                    </Button>
                  </div>
                </div>
              );
            })()}
        </Modal>
      )}

      {canManage && (
        <Modal
          isOpen={createOpen}
          onClose={() => setCreateOpen(false)}
          title={t("adminReservations.createTitle")}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-700">
              <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
              <p>{t("adminReservations.createWarning")}</p>
            </div>
            <Input
              label={`${t("merchant.inventory.colSku")} *`}
              value={createForm.skuId}
              onChange={(e) =>
                setCreateForm({ ...createForm, skuId: e.target.value })
              }
              placeholder="SKU_..."
            />
            <Input
              label={`${t("merchant.inventory.warehouseDropdownLabel")} *`}
              value={createForm.warehouseId}
              onChange={(e) =>
                setCreateForm({ ...createForm, warehouseId: e.target.value })
              }
              placeholder="WH_..."
            />
            <Input
              label={`${t("orders.orderId")} *`}
              value={createForm.orderId}
              onChange={(e) =>
                setCreateForm({ ...createForm, orderId: e.target.value })
              }
              placeholder="ORD_..."
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                type="number"
                label={t("common.quantity")}
                value={createForm.qty}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    qty: parseInt(e.target.value) || 1,
                  })
                }
                min={1}
              />
              <Input
                type="number"
                label={t("adminReservations.ttl")}
                value={createForm.ttlSeconds}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    ttlSeconds: parseInt(e.target.value) || 3600,
                  })
                }
                min={60}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                size="admin"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                size="admin"
                className={adminPrimaryClass}
                loading={reserveMutation.isPending}
                disabled={
                  !createForm.skuId ||
                  !createForm.warehouseId ||
                  !createForm.orderId
                }
                onClick={() => reserveMutation.mutate()}
              >
                {t("adminReservations.create")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {canManage && (
        <Modal
          isOpen={releaseTarget !== null}
          onClose={() => {
            setReleaseTarget(null);
            setReleaseReason("");
          }}
          title={t("adminReservations.releaseTitle")}
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              {t("adminReservations.releaseWarning")}
            </p>
            <Textarea
              label={t("adminReservations.reason")}
              value={releaseReason}
              onChange={(e) => setReleaseReason(e.target.value)}
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <Button
                size="admin"
                variant="outline"
                onClick={() => {
                  setReleaseTarget(null);
                  setReleaseReason("");
                }}
              >
                {t("common.cancel")}
              </Button>
              <Button
                size="admin"
                variant="danger"
                loading={releaseMutation.isPending}
                disabled={!releaseReason.trim()}
                onClick={() =>
                  releaseTarget &&
                  releaseMutation.mutate({
                    id: releaseTarget.reservationId,
                    reason: releaseReason.trim(),
                  })
                }
              >
                {t("adminReservations.releaseAction")}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
