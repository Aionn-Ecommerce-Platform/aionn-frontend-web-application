"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Package, Loader2 } from "lucide-react";
import { Button, EmptyState, Badge, Pagination } from "@/shared/ui";
import AuthGuard from "@/components/auth/AuthGuard";
import MemberPageLayout from "@/components/layout/MemberPageLayout";
import OrderReturns from "./_components/OrderReturns";
import { OrderCardActions, isActiveReturnStatus } from "@/features/order";
import {
  orderService,
  orderReturnService,
  paymentService,
  productService,
  reviewService,
} from "@/lib/services";
import { qk } from "@/lib/query-keys";
import { getOrderStatus } from "@/lib/domain/status/order";
import { getRefundState } from "@/lib/domain/status/refund";
import { formatVariantLabel } from "@/shared/lib/product-utils";
import { productPath } from "@/shared/lib/product-url";
import { formatCurrency, formatDate } from "@/shared/lib/utils";
import { getProductCoverImage } from "@/shared/lib/media";
import { useMerchantNameMap, useTranslation } from "@/hooks";
import type { OrderReturn, Product } from "@/types";

const STATUS_DOT_CLASS: Record<string, string> = {
  default: "bg-gray-500",
  success: "bg-green-600",
  warning: "bg-yellow-500",
  danger: "bg-red-600",
  info: "bg-blue-600",
};

