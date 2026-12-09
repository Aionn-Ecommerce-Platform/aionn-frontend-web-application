"use client";
import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Loader2,
  Package,
  Eye,
  Lock,
  Unlock,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  AppImage,
  Button,
  Modal,
  Pagination,
  RowActionButton,
  Textarea,
} from "@/shared/ui";
import {
  AdminEmpty,
  AdminPill,
  AdminTable,
  adminRow,
  adminTd,
} from "@/features/admin";
import { inventoryService } from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import { getProductCoverImage } from "@/shared/lib/media";
import { formatDate, formatDateTime } from "@/shared/lib/utils";
import type {
  InventoryItem,
  Product,
  ProductVariant,
  Warehouse,
} from "@/types";
import { useTranslation } from "@/hooks";

export type ProductLookup = Map<
  string,
  { product: Product; variant: ProductVariant }
>;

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
      <div className="mt-0.5 text-sm font-medium break-words text-gray-900">
        {children}
      </div>
    </div>
  );
}

export function InventoryTable({
  items,
  isLoading,
  page,
  totalElements,
  onPageChange,
  qc,
  emptyHint,
  pageSize = 30,
  products,
  warehouses,
  merchantNames,
}: {
  items: InventoryItem[];
  isLoading: boolean;
  page: number;
  totalElements: number;
  onPageChange: (p: number) => void;
  qc: ReturnType<typeof useQueryClient>;
  emptyHint?: string;
  pageSize?: number;
  products?: ProductLookup;
  warehouses?: Map<string, Warehouse>;
  merchantNames?: Map<string, string>;
}) {
  const { t, locale } = useTranslation();
  const [target, setTarget] = useState<InventoryItem | null>(null);
  const [detail, setDetail] = useState<InventoryItem | null>(null);
  const [reason, setReason] = useState("");

  const lockMutation = useMutation({
    mutationFn: (item: InventoryItem) =>
      inventoryService.emergencyLock(item.skuId, item.warehouseId, {
        reason: reason.trim(),
      }),
    onSuccess: () => {
      toast.success(t("adminInventory.lockSuccess"));
      qc.invalidateQueries({ queryKey: ["admin-inventory"] });
      setTarget(null);
      setReason("");
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const unlockMutation = useMutation({
    mutationFn: (item: InventoryItem) =>
      inventoryService.emergencyUnlock(item.skuId, item.warehouseId),
    onSuccess: () => {
      toast.success(t("adminInventory.unlockSuccess"));
      qc.invalidateQueries({ queryKey: ["admin-inventory"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="animate-spin text-purple-300" size={28} />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <AdminEmpty
        icon={Package}
        title={t("adminInventory.emptyTitle")}
        description={emptyHint ?? t("adminInventory.emptyDescription")}
      />
    );
  }

  const detailLookup = detail ? products?.get(detail.skuId) : undefined;
  const detailProduct = detailLookup?.product;
  const detailVariant = detailLookup?.variant;
  const detailVariantLabel = detailVariant
    ? Object.values(detailVariant.attributeValues).filter(Boolean).join(" / ")
    : "";
  const detailImage = detailProduct
    ? getProductCoverImage(detailProduct.imageList)
    : null;
  const detailWarehouse = detail
    ? warehouses?.get(detail.warehouseId)
    : undefined;
  const detailMerchantName = detailWarehouse
    ? merchantNames?.get(detailWarehouse.merchantId)
    : undefined;
  const detailLowStock = detail
    ? detail.availableQty <= detail.safetyStockQty
    : false;

  return (
    <>
      <AdminTable className="[&_table]:table-fixed">
        <thead>
          <tr className="border-b border-slate-500/60 bg-white/[0.03]">
            <th className={`${centerTh} w-[32%]`}>
              {t("adminInventory.productColumn")}
            </th>
            <th className={`${centerTh} w-[28%]`}>
              {t("adminInventory.shopColumn")}
            </th>
            <th className={`${centerTh} w-[20%]`}>
              {t("adminInventory.stockColumn")}
            </th>
            <th className={`${centerTh} w-[10%]`}>{t("common.status")}</th>
            <th className={`${centerTh} w-[10%]`}>{t("common.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => {
            const lowStock = it.availableQty <= it.safetyStockQty;
            const lookup = products?.get(it.skuId);
            const product = lookup?.product;
            const variant = lookup?.variant;
            const variantLabel = variant
              ? Object.values(variant.attributeValues)
                  .filter(Boolean)
                  .join(" / ")
              : "";
            const image = product
              ? getProductCoverImage(product.imageList)
              : null;
            const warehouse = warehouses?.get(it.warehouseId);
            const merchantName = warehouse
              ? merchantNames?.get(warehouse.merchantId)
              : undefined;
            return (
              <tr key={`${it.skuId}-${it.warehouseId}`} className={adminRow}>
                <td className={`${adminTd} text-left`}>
                  <div className="flex items-center gap-2.5">
                    {image ? (
                      <AppImage
                        src={image}
                        alt={product?.name ?? it.skuId}
                        className="h-10 w-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/5">
                        <Package className="text-slate-500" size={18} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p
                        className="truncate text-sm font-semibold text-white"
                        title={product?.name ?? it.skuId}
                      >
                        {product?.name ?? t("adminInventory.unknownProduct")}
                      </p>
                      {variantLabel && (
                        <p
                          className="truncate text-xs text-slate-400"
                          title={variantLabel}
                        >
                          {variantLabel}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className={`${adminTd} text-center`}>
                  <p
                    className="mx-auto max-w-[180px] truncate text-sm text-slate-200"
                    title={merchantName ?? undefined}
                  >
                    {merchantName ?? "—"}
                  </p>
                  <p
                    className="mx-auto max-w-[180px] truncate text-xs text-slate-400"
                    title={
                      warehouse?.pickupName ?? warehouse?.address ?? undefined
                    }
                  >
                    {warehouse?.pickupName ||
                      warehouse?.address ||
                      t("adminInventory.unknownWarehouse")}
                  </p>
                  {warehouse?.pickupName && warehouse.address && (
                    <p className="mx-auto max-w-[180px] truncate text-xs text-slate-400">
                      {warehouse.address}
                    </p>
                  )}
                </td>
                <td className={`${adminTd} text-center`}>
                  <p
                    className={`text-base font-bold ${
                      lowStock ? "text-rose-300" : "text-white"
                    }`}
                  >
                    {it.availableQty}
                  </p>
                  <div className="mt-1 space-y-0.5 text-xs text-slate-300">
                    <p>
                      <span className="text-slate-400">
                        {t("adminInventory.physical")}:
                      </span>{" "}
                      <span className="font-medium text-slate-100">
                        {it.physicalQty}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-400">
                        {t("adminInventory.reserved")}:
                      </span>{" "}
                      <span className="font-medium text-slate-100">
                        {it.reservedQty}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-400">
                        {t("merchant.inventory.colSafety")}:
                      </span>{" "}
                      <span className="font-medium text-slate-100">
                        {it.safetyStockQty}
                      </span>
                    </p>
                  </div>
                </td>
                <td className={`${adminTd} text-center`}>
                  <div className="flex items-center justify-center gap-2">
                    {it.locked ? (
                      <AdminPill tone="danger">
                        {t("merchant.inventory.lockedBadge")}
                      </AdminPill>
                    ) : lowStock ? (
                      <AdminPill tone="warning">
                        {t("adminInventory.runningLow")}
                      </AdminPill>
                    ) : (
                      <AdminPill tone="success">
                        {t("merchant.inventory.normalBadge")}
                      </AdminPill>
                    )}
                    {it.expiryDate && (
                      <span className="text-[11px] text-slate-500">
                        {t("adminInventory.expiry", {
                          date: formatDateTime(it.expiryDate, locale),
                        })}
                      </span>
                    )}
                  </div>
                </td>
                <td className={`${adminTd} text-center`}>
                  <div className="flex items-center justify-center gap-1">
                    <RowActionButton
                      icon={Eye}
                      label={t("common.view")}
                      onClick={() => setDetail(it)}
                    />
                    {it.locked ? (
                      <RowActionButton
                        icon={Unlock}
                        label={t("adminInventory.unlock")}
                        tone="success"
                        loading={
                          unlockMutation.isPending &&
                          unlockMutation.variables?.skuId === it.skuId &&
                          unlockMutation.variables?.warehouseId ===
                            it.warehouseId
                        }
                        onClick={() => unlockMutation.mutate(it)}
                      />
                    ) : (
                      <RowActionButton
                        icon={Lock}
                        label={t("adminInventory.lock")}
                        tone="danger"
                        onClick={() => setTarget(it)}
                      />
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </AdminTable>

      <Pagination
        currentPage={page + 1}
        totalPages={Math.max(1, Math.ceil(totalElements / pageSize))}
        onPageChange={(nextPage) => onPageChange(nextPage - 1)}
      />

      {target && (
        <Modal
          isOpen
          onClose={() => {
            setTarget(null);
            setReason("");
          }}
          title={t("adminInventory.lockTitle")}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 p-3 rounded-lg">
              <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
              <p>{t("adminInventory.lockWarning")}</p>
            </div>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("adminInventory.reasonPlaceholder")}
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <Button
                size="admin"
                variant="outline"
                onClick={() => {
                  setTarget(null);
                  setReason("");
                }}
                disabled={lockMutation.isPending}
              >
                {t("common.cancel")}
              </Button>
              <Button
                size="admin"
                variant="danger"
                loading={lockMutation.isPending}
                disabled={!reason.trim()}
                onClick={() => lockMutation.mutate(target)}
              >
                {t("adminInventory.lockSku")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {detail && (
        <Modal
          isOpen
          onClose={() => setDetail(null)}
          title={t("adminInventory.detailTitle")}
          size="3xl"
        >
          <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
            <div className="flex items-center gap-4 rounded-xl border border-gray-400 bg-gray-50 p-4">
              {detailImage ? (
                <AppImage
                  src={detailImage}
                  alt={detailProduct?.name ?? detail.skuId}
                  className="h-16 w-16 shrink-0 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-gray-200">
                  <Package size={24} className="text-gray-400" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-gray-900">
                  {detailProduct?.name ?? t("adminInventory.unknownProduct")}
                </p>
                {detailVariantLabel && (
                  <p className="truncate text-sm text-gray-500">
                    {detailVariantLabel}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-gray-400">{detail.skuId}</p>
              </div>
              <div className="ml-auto">
                {detail.locked ? (
                  <AdminPill tone="danger">
                    {t("merchant.inventory.lockedBadge")}
                  </AdminPill>
                ) : detailLowStock ? (
                  <AdminPill tone="warning">
                    {t("adminInventory.runningLow")}
                  </AdminPill>
                ) : (
                  <AdminPill tone="success">
                    {t("merchant.inventory.normalBadge")}
                  </AdminPill>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-gray-400 p-3 text-center">
                <p className="text-xs text-gray-500">
                  {t("adminInventory.available")}
                </p>
                <p
                  className={`mt-1 text-2xl font-bold ${
                    detailLowStock ? "text-rose-600" : "text-gray-900"
                  }`}
                >
                  {detail.availableQty}
                </p>
              </div>
              <div className="rounded-xl border border-gray-400 p-3 text-center">
                <p className="text-xs text-gray-500">
                  {t("adminInventory.physical")}
                </p>
                <p className="mt-1 text-2xl font-bold text-gray-900">
                  {detail.physicalQty}
                </p>
              </div>
              <div className="rounded-xl border border-gray-400 p-3 text-center">
                <p className="text-xs text-gray-500">
                  {t("adminInventory.reserved")}
                </p>
                <p className="mt-1 text-2xl font-bold text-gray-900">
                  {detail.reservedQty}
                </p>
              </div>
              <div className="rounded-xl border border-gray-400 p-3 text-center">
                <p className="text-xs text-gray-500">
                  {t("merchant.inventory.colSafety")}
                </p>
                <p className="mt-1 text-2xl font-bold text-gray-900">
                  {detail.safetyStockQty}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DetailField label={t("adminInventory.shopColumn")}>
                {detailMerchantName ?? "—"}
              </DetailField>
              <DetailField label={t("adminInventory.warehouseColumn")}>
                {detailWarehouse?.pickupName ??
                  detailWarehouse?.address ??
                  t("adminInventory.unknownWarehouse")}
              </DetailField>
              <DetailField label={t("adminInventory.warehouseCode")}>
                {detail.warehouseId}
              </DetailField>
              <DetailField label={t("adminInventory.warehouseStatus")}>
                {detailWarehouse
                  ? t(`statuses.warehouse.${detailWarehouse.status}`)
                  : "—"}
              </DetailField>
              <DetailField label={t("adminInventory.warehouseAddress")}>
                {detailWarehouse?.address ?? "—"}
              </DetailField>
              <DetailField label={t("adminInventory.batchNo")}>
                {detail.batchNo ?? "—"}
              </DetailField>
              <DetailField label={t("adminInventory.expiryDateLabel")}>
                {detail.expiryDate
                  ? formatDate(detail.expiryDate, locale)
                  : "—"}
              </DetailField>
              <DetailField label={t("common.createdAt")}>
                {formatDateTime(detail.createdAt, locale)}
              </DetailField>
              <DetailField label={t("common.updatedAt")}>
                {formatDateTime(detail.updatedAt, locale)}
              </DetailField>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-400 pt-4">
              {detail.locked ? (
                <Button
                  size="admin"
                  variant="success"
                  loading={
                    unlockMutation.isPending &&
                    unlockMutation.variables?.skuId === detail.skuId &&
                    unlockMutation.variables?.warehouseId === detail.warehouseId
                  }
                  onClick={() => {
                    unlockMutation.mutate(detail);
                    setDetail(null);
                  }}
                >
                  {t("adminInventory.unlock")}
                </Button>
              ) : (
                <Button
                  size="admin"
                  variant="danger"
                  onClick={() => {
                    setDetail(null);
                    setTarget(detail);
                  }}
                >
                  {t("adminInventory.lock")}
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
