"use client";

import Link from "next/link";
import Image from "next/image";
import { Suspense, use, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useQueries,
  useQuery,
  useQueryClient,
  useMutation,
} from "@tanstack/react-query";
import {
  Package,
  Truck,
  CheckCircle,
  Clock,
  MapPin,
  Loader2,
  PackageX,
  ArrowLeft,
  Copy,
  Check,
  Star,
  RotateCcw,
} from "lucide-react";
import toast from "react-hot-toast";
import { Button, Badge, EmptyState, ConfirmDialog } from "@/shared/ui";
import AuthGuard from "@/components/auth/AuthGuard";
import MemberPageLayout from "@/components/layout/MemberPageLayout";
import { getProductCoverImage } from "@/shared/lib/media";
import {
  orderService,
  orderReturnService,
  shippingService,
  productService,
  addressService,
  geographyService,
  paymentMethodService,
  paymentService,
  reviewService,
} from "@/lib/services";
import { qk } from "@/lib/query-keys";
import { getOrderStatus } from "@/lib/domain/status/order";
import { getRefundState } from "@/lib/domain/status/refund";
import { formatVariantLabel } from "@/shared/lib/product-utils";
import {
  addressContainsProvince,
  getLocalizedAddress,
  removeTones,
  resolveProvinceName,
} from "@/shared/lib/address-utils";
import { productPath } from "@/shared/lib/product-url";
import { formatCurrency, formatDateTime } from "@/shared/lib/utils";
import { getErrorMessage } from "@/shared/lib/errors";
import { useMerchantNameMap, useTranslation } from "@/hooks";
import { useAuthStore } from "@/stores";
import OrderShipmentPanel from "./OrderShipmentPanel";
import RateOrderItem from "./RateOrderItem";
import RateOrderDialog, { type OrderSkuLookup } from "../list/RateOrderDialog";

const STATUS_FLOW: Array<{
  key: string;
  labelKey: string;
  icon: typeof Package;
  matches: string[];
}> = [
  {
    key: "PLACED",
    labelKey: "orders.statusPlaced",
    icon: Package,
    matches: ["PLACED", "PENDING", "APPROVED"],
  },
  {
    key: "PREPARING",
    labelKey: "orders.statusPreparing",
    icon: Clock,
    matches: ["PREPARING"],
  },
  {
    key: "SHIPPED",
    labelKey: "orders.statusShipped",
    icon: Truck,
    matches: ["SHIPPED", "DELIVERED"],
  },
  {
    key: "COMPLETED",
    labelKey: "orders.orderReceived",
    icon: CheckCircle,
    matches: ["COMPLETED"],
  },
  {
    key: "TO_RATE",
    labelKey: "orders.statusToRate",
    icon: Star,
    matches: ["COMPLETED"],
  },
];