function OrdersInner() {
  const { t, locale } = useTranslation();
  const merchantNameById = useMerchantNameMap();
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  const TABS = [
    { key: "all", label: t("orders.all") },
    { key: "PENDING,APPROVED", label: t("orders.pending") },
    { key: "PREPARING", label: t("orders.processing") },
    { key: "SHIPPED", label: t("orders.shipping") },
    { key: "COMPLETED", label: t("orders.completed") },
    { key: "CANCELLED,REJECTED", label: t("orders.cancelled") },
    { key: "RETURNS", label: t("orders.returns.title") },
  ] as const;

  const pageParam = Number(searchParams.get("page"));
  const currentPage =
    Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  const focusOrderId = searchParams.get("focus");
  const PAGE_SIZE = 10;

  const activeTab: (typeof TABS)[number]["key"] =
    tabParam && TABS.some((t) => t.key === tabParam)
      ? (tabParam as (typeof TABS)[number]["key"])
      : "all";

  const handleTabChange = (key: (typeof TABS)[number]["key"]) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("page");
    params.delete("focus");
    if (key === "all") {
      params.delete("tab");
    } else {
      params.set("tab", key);
    }
    const query = params.toString();
    router.replace(query ? `/orders?${query}` : "/orders", { scroll: false });
  };

  const handlePageChange = (page: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("focus");
    if (page <= 1) {
      params.delete("page");
    } else {
      params.set("page", String(page));
    }
    const query = params.toString();
    router.replace(query ? `/orders?${query}` : "/orders", { scroll: false });
  };

  const isReturnsTab = activeTab === "RETURNS";
  const status = activeTab === "all" || isReturnsTab ? undefined : activeTab;
  const { data: orderPage, isLoading } = useQuery({
    queryKey: qk.orders({ status, page: currentPage, limit: PAGE_SIZE }),
    queryFn: () =>
      orderService.listMine({
        status,
        page: currentPage - 1,
        limit: PAGE_SIZE,
      }),
    enabled: !isReturnsTab,
    staleTime: 0,
    refetchOnMount: "always",
    // Payment approval happens asynchronously after checkout. Keep the list
    // fresh while any order is still waiting for payment so its badge moves
    // from PENDING to APPROVED without a manual reload.
    refetchInterval: (query) =>
      query.state.data?.content?.some((order) => order.status === "PENDING")
        ? 2000
        : false,
  });
  const orders = useMemo(() => orderPage?.content ?? [], [orderPage]);

  // Cancelled orders may still be waiting for a gateway refund. Only those
  // orders need their payment loaded, so the list stays cheap.
  const refundableOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          (order.status === "CANCELLED" || order.status === "REJECTED") &&
          Boolean(order.paymentId),
      ),
    [orders],
  );

  const refundPaymentQueries = useQueries({
    queries: refundableOrders.map((order) => ({
      queryKey: ["order-payment", order.paymentId],
      queryFn: () => paymentService.get(order.paymentId!),
    })),
  });

  const totalPages = Math.max(1, orderPage?.totalPages ?? 1);
  const safeCurrentPage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (!orderPage || currentPage <= totalPages) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("focus");
    if (totalPages <= 1) {
      params.delete("page");
    } else {
      params.set("page", String(totalPages));
    }
    const query = params.toString();
    router.replace(query ? `/orders?${query}` : "/orders", { scroll: false });
  }, [orderPage, currentPage, totalPages, router, searchParams]);

  useEffect(() => {
    if (!focusOrderId || !orders) {
      return;
    }
    const element = document.getElementById(`order-${focusOrderId}`);
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusOrderId, orders, safeCurrentPage]);

  const allSkuIds = useMemo(() => {
    if (!orders) return [];
    const set = new Set<string>();
    orders.forEach((o) => o.items.forEach((i) => set.add(i.skuId)));
    return Array.from(set);
  }, [orders]);

  const { data: productList } = useQuery({
    queryKey: ["orders-products", allSkuIds.join(",")],
    queryFn: () => productService.resolveBySkuIds(allSkuIds),
    enabled: allSkuIds.length > 0,
  });

  const skuLookup = useMemo(() => {
    const map = new Map<string, { product: Product; variantIdx: number }>();
    productList?.forEach((p) => {
      p.variants.forEach((v, idx) => {
        map.set(v.skuId, { product: p, variantIdx: idx });
      });
    });
    return map;
  }, [productList]);

  const { data: myReturns } = useQuery({
    queryKey: ["returns", "mine", "orders-list"],
    queryFn: () => orderReturnService.listMine(200),
    enabled: !isReturnsTab && Boolean(orders?.length),
  });

  const { data: myReviews } = useQuery({
    queryKey: qk.myReviews,
    queryFn: () => reviewService.getAllMyReviews(),
    enabled: !isReturnsTab && Boolean(orders?.length),
  });

  const activeReturnByOrder = useMemo(() => {
    const map = new Map<string, OrderReturn>();
    myReturns?.forEach((item) => {
      if (isActiveReturnStatus(item.status)) {
        map.set(item.orderId, item);
      }
    });
    return map;
  }, [myReturns]);

  const countedReturns = useMemo(
    () =>
      (myReturns ?? []).filter(
        (item) =>
          item.status !== "REJECTED" &&
          (orders ?? []).some((order) => order.orderId === item.orderId),
      ),
    [myReturns, orders],
  );

  const returnItemQueries = useQueries({
    queries: countedReturns.map((item) => ({
      queryKey: ["returns", "items", item.returnId],
      queryFn: () => orderReturnService.getItems(item.returnId),
    })),
  });

  const returnedQtyByOrder = new Map<string, Map<string, number>>();
  countedReturns.forEach((ret, index) => {
    const perSku = returnedQtyByOrder.get(ret.orderId) ?? new Map();
    (returnItemQueries[index]?.data ?? []).forEach((item) => {
      perSku.set(item.skuId, (perSku.get(item.skuId) ?? 0) + item.qty);
    });
    returnedQtyByOrder.set(ret.orderId, perSku);
  });

  const reviewedSkus = new Set<string>();
  myReviews?.forEach((review) => {
    if (review.orderId && review.skuId && review.status !== "DELETED") {
      reviewedSkus.add(`${review.orderId}:${review.skuId}`);
    }
  });

  const refundStateByOrderId = new Map<
    string,
    ReturnType<typeof getRefundState>
  >();
  refundableOrders.forEach((order, index) => {
    const state = getRefundState(
      order,
      refundPaymentQueries[index]?.data ?? null,
    );
    if (state.kind !== "none") {
      refundStateByOrderId.set(order.orderId, state);
    }
  });

  const handleReviewSubmitted = () => {
    queryClient.invalidateQueries({ queryKey: qk.myReviews });
  };

  return (
    <MemberPageLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-950 tracking-tight">
            {t("orders.title")}
          </h1>
        </div>
      </div>

      {/* Filter Tabs Bar - Apple-style distinct outline pill tabs */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-4 mb-6 scrollbar-none">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => handleTabChange(tab.key)}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-full whitespace-nowrap transition-all duration-150 cursor-pointer ${
                isActive
                  ? "bg-gray-950 text-white border border-gray-950 shadow-xs"
                  : "bg-white text-gray-700 border border-gray-950 hover:bg-gray-100 hover:text-black"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {isReturnsTab ? (
        <OrderReturns
          highlight={searchParams.get("highlight")}
          onViewOrders={() => handleTabChange("all")}
        />
      ) : (
        <div className="space-y-4">
          {isLoading ? (
            <div className="bg-white rounded-2xl border border-gray-400 py-20 flex justify-center shadow-xs">
              <Loader2 className="animate-spin text-brand" size={32} />
            </div>
          ) : !orders || orders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-400 p-8 shadow-xs">
              <EmptyState
                icon={Package}
                title={t("orders.noOrders")}
                description={t("orders.noOrdersDesc")}
                action={
                  <Link href="/products">
                    <Button className="bg-brand hover:bg-brand-strong text-white rounded-xl">
                      {t("cart.continueShopping")}
                    </Button>
                  </Link>
                }
              />
            </div>
          ) : (
            <>
              <AnimatePresence mode="popLayout">
                {orders.map((order) => {
                  const cfg = getOrderStatus(order.status);
                  const refundState = refundStateByOrderId.get(order.orderId);
                  return (
                    <motion.div
                      key={order.orderId}
                      id={`order-${order.orderId}`}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className={`bg-white rounded-2xl border border-gray-400 shadow-xs overflow-hidden transition-all hover:shadow-md ${
                        focusOrderId === order.orderId
                          ? "ring-2 ring-brand ring-offset-2"
                          : ""
                      }`}
                    >
                      {/* Order header - styled cleanly like Apple / Modern e-commerce */}
                      <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-b border-gray-100 bg-gray-50/60">
                        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                          <div className="flex h-10 w-10 items-center justify-center text-brand shrink-0">
                            <Package size={24} />
                          </div>
                          <Link
                            href={`/merchants/${order.merchantId}`}
                            className="truncate text-base sm:text-lg font-bold text-gray-950 transition-colors hover:text-brand"
                          >
                            {merchantNameById.get(order.merchantId) ??
                              t("orders.store")}
                          </Link>
                          <span
                            className={`hidden h-2 w-2 shrink-0 rounded-full sm:inline-block ${STATUS_DOT_CLASS[cfg?.variant ?? "default"]}`}
                          />
                          <span className="text-sm font-medium text-gray-500">
                            {formatDate(order.createdAt, locale)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {refundState?.kind === "pending" && (
                            <Badge
                              variant="warning"
                              className="!rounded-full !px-3 !py-1 !text-xs"
                            >
                              {t("orders.refundPendingShort")}
                            </Badge>
                          )}
                          {refundState?.kind === "partial" && (
                            <Badge
                              variant="warning"
                              className="!rounded-full !px-3 !py-1 !text-xs"
                            >
                              {t("orders.refundPartial")}
                            </Badge>
                          )}
                          <Badge
                            variant={cfg?.variant ?? "default"}
                            className="!rounded-full !px-3 !py-1 !text-sm"
                          >
                            {cfg ? t(cfg.labelKey) : order.status}
                          </Badge>
                        </div>
                      </div>

                      {/* Product rows */}
                      <div className="divide-y divide-gray-100">
                        {order.items.map((item) => {
                          const lookup = skuLookup.get(item.skuId);
                          const product = lookup?.product;
                          const variant = product?.variants[lookup!.variantIdx];
                          const image = getProductCoverImage(
                            product?.imageList,
                          );
                          const productName = product?.name ?? item.skuId;
                          const originalUnit = item.originalUnitPrice;
                          const hasDiscount =
                            originalUnit != null &&
                            originalUnit > item.unitPrice;
                          const variantLabel = formatVariantLabel(
                            variant?.attributeValues,
                            " · ",
                          );
                          return (
                            <Link
                              key={item.skuId}
                              href={
                                product
                                  ? productPath(product)
                                  : `/orders/${order.orderId}?fromTab=${encodeURIComponent(activeTab)}&fromPage=${safeCurrentPage}`
                              }
                              className="flex items-center gap-4 px-6 py-4 hover:bg-gray-50/60 transition-colors group"
                            >
                              <div className="relative h-20 w-20 shrink-0 overflow-hidden border border-gray-400 bg-white rounded-xl">
                                <Image
                                  src={image}
                                  alt={productName}
                                  fill
                                  className="object-contain p-1.5"
                                  sizes="80px"
                                />
                              </div>
                              <div className="flex-1 min-w-0 pr-4">
                                <h4 className="text-base font-semibold text-gray-900 line-clamp-2 leading-snug group-hover:text-brand transition-colors">
                                  {productName}
                                </h4>
                                {variantLabel && (
                                  <p className="mt-1 text-sm text-gray-500 truncate">
                                    {t("orders.variantLabel")}
                                    {variantLabel}
                                  </p>
                                )}
                                <p className="mt-1 text-sm text-gray-500 font-mono">
                                  x{item.qty}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-baseline justify-end gap-2 text-right">
                                {hasDiscount && (
                                  <span className="text-sm text-gray-400 line-through">
                                    {formatCurrency(
                                      originalUnit ?? item.unitPrice,
                                      order.currency,
                                    )}
                                  </span>
                                )}
                                <span
                                  className={`text-lg font-extrabold ${
                                    hasDiscount
                                      ? "bg-gradient-to-r from-purple-700 via-fuchsia-600 to-indigo-700 bg-clip-text text-transparent"
                                      : "text-gray-950"
                                  }`}
                                >
                                  {formatCurrency(
                                    item.unitPrice,
                                    order.currency,
                                  )}
                                </span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>

                      {/* Order footer with total and actions next to details */}
                      <div className="bg-white px-6 py-4 border-t border-gray-100">
                        <div className="flex flex-col items-end gap-6">
                          <div className="flex items-baseline justify-end gap-2">
                            <span className="text-sm text-gray-600">
                              {t("orders.total")}:
                            </span>
                            <span className="text-lg font-extrabold text-gray-950 sm:text-xl">
                              {formatCurrency(
                                order.totalAmount,
                                order.currency,
                              )}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <OrderCardActions
                              order={order}
                              skuLookup={skuLookup}
                              activeReturn={activeReturnByOrder.get(
                                order.orderId,
                              )}
                              returnedQtyBySku={returnedQtyByOrder.get(
                                order.orderId,
                              )}
                              reviewedSkus={reviewedSkus}
                              onReviewSubmitted={handleReviewSubmitted}
                            />
                            <Link
                              href={`/orders/${order.orderId}?fromTab=${encodeURIComponent(activeTab)}&fromPage=${safeCurrentPage}`}
                            >
                              <Button
                                size="sm"
                                className="h-9 rounded-xl border border-purple-500/40 bg-gradient-to-r from-purple-700 via-fuchsia-600 to-indigo-700 px-4 text-xs font-bold text-white shadow-md shadow-purple-600/20 transition-all hover:from-purple-600 hover:via-fuchsia-500 hover:to-indigo-600"
                              >
                                {t("orders.viewDetails")}
                              </Button>
                            </Link>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              <Pagination
                currentPage={safeCurrentPage}
                totalPages={totalPages}
                onPageChange={handlePageChange}
                className="border-t border-gray-100"
              />
            </>
          )}
        </div>
      )}
    </MemberPageLayout>
  );
}

export default function OrdersPage() {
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
        <OrdersInner />
      </Suspense>
    </AuthGuard>
  );
}
