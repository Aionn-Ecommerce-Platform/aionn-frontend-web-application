"use client";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Package } from "lucide-react";
import toast from "react-hot-toast";
import { AppImage, Badge, Button, Modal } from "@/shared/ui";
import {
  orderService,
  shippingService,
  paymentService,
  productService,
} from "@/lib/services";
import { qk } from "@/lib/query-keys";
import { getOrderStatus } from "@/lib/domain/status/order";
import { getPaymentStatus } from "@/lib/domain/status/payment";
import { getShipmentStatus } from "@/lib/domain/status/shipment";
import { getProductCoverImage } from "@/shared/lib/media";
import { formatVariantLabel } from "@/shared/lib/product-utils";
import { formatCurrency, formatDateTime } from "@/shared/lib/utils";
import { getErrorMessage } from "@/shared/lib/errors";
import { useTranslation } from "@/hooks";
import type { Order } from "@/types";
import { EditShippingModal } from "./EditShippingModal";

function shippingErrorMessage(
  err: unknown,
  t: (key: string) => string,
): string {
  const raw = getErrorMessage(err);
  if (/CircuitBreaker|shipping-carrier|carrier .*failed|SHIPMENT_CARRIER/i.test(raw)) {
    return t("merchant.orders.shipmentCarrierUnavailable");
  }
  if (
    /no matching (ward|province)|province not found|ward.*invalid|ph\u01b0\u1eddng\/x\u00e3/i.test(
      raw,
    )
  ) {
    return t("merchant.orders.shipmentAddressMismatch");
  }
  return raw;
}