function OrderDetailInner({ id }: { id: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { t, locale } = useTranslation();
  const merchantNameById = useMerchantNameMap();
  const currentUserId = useAuthStore((state) => state.user?.userId);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [orderIdCopied, setOrderIdCopied] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const fromTab = searchParams.get("fromTab") || searchParams.get("tab");
  const fromPage = searchParams.get("fromPage");

  const { data: order, isLoading } = useQuery({
    queryKey: qk.order(id),
    queryFn: () => orderService.get(id),
    // A just-placed online order is PENDING until the payment event approves it.
    refetchInterval: (query) =>
      query.state.data?.status === "PENDING" ? 3000 : false,
  });

  const { data: myReturns, isLoading: returnsLoading } = useQuery({
    queryKey: ["returns", "mine", "order-detail"],
    queryFn: () => orderReturnService.listMine(200),
    enabled: Boolean(order?.orderId),
  });

  const activeReturn = myReturns?.find(
    (item) =>
      item.orderId === order?.orderId &&
      ["REQUESTED", "APPROVED", "ITEM_RECEIVED"].includes(item.status),
  );

  const orderReturns = useMemo(
    () =>
      (myReturns ?? []).filter(
        (item) => item.orderId === order?.orderId && item.status !== "REJECTED",
      ),
    [myReturns, order?.orderId],
  );

  const returnItemQueries = useQueries({
    queries: orderReturns.map((item) => ({
      queryKey: ["returns", "items", item.returnId],
      queryFn: () => orderReturnService.getItems(item.returnId),
    })),
  });

  const { data: shipments } = useQuery({
    queryKey: qk.shipments(id),
    queryFn: () => shippingService.listByOrder(id),
    enabled: !!order,
  });

  const orderSkuIds = order?.items.map((it) => it.skuId) ?? [];
  const { data: orderProducts = [] } = useQuery({
    queryKey: ["order-products", id, orderSkuIds.join(",")],
    queryFn: () => productService.resolveBySkuIds(orderSkuIds),
    enabled: !!order && orderSkuIds.length > 0,
  });

  const { data: addresses = [] } = useQuery({
    queryKey: qk.addresses,
    queryFn: () => addressService.list(),
    enabled: !!order,
  });

  const { data: paymentMethod } = useQuery({
    queryKey: ["payment-method", order?.paymentMethodId],
    queryFn: () => paymentMethodService.get(order!.paymentMethodId!),
    enabled:
      !!order?.paymentMethodId &&
      !["VNPAY", "COD"].includes(order.paymentMethodId.toUpperCase()),
  });

  const skuLookup = new Map<
    string,
    {
      product: (typeof orderProducts)[number];
      variant: (typeof orderProducts)[number]["variants"][number];
    }
  >();
  orderProducts.forEach((p) => {
    p.variants.forEach((v) => {
      skuLookup.set(v.skuId, { product: p, variant: v });
    });
  });

  const rateLookup: OrderSkuLookup = new Map();
  orderProducts.forEach((product) => {
    product.variants.forEach((variant, variantIdx) => {
      rateLookup.set(variant.skuId, { product, variantIdx });
    });
  });

  const { data: myReviews } = useQuery({
    queryKey: qk.myReviews,
    queryFn: () => reviewService.getAllMyReviews(),
    enabled: order?.status === "COMPLETED",
  });

  const reviewedSkus = new Set<string>();
  myReviews?.forEach((review) => {
    if (
      review.orderId === order?.orderId &&
      review.skuId &&
      review.status !== "DELETED"
    ) {
      reviewedSkus.add(`${review.orderId}:${review.skuId}`);
    }
  });

  const returnedQtyBySku = new Map<string, number>();
  orderReturns.forEach((ret, index) => {
    (returnItemQueries[index]?.data ?? []).forEach((item) => {
      returnedQtyBySku.set(
        item.skuId,
        (returnedQtyBySku.get(item.skuId) ?? 0) + item.qty,
      );
    });
  });

  const hasUnreviewedItem = (order?.items ?? []).some((item) => {
    if (reviewedSkus.has(`${order?.orderId}:${item.skuId}`)) {
      return false;
    }
    return (returnedQtyBySku.get(item.skuId) ?? 0) < item.qty;
  });

  const orderAddress =
    addresses.find((a) => a.addressId === order?.addressId) ?? null;

  const { data: provinces = [] } = useQuery({
    queryKey: qk.provinces("VN"),
    queryFn: () => geographyService.listProvinces("VN"),
  });

  const shipment = shipments && shipments.length > 0 ? shipments[0] : null;

  const { data: payment } = useQuery({
    queryKey: ["order-payment", order?.paymentId],
    queryFn: () => paymentService.get(order!.paymentId!),
    enabled: !!order?.paymentId,
  });

  const refundState = getRefundState(order, payment);

  const { subtotal, discount } = useMemo(() => {
    if (!order) return { subtotal: 0, discount: 0 };
    const itemsSubtotal = (order.items ?? []).reduce(
      (sum, it) => sum + (it.unitPrice ?? 0) * (it.qty ?? 0),
      0,
    );
    const computedDiscount = Math.max(
      0,
      itemsSubtotal + (order.shippingFee ?? 0) - (order.totalAmount ?? 0),
    );
    return { subtotal: itemsSubtotal, discount: computedDiscount };
  }, [order]);

  const deliveryInfo = useMemo(() => {
    const recipientName =
      order?.recipientName?.trim() || orderAddress?.contactName?.trim() || null;
    const recipientPhone =
      order?.recipientPhone?.trim() || orderAddress?.phone?.trim() || null;

    let addressLine = order?.recipientAddressLine?.trim() || null;

    if (locale === "en") {
      if (orderAddress) {
        // The stored snapshot is always Vietnamese. Render the address book
        // entry in English so the detail page matches the rest of the UI.
        addressLine = getLocalizedAddress(orderAddress, locale);
      } else if (addressLine) {
        // No address-book row (for example an order created through UCP). The
        // street name itself is data, but we can still transliterate it so the
        // English UI does not mix Vietnamese diacritics with an English province.
        const transliterated = removeTones(addressLine);
        const prov = resolveProvinceName(
          order?.recipientProvinceCode,
          provinces,
          locale,
        );
        addressLine =
          prov && !addressContainsProvince(transliterated, prov)
            ? `${transliterated}, ${prov}`
            : transliterated;
      }
    } else if (addressLine) {
      const prov = resolveProvinceName(
        order?.recipientProvinceCode,
        provinces,
        locale,
      );
      if (prov && !addressContainsProvince(addressLine, prov)) {
        addressLine = `${addressLine}, ${prov}`;
      }
    } else if (orderAddress) {
      addressLine =
        orderAddress.fullAddress ||
        [
          orderAddress.detailAddress,
          orderAddress.wardName,
          orderAddress.districtName,
          orderAddress.provinceName,
        ]
          .filter(Boolean)
          .join(", ");
    }

    const hasInfo = Boolean(recipientName || recipientPhone || addressLine);

    return {
      hasInfo,
      recipientName,
      recipientPhone,
      addressLine,
    };
  }, [order, orderAddress, provinces, locale]);

  const cancelMutation = useMutation({
    mutationFn: () => orderService.cancel(id, t("orders.cancelReasonCustomer")),
    onSuccess: (next) => {
      qc.setQueryData(qk.order(id), next);
      qc.invalidateQueries({ queryKey: ["orders"] });
      toast.success(t("orders.orderCancelledSuccess"));
      setConfirmCancel(false);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const completeMutation = useMutation({
    mutationFn: () => orderService.complete(id),
    onSuccess: (next) => {
      qc.setQueryData(qk.order(id), next);
      qc.invalidateQueries({ queryKey: ["orders"] });
      toast.success(t("orders.completeSuccess"));
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, t("orders.completeFailed")));
      void qc.invalidateQueries({ queryKey: qk.order(id) });
      void qc.invalidateQueries({ queryKey: ["orders"] });
    },
  });

  if (isLoading) {
    return (
      <MemberPageLayout>
        <div className="min-h-[60vh] flex justify-center items-center">
          <Loader2 className="animate-spin text-brand" size={32} />
        </div>
      </MemberPageLayout>
    );
  }

  if (!order) {
    return (
      <MemberPageLayout>
        <div className="py-12">
          <EmptyState
            icon={PackageX}
            title={t("orders.notFound")}
            description={t("orders.notFoundDesc")}
            action={
              <Link href="/orders">
                <Button variant="outline">{t("products.backToList")}</Button>
              </Link>
            }
          />
        </div>
      </MemberPageLayout>
    );
  }

  const toRateStepIdx = STATUS_FLOW.length - 1;
  const currentStepIdx =
    order.status === "COMPLETED"
      ? toRateStepIdx
      : STATUS_FLOW.findIndex((s) => s.matches.includes(order.status));
  const canOpenRate = order.status === "COMPLETED" && hasUnreviewedItem;
  const cfg = getOrderStatus(order.status);
  const canCancel =
    order.status === "PLACED" ||
    order.status === "PENDING" ||
    order.status === "APPROVED" ||
    order.status === "PREPARING";
  const canReturn =
    order.status === "COMPLETED" && !returnsLoading && !activeReturn;
  const canConfirmReceived =
    order.status === "SHIPPED" &&
    (!currentUserId || order.userId === currentUserId);

  const paymentMethodLabel = (() => {
    const pm = order.paymentMethodId?.toUpperCase();
    const gw = payment?.gateway?.toUpperCase();
    if (pm === "VNPAY" || gw === "VNPAY") return "VNPAY";
    if (pm === "COD" || gw === "COD") return t("checkout.cod");
    if (pm === "STRIPE" || gw === "STRIPE") return t("orders.stripeCard");
    if (paymentMethod) {
      return `${paymentMethod.provider}${
        paymentMethod.last4Digits ? ` •••• ${paymentMethod.last4Digits}` : ""
      }`;
    }
    if (gw) return gw;
    return pm ?? t("orders.noPaymentMethod");
  })();

  const handleBack = () => {
    let targetTab = fromTab;
    if (!targetTab && order) {
      if (["PENDING", "APPROVED", "PLACED"].includes(order.status)) {
        targetTab = "PENDING,APPROVED";
      } else if (order.status === "PREPARING") {
        targetTab = "PREPARING";
      } else if (["SHIPPED", "DELIVERED"].includes(order.status)) {
        targetTab = "SHIPPED";
      } else if (order.status === "COMPLETED") {
        targetTab = "COMPLETED";
      } else if (["CANCELLED", "REJECTED"].includes(order.status)) {
        targetTab = "CANCELLED,REJECTED";
      }
    }

    const params = new URLSearchParams();
    if (targetTab && targetTab !== "all") {
      params.set("tab", targetTab);
    }
    if (fromPage && fromPage !== "1") {
      params.set("page", fromPage);
    }
    params.set("focus", order.orderId);
    router.push(`/orders?${params.toString()}`);
  };
  const handleCopyOrderId = () => {
    navigator.clipboard
      .writeText(order.orderId)
      .then(() => {
        setOrderIdCopied(true);
        toast.success(t("orders.copiedToast"));
        setTimeout(() => setOrderIdCopied(false), 2000);
      })
      .catch((err) => toast.error(getErrorMessage(err)));
  };

  return (
    <MemberPageLayout>
      <button
        type="button"
        onClick={handleBack}
        className="inline-flex items-center gap-2 text-sm sm:text-base text-gray-600 hover:text-gray-950 mb-6 transition-colors cursor-pointer group font-bold"
      >
        <ArrowLeft
          size={16}
          className="text-gray-500 group-hover:text-gray-950 group-hover:-translate-x-0.5 transition-transform"
        />
        <span>{t("orders.backToOrders")}</span>
      </button>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-950 tracking-tight">
            {t("orders.orderDetails")}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 mt-2 text-sm sm:text-base text-gray-950">
            <span className="font-medium">{t("orders.orderId")}:</span>
            <span className="font-mono font-semibold text-gray-950">
              {order.orderId}
            </span>
            <button
              type="button"
              onClick={handleCopyOrderId}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-gray-400 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-950 cursor-pointer"
              title={t("orders.copyCode")}
              aria-label={t("orders.copyCode")}
            >
              {orderIdCopied ? (
                <Check size={14} className="text-emerald-600" />
              ) : (
                <Copy size={14} />
              )}
            </button>
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${cfg?.dot ?? "bg-gray-500"}`}
              aria-hidden="true"
            />
            <span className="font-medium text-gray-950">
              {formatDateTime(
                order.createdAt,
                locale === "vi" ? "vi-VN" : "en-US",
              )}
            </span>
          </div>
        </div>
        {cfg && (
          <Badge
            variant={cfg.variant}
            className="self-start sm:self-auto !rounded-full !px-3 !py-1 !text-sm"
          >
            {t(cfg.labelKey)}
          </Badge>
        )}
      </div>

      {refundState.kind !== "none" && (
        <div
          className={`mb-6 flex items-start gap-3 rounded-2xl border p-4 ${
            refundState.kind === "refunded"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <RotateCcw size={20} className="mt-0.5 shrink-0" />
          <div className="text-sm">
            <p className="font-bold">
              {refundState.kind === "refunded"
                ? t("orders.refunded")
                : refundState.kind === "partial"
                  ? t("orders.refundPartial")
                  : t("orders.refundPending")}
            </p>
            <p className="mt-1">
              {refundState.kind === "refunded"
                ? t("orders.refundedDesc", {
                    amount: formatCurrency(refundState.amount, order.currency),
                  })
                : refundState.kind === "partial"
                  ? t("orders.refundPartialDesc", {
                      refunded: formatCurrency(
                        refundState.refunded,
                        order.currency,
                      ),
                      remaining: formatCurrency(
                        refundState.remaining,
                        order.currency,
                      ),
                    })
                  : t("orders.refundPendingDesc", {
                      amount: formatCurrency(
                        refundState.amount,
                        order.currency,
                      ),
                    })}
            </p>
          </div>
        </div>
      )}

      {order.status !== "CANCELLED" && order.status !== "REJECTED" && (
        <div className="bg-white rounded-2xl border border-gray-400 p-6 mb-6 shadow-xs">
          <div className="flex items-center justify-between">
            {STATUS_FLOW.map((step, i) => {
              const Icon = step.icon;
              const done = i <= currentStepIdx;
              const isRateStep = step.key === "TO_RATE";
              const labelKey =
                isRateStep && !hasUnreviewedItem
                  ? "orders.statusRated"
                  : step.labelKey;
              const stepContent = (
                <>
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                      done
                        ? "bg-gray-950 text-white shadow-xs"
                        : "bg-gray-100 text-gray-400"
                    } ${
                      isRateStep && canOpenRate ? "group-hover:scale-105" : ""
                    }`}
                  >
                    <Icon size={18} />
                  </div>
                  <span
                    className={`text-sm mt-2.5 font-semibold ${
                      done ? "text-gray-950 font-bold" : "text-gray-400"
                    }`}
                  >
                    {t(labelKey)}
                  </span>
                </>
              );
              return (
                <div
                  key={step.key}
                  className="flex-1 flex flex-col items-center relative"
                >
                  {isRateStep && canOpenRate ? (
                    <button
                      type="button"
                      onClick={() => setRateOpen(true)}
                      className="group flex cursor-pointer flex-col items-center"
                      title={t("orders.rate")}
                    >
                      {stepContent}
                    </button>
                  ) : (
                    <div className="flex flex-col items-center">
                      {stepContent}
                    </div>
                  )}
                  {i < STATUS_FLOW.length - 1 && (
                    <div
                      className={`absolute top-5 left-[55%] w-[90%] h-0.5 transition-colors ${
                        i < currentStepIdx ? "bg-gray-950" : "bg-gray-200"
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {shipment && (
        <OrderShipmentPanel shipment={shipment} deliveryInfo={deliveryInfo} />
      )}

      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-gray-400 p-6 shadow-xs">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 items-center justify-center text-brand shrink-0">
                <Package size={24} />
              </div>
              <Link
                href={`/merchants/${order.merchantId}`}
                className="truncate text-base sm:text-lg font-bold text-gray-950 transition-colors hover:text-brand"
              >
                {merchantNameById.get(order.merchantId) ?? t("orders.store")}
              </Link>
            </div>
          </div>
          <p className="text-sm font-semibold uppercase tracking-wider text-gray-950 mb-2">
            {t("orders.products")}
          </p>
          <div className="space-y-3">
            <div className="divide-y divide-gray-100">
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
                const displayName = item.productName ?? product?.name;
                const originalUnit = item.originalUnitPrice;
                const hasDiscount =
                  originalUnit != null && originalUnit > item.unitPrice;
                const lineTotal = item.unitPrice * item.qty;
                const originalLineTotal = hasDiscount
                  ? originalUnit * item.qty
                  : null;
                return (
                  <div key={item.skuId} className="flex gap-3.5 py-2.5">
                    <div className="w-16 h-16 rounded-xl bg-gray-50 border border-gray-400 flex-shrink-0 overflow-hidden relative p-1">
                      {image ? (
                        <Image
                          src={image}
                          alt={displayName ?? item.skuId}
                          fill
                          sizes="64px"
                          className="object-contain p-1"
                          unoptimized
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-300">
                          <Package size={20} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      {product ? (
                        <Link
                          href={productPath(product)}
                          className="text-base font-semibold text-gray-900 hover:text-brand line-clamp-2 transition-colors"
                        >
                          {displayName}
                        </Link>
                      ) : (
                        <p className="text-base font-semibold text-gray-900 truncate">
                          {displayName ?? `SKU: ${item.skuId}`}
                        </p>
                      )}
                      {variantLabel && (
                        <p className="text-sm text-gray-500 mt-0.5">
                          {variantLabel}
                        </p>
                      )}
                      <p className="text-sm text-gray-400 font-mono mt-0.5">
                        x{item.qty}
                      </p>
                      {product && (
                        <RateOrderItem
                          orderId={order.orderId}
                          skuId={item.skuId}
                          productId={product.productId}
                          productName={displayName ?? product.name}
                        />
                      )}
                    </div>
                    <div className="ml-3 flex shrink-0 items-baseline justify-end gap-2 whitespace-nowrap">
                      {originalLineTotal != null && (
                        <span className="text-sm text-gray-400 line-through">
                          {formatCurrency(originalLineTotal, order.currency)}
                        </span>
                      )}
                      <span
                        className={`text-base font-extrabold ${
                          hasDiscount
                            ? "bg-gradient-to-r from-purple-700 via-fuchsia-600 to-indigo-700 bg-clip-text text-transparent"
                            : "text-gray-950"
                        }`}
                      >
                        {formatCurrency(lineTotal, order.currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 divide-y divide-gray-300 text-sm sm:text-base">
              <div className="flex items-center justify-between py-3">
                <span className="text-gray-900">{t("cart.subtotal")}</span>
                <span className="text-gray-900">
                  {formatCurrency(subtotal, order.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-gray-900">{t("cart.shippingFee")}</span>
                <span className="text-gray-900">
                  {formatCurrency(order.shippingFee, order.currency)}
                </span>
              </div>
              {discount > 0 && (
                <div className="flex items-center justify-between py-3">
                  <span className="text-gray-900">{t("cart.discount")}</span>
                  <span className="text-gray-900">
                    -{formatCurrency(discount, order.currency)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between py-4">
                <span className="text-base text-gray-900">
                  {t("cart.total")}
                </span>
                <span className="text-lg font-extrabold text-gray-950 sm:text-xl">
                  {formatCurrency(order.totalAmount, order.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-gray-900">
                  {t("orders.paymentMethod")}
                </span>
                <span className="text-right text-gray-900">
                  {paymentMethodLabel}
                </span>
              </div>
              {payment?.invoiceUrl && (
                <div className="py-3 text-right">
                  <a
                    href={payment.invoiceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-brand underline underline-offset-2 hover:text-brand-strong"
                  >
                    {t("orders.downloadInvoice")}
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {!shipment && (
            <div className="bg-white rounded-2xl border border-gray-400 p-6 shadow-xs">
              <h3 className="font-bold text-gray-950 mb-3 flex items-center gap-2 text-base">
                <span className="flex h-10 w-10 items-center justify-center text-brand shrink-0">
                  <MapPin size={24} />
                </span>
                {t("orders.deliverySection")}
              </h3>
              {deliveryInfo.hasInfo ? (
                <div className="text-base space-y-2">
                  {deliveryInfo.recipientName && (
                    <p className="text-gray-700">
                      <span className="font-medium text-gray-500">
                        {t("orders.recipientName")}:
                      </span>{" "}
                      <span className="font-semibold text-gray-900">
                        {deliveryInfo.recipientName}
                      </span>
                    </p>
                  )}
                  {deliveryInfo.recipientPhone && (
                    <p className="text-gray-700">
                      <span className="font-medium text-gray-500">
                        {t("orders.recipientPhone")}:
                      </span>{" "}
                      <span className="font-semibold text-gray-900 font-mono">
                        {deliveryInfo.recipientPhone}
                      </span>
                    </p>
                  )}
                  {deliveryInfo.addressLine && (
                    <div className="flex items-start gap-2 text-gray-700">
                      <p>
                        <span className="font-medium text-gray-500">
                          {t("orders.recipientAddress")}:
                        </span>{" "}
                        <span className="font-semibold text-gray-900">
                          {deliveryInfo.addressLine}
                        </span>
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-2 text-base text-gray-600">
                  <MapPin
                    size={16}
                    className="text-gray-400 mt-0.5 flex-shrink-0"
                  />
                  <span>
                    {order.addressId
                      ? `${t("orders.addressHash")} #${order.addressId.slice(0, 8)}`
                      : t("orders.noShippingAddress")}
                  </span>
                </div>
              )}
              {order.note && (
                <div className="mt-3 rounded-xl border border-amber-100 bg-amber-50 p-3 text-base text-amber-900">
                  <span className="font-semibold">
                    {t("orders.deliveryNote")}:
                  </span>{" "}
                  {order.note}
                </div>
              )}
              {order.shippingService && (
                <p className="mt-2 text-sm text-gray-500">
                  {t("orders.shippingService")}:{" "}
                  <span className="font-semibold text-gray-700">
                    {order.shippingService}
                  </span>
                </p>
              )}
            </div>
          )}
          {activeReturn && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800">
              {t("orders.returns.activeReturnExists")}{" "}
              <Link
                href={`/orders?tab=RETURNS&highlight=${activeReturn.returnId}`}
                className="underline underline-offset-2 transition-colors hover:text-amber-950"
              >
                {t("orders.returns.viewRequest")}
              </Link>
            </div>
          )}
          <div className="flex gap-3">
            {canConfirmReceived && (
              <Button
                variant="primary"
                size="sm"
                className="flex-1 rounded-xl bg-gray-950 hover:bg-black text-white font-bold"
                onClick={() => completeMutation.mutate()}
                loading={completeMutation.isPending}
              >
                {t("orders.confirmReceived")}
              </Button>
            )}
            {canReturn && (
              <Button
                variant="outline"
                className="flex-1 rounded-xl border-gray-900 bg-white text-gray-900 font-bold hover:bg-gray-100"
                size="sm"
                onClick={() => router.push(`/orders/${order.orderId}/return`)}
              >
                {t("orders.requestReturn")}
              </Button>
            )}
            {canCancel && (
              <Button
                variant="danger"
                size="sm"
                className="flex-1 rounded-xl font-bold"
                onClick={() => setConfirmCancel(true)}
                disabled={cancelMutation.isPending}
              >
                {t("orders.cancelOrder")}
              </Button>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => cancelMutation.mutate()}
        title={t("orders.cancelOrder")}
        message={t("orders.cancelOrderConfirmMsg")}
        confirmLabel={t("orders.confirmCancelLabel")}
        variant="danger"
        loading={cancelMutation.isPending}
      />

      <RateOrderDialog
        open={rateOpen}
        onClose={() => setRateOpen(false)}
        order={order}
        skuLookup={rateLookup}
        returnedQtyBySku={returnedQtyBySku}
        reviewedSkus={reviewedSkus}
        onReviewed={() => qc.invalidateQueries({ queryKey: qk.myReviews })}
      />
    </MemberPageLayout>
  );
}

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <AuthGuard requiredRoles={["BUYER"]}>
      <Suspense
        fallback={
          <MemberPageLayout>
            <div className="min-h-[60vh] flex justify-center items-center">
              <Loader2 className="animate-spin text-brand" size={32} />
            </div>
          </MemberPageLayout>
        }
      >
        <OrderDetailInner id={id} />
      </Suspense>
    </AuthGuard>
  );
}
