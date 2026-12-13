"use client";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { Eye, Play } from "lucide-react";
import toast from "react-hot-toast";
import { Button, Badge, ImageLightbox, Modal, Select } from "@/shared/ui";
import { orderReturnService, orderService, shippingService, warehouseService } from "@/lib/services";
import { qk } from "@/lib/query-keys";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatDateTime, formatCurrency } from "@/shared/lib/utils";
import { isVideoUrl } from "@/shared/lib/media";
import { useTranslation } from "@/hooks";
import {
  returnReasonBadgeClass,
  returnReasonLabelKey,
} from "@/lib/domain/return-reasons";
import type {
  OrderReturn,
  ReturnReasonType,
  ReturnStatus,
  Shipment,
} from "@/types";

const statusVariant: Record<
  ReturnStatus,
  "default" | "info" | "success" | "warning" | "danger"
> = {
  REQUESTED: "warning",
  APPROVED: "info",
  ITEM_RECEIVED: "success",
  REJECTED: "danger",
  REFUNDED: "success",
  CANCELLED: "default",
};

const statusBadgeClass: Record<ReturnStatus, string> = {
  REQUESTED: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  APPROVED: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  ITEM_RECEIVED: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  REJECTED: "border-rose-400/30 bg-rose-400/10 text-rose-300",
  REFUNDED: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  CANCELLED: "border-slate-500/40 bg-white/5 text-slate-300",
};

const reasonBadgeClass: Record<ReturnReasonType, string> = {
  WRONG_ITEM: "border-blue-400/30 bg-blue-400/10 text-blue-300",
  DAMAGED: "border-rose-400/30 bg-rose-400/10 text-rose-300",
  DEFECTIVE: "border-rose-400/30 bg-rose-400/10 text-rose-300",
  NOT_AS_DESCRIBED: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  MISSING_PARTS: "border-purple-400/30 bg-purple-400/10 text-purple-300",
  WRONG_SIZE: "border-cyan-400/30 bg-cyan-400/10 text-cyan-300",
  LATE_DELIVERY: "border-orange-400/30 bg-orange-400/10 text-orange-300",
  CHANGED_MIND: "border-slate-500/40 bg-white/5 text-slate-300",
  OTHER: "border-slate-500/40 bg-white/5 text-slate-300",
};

const statusLabelKey: Record<ReturnStatus, string> = {
  REQUESTED: "merchant.returns.status.requested",
  APPROVED: "merchant.returns.status.approved",
  ITEM_RECEIVED: "merchant.returns.status.itemReceived",
  REJECTED: "merchant.returns.status.rejected",
  REFUNDED: "merchant.returns.status.refunded",
  CANCELLED: "merchant.returns.status.cancelled",
};

const REFUND_STATUS_LABEL: Record<string, string> = {
  PENDING: "merchant.returns.refundStatusPending",
  REFUNDED: "merchant.returns.refundStatusRefunded",
  FAILED: "merchant.returns.refundStatusFailed",
  NOT_REQUIRED: "merchant.returns.refundStatusNotRequired",
};

const REFUND_STATUS_VARIANT: Record<
  string,
  "default" | "warning" | "success" | "danger"
> = {
  PENDING: "warning",
  REFUNDED: "success",
  FAILED: "danger",
  NOT_REQUIRED: "default",
};

const pickupStatusKey: Record<string, string> = {
  REQUESTED: "merchant.returns.pickupStatusRequested",
  REGISTERED: "merchant.returns.pickupStatusRegistered",
  PICKED_UP: "merchant.returns.pickupStatusPickedUp",
  IN_TRANSIT: "merchant.returns.pickupStatusInTransit",
  OUT_FOR_DELIVERY: "merchant.returns.pickupStatusInTransit",
  DELIVERED: "merchant.returns.pickupStatusDelivered",
  DELIVERY_FAILED: "merchant.returns.pickupStatusFailed",
  RETURNED: "merchant.returns.pickupStatusFailed",
  CANCELLED: "merchant.returns.pickupStatusCancelled",
};