export function OrderDetailModal({
  order,
  onClose,
}: {
  order: Order;
  onClose: () => void;
}) {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [currentStatus, setCurrentStatus] = useState(order.status);
  const [editingShipping, setEditingShipping] = useState(false);
  const [shipmentError, setShipmentError] = useState<string | null>(null);
  const status = getOrderStatus(currentStatus);

  const { data: shipments, isLoading: loadingShipments } = useQuery({
    queryKey: qk.shipments(order.orderId),
    queryFn: () => shippingService.listByOrder(order.orderId),
  });

  const {
    data: payments,
    isLoading: loadingPayments,
    isError: paymentsError,
  } = useQuery({
    queryKey: qk.payments(order.orderId),
    queryFn: () => paymentService.listByOrder(order.orderId),
  });

  const orderSkuIds = order.items.map((item) => item.skuId);
  const { data: orderProducts = [] } = useQuery({
    queryKey: ["order-products", order.orderId, orderSkuIds.join(",")],
    queryFn: () => productService.resolveBySkuIds(orderSkuIds),
    enabled: orderSkuIds.length > 0,
  });

  const skuLookup = new Map<
    string,
    {
      product: (typeof orderProducts)[number];
      variant: (typeof orderProducts)[number]["variants"][number];
    }
  >();
  orderProducts.forEach((product) => {
    product.variants.forEach((variant) => {
      skuLookup.set(variant.skuId, { product, variant });
    });
  });

  const shipment = shipments?.find((row) => row.status !== "CANCELLED") ?? null;
  const payment = payments && payments.length > 0 ? payments[0] : null;
  const paymentStatus = payment ? getPaymentStatus(payment.status) : null;

  const createShipmentMutation = useMutation({
    mutationFn: async () => {
      let rows = await shippingService.listByOrder(order.orderId);
      if (!rows.some((row) => row.status !== "CANCELLED")) {
        await shippingService.create({
          orderId: order.orderId,
          userId: order.userId,
          address: {
            fullName:
              order.recipientName ??
              t("merchant.orders.shipReceiverName", {
                id: order.userId.slice(0, 5),
              }),
            phone: order.recipientPhone ?? "0912345678",
            addressLine: order.recipientAddressLine ?? "79 Đường Láng",
            wardCode: order.recipientWardCode ?? "",
            districtId: order.recipientDistrictCode ?? "",
            provinceCode: order.recipientProvinceCode ?? "",
            countryCode: order.recipientCountryCode ?? "VN",
          },
          items: order.items.map((item) => ({
            skuId: item.skuId,
            qty: item.qty,
          })),
          codAmount: order.totalAmount,
          shippingFee: order.shippingFee,
          currency: order.currency,
        });
        rows = await shippingService.listByOrder(order.orderId);
      }

      for (const row of rows) {
        if (row.status === "REQUESTED") {
          await shippingService.register(row.shipmentId);
        }
      }
    },
    onSuccess: () => {
      setShipmentError(null);
      qc.invalidateQueries({ queryKey: qk.shipments(order.orderId) });
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["merchant-order-stats"] });
      toast.success(t("merchant.orders.toastShipmentRegistered"));
    },
    onError: (err) => {
      const message = shippingErrorMessage(err, t);
      setShipmentError(message);
      toast.error(message);
    },
  });

  const registerShipmentMutation = useMutation({
    mutationFn: (shipmentId: string) => shippingService.register(shipmentId),
    onSuccess: () => {
      setShipmentError(null);
      qc.invalidateQueries({ queryKey: qk.shipments(order.orderId) });
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["merchant-order-stats"] });
      toast.success(t("merchant.orders.toastShipmentRegistered"));
    },
    onError: (err) => {
      const message = shippingErrorMessage(err, t);
      setShipmentError(message);
      toast.error(message);
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => orderService.confirmPreparation(order.orderId),
    onSuccess: () => {
      setCurrentStatus("PREPARING");
      setShipmentError(null);
      qc.invalidateQueries({ queryKey: qk.shipments(order.orderId) });
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["merchant-order-stats"] });
      toast.success(t("merchant.orders.toastConfirmed"));
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const rejectMutation = useMutation({
    mutationFn: () =>
      orderService.rejectByMerchant(
        order.orderId,
        t("merchant.orders.rejectReasonDefault"),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["merchant-order-stats"] });
      toast.success(t("merchant.orders.toastRejected"));
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const completeOrderMutation = useMutation({
    mutationFn: () => orderService.complete(order.orderId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      toast.success(t("merchant.orders.toastCompleted"));
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const busy =
    confirmMutation.isPending ||
    rejectMutation.isPending ||
    createShipmentMutation.isPending ||
    registerShipmentMutation.isPending ||
    completeOrderMutation.isPending;

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={t("merchant.orders.detailTitle")}
      size="full"
    >
      <div className="space-y-6 max-h-[80vh] overflow-y-auto pr-2">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-gray-500">
              {t("merchant.orders.detailOrderId")}
            </p>
            <p className="font-mono font-semibold text-gray-900">
              {order.orderId}
            </p>
          </div>
          <div>
            <p className="text-gray-500">
              {t("merchant.orders.detailOrderDate")}
            </p>
            <p className="font-medium text-gray-900">
              {formatDateTime(order.createdAt, locale)}
            </p>
          </div>
          <div>
            <p className="text-gray-500">
              {t("merchant.orders.detailCustomer")}
            </p>
            <p className="font-medium text-gray-900">
              {order.recipientName ?? order.userId}
              {order.recipientPhone ? (
                <span className="ml-2 text-xs text-gray-500">
                  · {order.recipientPhone}
                </span>
              ) : null}
            </p>
          </div>
          <div>
            <p className="text-gray-500">{t("merchant.orders.detailStatus")}</p>
            <Badge
              variant={status?.variant ?? "default"}
              className="!mt-1 !rounded-full !px-3 !py-1 !text-xs"
            >
              {status ? t(status.labelKey) : currentStatus}
            </Badge>
          </div>
        </div>

        {order.note && (
          <div className="mt-4 rounded-lg border border-amber-100 bg-amber-50 p-3 text-sm text-amber-900">
            <span className="font-semibold">{t("orders.deliveryNote")}:</span>{" "}
            {order.note}
          </div>
        )}

        <div className="border-t border-gray-300 pt-4">
          <h4 className="font-semibold text-gray-900 mb-2">
            {t("merchant.orders.detailProducts")}
          </h4>
          <div className="space-y-2">
            <div className="divide-y divide-gray-200">
              {order.items.map((item) => {
                const lookup = skuLookup.get(item.skuId);
                const product = lookup?.product;
                const variant = lookup?.variant;
                const variantLabel =
                  item.variantLabel ??
                  formatVariantLabel(variant?.attributeValues);
                const image =
                  item.imageUrl ??
                  (product
                    ? getProductCoverImage(product.imageList)
                    : undefined);
                const displayName =
                  item.productName ?? product?.name ?? item.skuId;
                return (
                  <div
                    key={item.skuId}
                    className="flex gap-3 py-2 first:pt-0 last:pb-0"
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                      {image ? (
                        <AppImage
                          src={image}
                          alt={displayName}
                          width={56}
                          height={56}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-gray-300">
                          <Package size={20} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold text-gray-900">
                        {displayName}
                      </p>
                      {variantLabel && (
                        <p className="mt-0.5 text-xs text-gray-500">
                          {variantLabel}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-gray-400">
                        x{item.qty} ·{" "}
                        {formatCurrency(item.unitPrice, order.currency, locale)}
                      </p>
                    </div>
                    <span className="ml-2 shrink-0 text-sm font-semibold text-gray-900">
                      {formatCurrency(
                        item.unitPrice * item.qty,
                        order.currency,
                        locale,
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-sm font-medium pt-2">
              <span className="text-gray-900">
                {t("merchant.orders.detailShippingFee")}
              </span>
              <span>
                {formatCurrency(order.shippingFee, order.currency, locale)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold pt-2 text-gray-900">
              <span>{t("merchant.orders.detailGrandTotal")}</span>
              <span className="text-brand">
                {formatCurrency(order.totalAmount, order.currency, locale)}
              </span>
            </div>
          </div>
        </div>

        <div className="border-t border-gray-300 pt-4">
          <h4 className="font-semibold text-gray-900 mb-2">
            {t("merchant.orders.detailPayment")}
          </h4>
          {loadingPayments && !payment ? (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 size={16} className="animate-spin" />{" "}
              {t("merchant.orders.loadingPayment")}
            </div>
          ) : paymentsError && !payment ? (
            <p className="text-sm text-rose-600">
              {t("merchant.orders.paymentLoadFailed")}
            </p>
          ) : payment ? (
            <div className="bg-gray-200 rounded-md p-4 text-sm space-y-2">
              <div className="flex justify-between">
                <span className="text-gray-500">
                  {t("merchant.orders.paymentTxnId")}
                </span>
                <span className="font-mono text-gray-900">
                  {payment.paymentId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">
                  {t("merchant.orders.paymentMethod")}
                </span>
                <span className="font-medium text-gray-900">
                  {payment.gateway}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">
                  {t("merchant.orders.paymentStatus")}
                </span>
                {paymentStatus ? (
                  <Badge
                    variant={paymentStatus.variant}
                    className="!rounded-full !px-3 !py-1 !text-xs"
                  >
                    {t(paymentStatus.labelKey)}
                  </Badge>
                ) : null}
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">
                  {t("merchant.orders.paymentAmount")}
                </span>
                <span className="font-semibold text-gray-900">
                  {formatCurrency(payment.amount, payment.currency, locale)}
                </span>
              </div>
              {payment.paidAt ? (
                <div className="flex justify-between">
                  <span className="text-gray-500">
                    {t("merchant.orders.paidAt")}
                  </span>
                  <span className="text-gray-900">
                    {formatDateTime(payment.paidAt, locale)}
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-gray-500">
              {t("merchant.orders.paymentEmpty")}
            </p>
          )}
        </div>

        <div className="border-t border-gray-300 pt-4">
          <h4 className="font-semibold text-gray-900 mb-2">
            {t("merchant.orders.detailShipping")}
          </h4>
          {loadingShipments ? (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 size={16} className="animate-spin" />{" "}
              {t("merchant.orders.loadingShipping")}
            </div>
          ) : shipment ? (
            <div className="space-y-4">
              <div className="bg-gray-200 rounded-md p-4 text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-500">
                    {t("merchant.orders.shipmentId")}
                  </span>
                  <span className="font-mono text-gray-900">
                    {shipment.shipmentId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">
                    {t("merchant.orders.trackingCode")}
                  </span>
                  <span className="font-mono font-semibold text-gray-900">
                    {shipment.trackingCode ||
                      t("merchant.orders.trackingNotRegistered")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">
                    {t("merchant.orders.shipmentStatus")}
                  </span>
                  <Badge
                    variant={getShipmentStatus(shipment.status).variant}
                    className="!rounded-full !px-3 !py-1 !text-xs"
                  >
                    {t(getShipmentStatus(shipment.status).labelKey)}
                  </Badge>
                </div>
                {shipment.labelUrl && (
                  <div className="flex justify-between pt-2">
                    <span className="text-gray-500">
                      {t("merchant.orders.shippingLabel")}
                    </span>
                    <a
                      href={shipment.labelUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-brand hover:underline font-medium"
                    >
                      {t("merchant.orders.downloadLabel")}
                    </a>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-gray-500">
                {t("merchant.orders.shipmentEmpty")}
              </p>
              {currentStatus === "PREPARING" && (
                <p className="text-xs text-amber-600">
                  {t("merchant.orders.shipmentRetryHint")}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-gray-300 pt-4">
          <div className="flex flex-wrap justify-end gap-2">
            {currentStatus === "APPROVED" && (
              <>
                <Button
                  variant="success"
                  onClick={() => confirmMutation.mutate()}
                  loading={confirmMutation.isPending}
                  disabled={busy}
                >
                  {t("merchant.orders.btnConfirm")}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => rejectMutation.mutate()}
                  loading={rejectMutation.isPending}
                  disabled={busy}
                >
                  {t("merchant.orders.btnReject")}
                </Button>
              </>
            )}
            {(currentStatus === "APPROVED" ||
              currentStatus === "PREPARING") && (
              <Button
                variant="outline"
                onClick={() => setEditingShipping(true)}
                disabled={busy}
              >
                {t("merchant.orders.btnEditShipping")}
              </Button>
            )}
            {currentStatus === "PREPARING" && !shipment && (
              <Button
                onClick={() => createShipmentMutation.mutate()}
                loading={createShipmentMutation.isPending}
                disabled={busy}
              >
                {shipmentError
                  ? t("merchant.orders.btnRetryShipment")
                  : t("merchant.orders.btnCreateShipment")}
              </Button>
            )}
            {shipment?.status === "REQUESTED" && (
              <Button
                onClick={() =>
                  registerShipmentMutation.mutate(shipment.shipmentId)
                }
                loading={registerShipmentMutation.isPending}
                disabled={busy}
              >
                {t("merchant.orders.btnRegisterCarrier")}
              </Button>
            )}
            {(currentStatus === "SHIPPED" ||
              currentStatus === "DELIVERED" ||
              (shipment?.status === "DELIVERED" &&
                currentStatus !== "COMPLETED")) && (
              <Button
                variant="success"
                onClick={() => completeOrderMutation.mutate()}
                loading={completeOrderMutation.isPending}
                disabled={busy}
              >
                {t("merchant.orders.btnComplete")}
              </Button>
            )}
          </div>
          {shipmentError && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{shipmentError}</span>
            </div>
          )}
        </div>
      </div>

      {editingShipping && (
        <EditShippingModal
          order={order}
          onClose={() => setEditingShipping(false)}
          onSuccess={() => {
            setEditingShipping(false);
            qc.invalidateQueries({ queryKey: qk.shipments(order.orderId) });
            qc.invalidateQueries({ queryKey: ["orders"] });
          }}
        />
      )}
    </Modal>
  );
}