function pickupBadgeVariant(
  status: string,
): "default" | "info" | "success" | "warning" | "danger" {
  if (status === "DELIVERED") return "success";
  if (status === "DELIVERY_FAILED" || status === "RETURNED") return "danger";
  if (status === "REQUESTED") return "warning";
  if (status === "CANCELLED") return "default";
  return "info";
}

function ReturnPickupPanel({
  rtn,
  onChanged,
  onStatusChange,
}: {
  rtn: OrderReturn;
  onChanged?: () => void;
  onStatusChange?: (status: string | null) => void;
}) {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const { data: pickups, isLoading } = useQuery({
    queryKey: ["return-pickups", rtn.returnId],
    queryFn: () => shippingService.listByReturn(rtn.returnId),
    refetchInterval: (query) => {
      const active = query.state.data?.find(
        (item) => item.status !== "CANCELLED",
      );
      if (!active) return false;
      return active.status === "DELIVERED" ||
        active.status === "RETURNED"
        ? false
        : 15000;
    },
  });
  const pickup: Shipment | undefined = pickups?.find(
    (item) => item.status !== "CANCELLED",
  );

  useEffect(() => {
    onStatusChange?.(pickup?.status ?? null);
  }, [pickup?.status, onStatusChange]);

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["return-pickups", rtn.returnId],
    });
    onChanged?.();
  };

  async function book() {
    setBusy(true);
    try {
      const created =
        pickup ?? (await shippingService.createReturnPickup(rtn.returnId));
      toast.success(t("merchant.returns.pickupCreated"));
      if (created.status === "REQUESTED") {
        try {
          await shippingService.register(created.shipmentId);
          toast.success(t("merchant.returns.pickupRegistered"));
        } catch {
          toast.error(t("merchant.returns.pickupRegisterFailed"));
        }
      }
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function register() {
    if (!pickup) return;
    setBusy(true);
    try {
      await shippingService.register(pickup.shipmentId);
      toast.success(t("merchant.returns.pickupRegistered"));
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!pickup) return;
    setBusy(true);
    try {
      await shippingService.cancel(
        pickup.shipmentId,
        "Merchant cancelled return pickup",
      );
      toast.success(t("merchant.returns.pickupStatusCancelled"));
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) {
    return <p className="text-sm text-gray-500">…</p>;
  }

  if (!pickup) {
    return (
      <div className="rounded-xl border border-gray-200 bg-gray-100 p-4">
        <p className="text-sm text-gray-600">
          {t("merchant.returns.pickupEmpty")}
        </p>
        {rtn.status === "APPROVED" && (
          <div className="mt-3 flex justify-end">
            <Button onClick={book} loading={busy}>
              {t("merchant.returns.pickupConfirm")}
            </Button>
          </div>
        )}
      </div>
    );
  }

  const cancellable =
    pickup.status === "REQUESTED" || pickup.status === "REGISTERED";
  const canRegister = pickup.status === "REQUESTED";

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-100 p-4">
      <div className="space-y-2 text-sm">
        <div className="flex justify-between gap-3">
          <span className="text-gray-500">
            {t("merchant.returns.pickupShipmentId")}
          </span>
          <span className="font-mono text-gray-900">{pickup.shipmentId}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-gray-500">
            {t("merchant.returns.pickupTracking")}
          </span>
          <span className="font-mono font-semibold text-gray-900">
            {pickup.trackingCode ||
              t("merchant.returns.trackingNotRegistered")}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-gray-500">
            {t("merchant.returns.pickupStatusRow")}
          </span>
          <Badge variant={pickupBadgeVariant(pickup.status)}>
            {t(pickupStatusKey[pickup.status] ?? "merchant.returns.pickupStatus")}
          </Badge>
        </div>
        {pickup.shippingFee > 0 && (
          <div className="flex justify-between gap-3">
            <span className="text-gray-500">
              {t("merchant.returns.pickupFee")}
            </span>
            <span className="font-semibold text-gray-900">
              {formatCurrency(pickup.shippingFee, pickup.currency, locale)}
            </span>
          </div>
        )}
      </div>
      {(canRegister || cancellable) && (
        <div className="mt-3 flex justify-end gap-2">
          {canRegister && (
            <Button size="sm" onClick={register} loading={busy}>
              {t("merchant.returns.pickupRegister")}
            </Button>
          )}
          {cancellable && (
            <Button size="sm" variant="outline" onClick={cancel} loading={busy}>
              {t("merchant.returns.pickupCancel")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function ReturnRow({
  rtn,
  onDetail,
}: {
  rtn: OrderReturn;
  onDetail: () => void;
}) {
  const { t, locale } = useTranslation();
  const statusLabel = t(statusLabelKey[rtn.status]);

  return (
    <tr className="border-b border-slate-600/60 transition-colors last:border-0 hover:bg-white/[0.04]">
      <td className="whitespace-nowrap px-4 py-3 text-center">
        <p className="font-mono text-[13px] font-semibold text-white">
          {rtn.returnId}
        </p>
        <p className="text-xs text-slate-400">
          {formatDateTime(rtn.requestedAt, locale)}
        </p>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-center">
        <span
          className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${reasonBadgeClass[rtn.reasonType]}`}
        >
          {t(returnReasonLabelKey(rtn.reasonType))}
        </span>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-center text-sm font-semibold text-white">
        {rtn.refundAmount != null && rtn.currency
          ? formatCurrency(rtn.refundAmount, rtn.currency, locale)
          : "—"}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-center">
        <span
          className={`inline-flex items-center whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${statusBadgeClass[rtn.status]}`}
        >
          {statusLabel}
        </span>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onDetail}
            className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            title={t("merchant.returns.btnDetail")}
            aria-label={t("merchant.returns.btnDetail")}
          >
            <Eye size={15} />
          </button>
        </div>
      </td>
    </tr>
  );
}

export function ReturnDetailModal({
  rtn,
  onClose,
  onChanged,
}: {
  rtn: OrderReturn;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const { t, locale } = useTranslation();
  const [preview, setPreview] = useState<string | null>(null);
  const [pickupStatus, setPickupStatus] = useState<string | null>(null);
  const [subModal, setSubModal] = useState<"approve" | "reject" | "receive" | null>(
    null,
  );
  const evidence = rtn.evidenceUrls?.length
    ? rtn.evidenceUrls
    : rtn.evidenceUrl
      ? [rtn.evidenceUrl]
      : [];

  return (
    <>
      <Modal
        isOpen
        onClose={() => {
          if (!preview && !subModal) onClose();
        }}
        title={t("merchant.returns.detailTitle")}
        size="full"
      >
        <div className="space-y-6 max-h-[80vh] overflow-y-auto pr-2 text-sm">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="text-gray-500">
                {t("merchant.returns.returnLabel")}
              </p>
              <p className="mt-1 break-all font-mono text-sm font-semibold text-gray-900">
                {rtn.returnId}
              </p>
            </div>
            <div>
              <p className="text-gray-500">
                {t("merchant.returns.detailRequestedAt")}
              </p>
              <p className="mt-1 font-medium text-gray-900">
                {formatDateTime(rtn.requestedAt, locale)}
              </p>
            </div>
            <div>
              <p className="text-gray-500">
                {t("merchant.returns.detailCustomer")}
              </p>
              <p className="mt-1 text-sm font-semibold text-gray-900">
                {rtn.recipientName ?? rtn.userId}
              </p>
              {rtn.recipientPhone && (
                <p className="text-sm text-gray-500">{rtn.recipientPhone}</p>
              )}
            </div>
            <div>
              <p className="text-gray-500">
                {t("merchant.returns.detailStatus")}
              </p>
              <Badge
                variant={statusVariant[rtn.status]}
                className="!mt-1 !rounded-full !px-3 !py-1 !text-xs"
              >
                {t(statusLabelKey[rtn.status])}
              </Badge>
            </div>
            <div>
              <p className="text-gray-500">
                {t("merchant.returns.orderLabel")}
              </p>
              <p className="mt-1 break-all font-mono text-sm font-semibold text-gray-900">
                {rtn.orderId}
              </p>
            </div>
            <div>
              <p className="text-gray-500">
                {t("merchant.returns.detailReasonType")}
              </p>
              <Badge
                variant="info"
                className={`!mt-1 !rounded-full !px-3 !py-1 !text-xs ${returnReasonBadgeClass(rtn.reasonType)}`}
              >
                {t(returnReasonLabelKey(rtn.reasonType))}
              </Badge>
            </div>
          </div>

          <div>
            <h4 className="mb-2 font-semibold text-gray-900">
              {t("merchant.returns.itemConditionLabel")}
            </h4>
            <p className="whitespace-pre-wrap text-sm text-gray-700">
              {rtn.itemCondition || t("merchant.returns.itemConditionEmpty")}
            </p>
          </div>

          <div>
            <h4 className="mb-2 font-semibold text-gray-900">
              {t("merchant.returns.customerReason")}
            </h4>
            <p className="whitespace-pre-wrap text-sm text-gray-700">
              {rtn.reason}
            </p>
          </div>

          {evidence.length > 0 && (
            <div>
              <h4 className="mb-2 font-semibold text-gray-900">
                {t("merchant.returns.detailEvidence")}
              </h4>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {evidence.map((url, index) => (
                  <button
                    key={`${url}-${index}`}
                    type="button"
                    onClick={() => setPreview(url)}
                    className="group relative block aspect-square cursor-zoom-in overflow-hidden rounded-lg border border-gray-300 bg-gray-100 focus:outline-none focus:ring-2 focus:ring-brand/40"
                    aria-label={t("merchant.returns.viewEvidence")}
                  >
                    {isVideoUrl(url) ? (
                      <>
                        <video
                          src={url}
                          muted
                          playsInline
                          preload="metadata"
                          className="pointer-events-none h-full w-full object-cover"
                        >
                          <track kind="captions" />
                        </video>
                        <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white transition-colors group-hover:bg-black/40">
                          <span className="flex h-10 w-10 items-center justify-center rounded-full">
                            <Play size={18} className="fill-current" />
                          </span>
                        </span>
                      </>
                    ) : (
                      <Image
                        src={url}
                        alt={t("merchant.returns.viewEvidence")}
                        fill
                        sizes="120px"
                        className="object-cover transition-transform group-hover:scale-105"
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {rtn.rejectionReason && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              <span className="font-semibold">
                {t("merchant.returns.rejectReasonLabel")}
              </span>{" "}
              {rtn.rejectionReason}
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-base font-bold text-gray-900">
              {t("merchant.returns.refundAmountLabel")}
            </span>
            <span className="text-base font-bold text-brand">
              {rtn.refundAmount != null && rtn.currency
                ? formatCurrency(rtn.refundAmount, rtn.currency, locale)
                : "—"}
            </span>
          </div>

          {rtn.refundStatus && rtn.refundStatus !== "NOT_REQUIRED" && (
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-600">
                {t("merchant.returns.refundStatusLabel")}
              </span>
              <Badge
                variant={
                  rtn.status === "APPROVED" && rtn.refundStatus === "PENDING"
                    ? "warning"
                    : (REFUND_STATUS_VARIANT[rtn.refundStatus] ?? "default")
                }
              >
                {rtn.status === "APPROVED" && rtn.refundStatus === "PENDING"
                  ? t("merchant.returns.refundStatusWaitingReturn")
                  : t(
                      REFUND_STATUS_LABEL[rtn.refundStatus] ??
                        "merchant.returns.refundStatusPending",
                    )}
              </Badge>
            </div>
          )}

          {rtn.refundFailureReason && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <span className="font-semibold">
                {t("merchant.returns.refundFailureReasonLabel")}
              </span>{" "}
              {rtn.refundFailureReason}
            </div>
          )}

          {(rtn.status === "APPROVED" ||
            rtn.status === "ITEM_RECEIVED") && (
            <div>
              <h4 className="mb-2 font-semibold text-gray-900">
                {t("merchant.returns.pickupStatus")}
              </h4>
              <ReturnPickupPanel
                rtn={rtn}
                onChanged={onChanged}
                onStatusChange={setPickupStatus}
              />
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-gray-300 pt-4">
            {rtn.status === "REQUESTED" && (
              <>
                <Button
                  variant="success"
                  onClick={() => setSubModal("approve")}
                >
                  {t("merchant.returns.btnApprove")}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => setSubModal("reject")}
                >
                  {t("merchant.returns.btnReject")}
                </Button>
              </>
            )}
            {rtn.status === "APPROVED" && pickupStatus === "DELIVERED" && (
              <Button
                variant="success"
                onClick={() => setSubModal("receive")}
              >
                {t("merchant.returns.btnItemReceived")}
              </Button>
            )}
          </div>
        </div>
      </Modal>
      {subModal === "approve" && (
        <ApproveModal
          rtn={rtn}
          onClose={() => setSubModal(null)}
          onSuccess={() => {
            setSubModal(null);
            onChanged?.();
            onClose();
          }}
        />
      )}
      {subModal === "reject" && (
        <RejectModal
          rtn={rtn}
          onClose={() => setSubModal(null)}
          onSuccess={() => {
            setSubModal(null);
            onChanged?.();
            onClose();
          }}
        />
      )}
      {subModal === "receive" && (
        <ReceiveModal
          rtn={rtn}
          onClose={() => setSubModal(null)}
          onSuccess={() => {
            setSubModal(null);
            onChanged?.();
            onClose();
          }}
        />
      )}
      <ImageLightbox
        src={preview}
        alt={t("merchant.returns.viewEvidence")}
        onClose={() => setPreview(null)}
      />
    </>
  );
}

function ApproveModal({
  rtn,
  onClose,
  onSuccess,
}: {
  rtn: OrderReturn;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const [refundAmount, setRefundAmount] = useState(
    rtn.refundAmount != null ? String(rtn.refundAmount) : "",
  );
  const [currency, setCurrency] = useState(rtn.currency ?? "VND");
  const [warehouseId, setWarehouseId] = useState(
    rtn.returnWarehouseId ?? "",
  );

  const { data: warehousePage, isLoading: warehousesLoading } = useQuery({
    queryKey: ["warehouse-options"],
    queryFn: () => warehouseService.listMine({ status: "ACTIVE", limit: 100 }),
  });
  const warehouses = warehousePage?.content ?? [];

  // Returns default to the warehouse that fulfilled the order; the select is
  // only an override for exceptions (closed warehouse, stock consolidation).
  const { data: order } = useQuery({
    queryKey: qk.order(rtn.orderId),
    queryFn: () => orderService.get(rtn.orderId),
  });
  const orderWarehouseIds = [
    ...new Set(
      (order?.items ?? [])
        .map((item) => item.warehouseId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  // A return covers the whole order, so it can only default to a warehouse when
  // every item was fulfilled by the same one. Otherwise the merchant must pick.
  const originalWarehouseId =
    orderWarehouseIds.length === 1 ? orderWarehouseIds[0] : null;
  const effectiveWarehouseId = warehouseId || originalWarehouseId || "";
  // Seeded returns were recorded with the order total, which includes shipping.
  // Keep the editable/prefilled amount inside the paid goods cap the backend
  // enforces, without overwriting the merchant's value on every keystroke.
  const maxRefund = order
    ? Math.max(0, order.totalAmount - (order.shippingFee ?? 0))
    : null;
  const parsedRefund = Number(refundAmount);
  const effectiveRefund =
    refundAmount === ""
      ? ""
      : String(
          maxRefund == null || !Number.isFinite(parsedRefund)
            ? parsedRefund || 0
            : Math.min(parsedRefund, maxRefund),
        );

  const mutation = useMutation({
    mutationFn: () =>
      orderReturnService.approve(rtn.returnId, {
        refundAmount: Number(effectiveRefund),
        currency,
        returnWarehouseId: effectiveWarehouseId || null,
      }),
    onSuccess: () => {
      toast.success(t("merchant.returns.toastApproved"));
      onSuccess();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("merchant.returns.approveModalTitle")}
      size="lg"
    >
      <div className="space-y-5">
        <section className="rounded-xl border border-gray-200 bg-gray-50 p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                {t("merchant.returns.orderLabel")}
              </p>
              <p className="mt-1 break-all font-mono text-sm font-semibold text-gray-900">
                {rtn.orderId}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                {t("merchant.returns.reasonTypeLabel")}
              </p>
              <div className="mt-1">
                <Badge
                  variant="info"
                  className={returnReasonBadgeClass(rtn.reasonType)}
                >
                  {t(returnReasonLabelKey(rtn.reasonType))}
                </Badge>
              </div>
            </div>
          </div>
          <div className="mt-4 border-t border-gray-200 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              {t("merchant.returns.reasonLabel")}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-gray-700">
              {rtn.reason}
            </p>
          </div>
        </section>

        <section className="space-y-3">
          <h4 className="text-sm font-semibold text-gray-900">
            {t("merchant.returns.refundSectionTitle")}
          </h4>
          <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                {t("merchant.returns.fieldRefundAmount")}
              </label>
              <input
                type="number"
                min="0"
                value={effectiveRefund}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="w-full rounded-xl border border-gray-400 bg-white px-4 py-2.5 text-sm font-medium text-gray-900 shadow-sm transition-all focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"
                placeholder="0"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                {t("merchant.returns.fieldCurrency")}
              </label>
              <input
                type="text"
                maxLength={3}
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-gray-400 bg-white px-4 py-2.5 text-sm font-medium uppercase text-gray-900 shadow-sm transition-all focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"
              />
            </div>
          </div>
        </section>

        <section>
          <Select
            label={t("merchant.returns.fieldWarehouse")}
            value={effectiveWarehouseId}
            onChange={setWarehouseId}
            options={warehouses.map((warehouse) => ({
              value: warehouse.warehouseId,
              label: warehouse.address ?? warehouse.warehouseId,
            }))}
            placeholder={
              warehousesLoading
                ? "…"
                : warehouses.length === 0
                  ? t("merchant.returns.noWarehouseOption")
                  : t("merchant.returns.selectWarehousePlaceholder")
            }
            disabled={warehousesLoading || warehouses.length === 0}
            required
          />
        </section>

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {t("merchant.returns.btnCancel")}
          </Button>
          <Button
            variant="success"
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={
              !effectiveRefund ||
              Number(effectiveRefund) < 0 ||
              !effectiveWarehouseId
            }
          >
            {t("merchant.returns.btnApprove")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function RejectModal({
  rtn,
  onClose,
  onSuccess,
}: {
  rtn: OrderReturn;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState("");

  const mutation = useMutation({
    mutationFn: () => orderReturnService.reject(rtn.returnId, reason.trim()),
    onSuccess: () => {
      toast.success(t("merchant.returns.toastRejected"));
      onSuccess();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("merchant.returns.rejectModalTitle")}
    >
      <div className="space-y-4">
        <p className="text-xs text-gray-600">
          {t("merchant.returns.rejectHint")}
        </p>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={4}
          placeholder={t("merchant.returns.rejectPlaceholder")}
          className="w-full px-3 py-2 border border-gray-400 rounded-lg text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        />
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {t("merchant.returns.btnCancel")}
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={!reason.trim()}
            className="bg-red-600 hover:bg-red-700"
          >
            {t("merchant.returns.btnReject")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function ReceiveModal({
  rtn,
  onClose,
  onSuccess,
}: {
  rtn: OrderReturn;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const [condition, setCondition] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      orderReturnService.confirmItemReceived(rtn.returnId, condition.trim()),
    onSuccess: () => {
      toast.success(t("merchant.returns.toastReceived"));
      onSuccess();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("merchant.returns.receiveModalTitle")}
    >
      <div className="space-y-4">
        <p className="text-xs text-gray-600">
          {t("merchant.returns.receiveHint")}
        </p>
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
          {t("merchant.returns.receiveRefundHint")}
        </p>
        <textarea
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          rows={4}
          placeholder={t("merchant.returns.receivePlaceholder")}
          className="w-full px-3 py-2 border border-gray-400 rounded-lg text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        />
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {t("merchant.returns.btnCancel")}
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={!condition.trim()}
          >
            {t("merchant.returns.btnConfirm")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
