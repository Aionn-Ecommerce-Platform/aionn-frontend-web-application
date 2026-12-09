"use client";

import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Loader2,
  RefreshCcw,
  XCircle,
} from "lucide-react";
import {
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
  adminOutlineClass,
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import { adminUserService, orderService, paymentService } from "@/lib/services";
import { getOrderStatus } from "@/lib/domain/status/order";
import { getPaymentStatus } from "@/lib/domain/status/payment";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatCurrency, formatDateTime } from "@/shared/lib/utils";
import { useDebounce, useTranslation } from "@/hooks";
import type { Payment, PaymentStatus } from "@/types";

const PAGE_SIZE = 20;

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

const PAYMENT_TONE = {
  default: "neutral",
  info: "info",
  success: "success",
  warning: "warning",
  danger: "danger",
} as const;

const STATUS_FILTERS: Array<{ value: "" | PaymentStatus; labelKey: string }> = [
  { value: "", labelKey: "adminPayments.allStatuses" },
  { value: "INITIATED", labelKey: "statuses.payment.INITIATED" },
  { value: "PROCESSING", labelKey: "statuses.payment.PROCESSING" },
  { value: "PAID", labelKey: "statuses.payment.PAID" },
  { value: "FAILED", labelKey: "statuses.payment.FAILED" },
  { value: "REFUNDED", labelKey: "statuses.payment.REFUNDED" },
];

const GATEWAY_FILTERS = ["", "VNPAY", "STRIPE", "COD"];

const GATEWAY_TONE: Record<string, "info" | "purple" | "warning"> = {
  VNPAY: "info",
  STRIPE: "purple",
  COD: "warning",
};

const COUNT_STATUSES: Array<{ key: string; status?: PaymentStatus }> = [
  { key: "ALL" },
  { key: "PAID", status: "PAID" },
  { key: "PROCESSING", status: "PROCESSING" },
  { key: "INITIATED", status: "INITIATED" },
  { key: "FAILED", status: "FAILED" },
  { key: "REFUNDED", status: "REFUNDED" },
];

function DetailField({
  label,
  value,
  breakAll,
}: {
  label: string;
  value: ReactNode;
  breakAll?: boolean;
}) {
  return (
    <div>
      <p className="text-gray-500">{label}</p>
      <div
        className={
          breakAll
            ? "break-all font-medium text-gray-900"
            : "font-medium text-gray-900"
        }
      >
        {value}
      </div>
    </div>
  );
}

function AdminPaymentsInner() {
  const { t, locale } = useTranslation();
  const [status, setStatus] = useState<"" | PaymentStatus>("");
  const [gateway, setGateway] = useState("");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search.trim(), 300);
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<Payment | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-payments", status, gateway, debouncedSearch, page],
    queryFn: () =>
      paymentService.listAdmin({
        status: status || undefined,
        gateway: gateway || undefined,
        search: debouncedSearch || undefined,
        page: page - 1,
        size: PAGE_SIZE,
      }),
  });
  const payments = data?.content ?? [];
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  const { data: paymentCounts } = useQuery({
    queryKey: ["admin-payment-counts"],
    queryFn: async () => {
      const results = await Promise.all(
        COUNT_STATUSES.map((entry) =>
          paymentService
            .listAdmin({
              status: entry.status,
              page: 0,
              size: 1,
            })
            .catch(() => null),
        ),
      );
      return COUNT_STATUSES.reduce<Record<string, number>>(
        (acc, entry, index) => {
          acc[entry.key] = results[index]?.totalElements ?? 0;
          return acc;
        },
        {},
      );
    },
  });

  return (
    <div className="min-h-screen">
      <AdminHeader icon={CreditCard} title={t("adminPayments.title")} />

      <AdminStats
        columns="lg:grid-cols-5"
        stats={[
          {
            label: t("adminPayments.statsTotal"),
            value: paymentCounts?.ALL ?? "—",
            icon: CreditCard,
          },
          {
            label: t("adminPayments.statsPaid"),
            value: paymentCounts?.PAID ?? "—",
            icon: CheckCircle2,
            iconClass: "text-emerald-300",
          },
          {
            label: t("adminPayments.statsProcessing"),
            value: paymentCounts
              ? (paymentCounts.INITIATED ?? 0) + (paymentCounts.PROCESSING ?? 0)
              : "—",
            icon: Clock,
            iconClass: "text-amber-300",
          },
          {
            label: t("adminPayments.statsFailed"),
            value: paymentCounts?.FAILED ?? "—",
            icon: XCircle,
            iconClass: "text-rose-300",
          },
          {
            label: t("adminPayments.statsRefunded"),
            value: paymentCounts?.REFUNDED ?? "—",
            icon: RefreshCcw,
            iconClass: "text-sky-300",
          },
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
              placeholder={t("adminPayments.searchPlaceholder")}
              fullWidth
            />
          </div>
          <FilterDropdown
            label={t("common.status")}
            value={status}
            onChange={(value) => {
              setStatus(value as "" | PaymentStatus);
              setPage(1);
            }}
            options={STATUS_FILTERS.map((item) => ({
              value: item.value,
              label: t(item.labelKey),
            }))}
          />
          <FilterDropdown
            label={t("adminPayments.gateway")}
            value={gateway}
            onChange={(value) => {
              setGateway(value);
              setPage(1);
            }}
            options={GATEWAY_FILTERS.map((value) => ({
              value,
              label: value || t("adminPayments.allGateways"),
            }))}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : isError ? (
        <AdminEmpty
          icon={AlertCircle}
          title={t("adminPayments.loadError")}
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
      ) : payments.length === 0 ? (
        <AdminEmpty
          icon={CreditCard}
          title={t("adminPayments.emptyTitle")}
          description={t("adminPayments.emptyDescription")}
        />
      ) : (
        <>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>{t("adminPayments.payment")}</th>
                <th className={centerTh}>{t("adminPayments.amount")}</th>
                <th className={centerTh}>{t("adminPayments.gateway")}</th>
                <th className={centerTh}>{t("common.status")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => {
                const statusConfig = getPaymentStatus(payment.status);
                return (
                  <tr key={payment.paymentId} className={adminRow}>
                    <td className={`${adminTd} text-center`}>
                      <p
                        className="mx-auto max-w-[190px] truncate text-sm font-semibold text-white"
                        title={payment.paymentId}
                      >
                        {payment.paymentId}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatDateTime(payment.createdAt, locale)}
                      </p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <p className="whitespace-nowrap font-semibold text-white">
                        {formatCurrency(
                          payment.amount,
                          payment.currency,
                          locale,
                        )}
                      </p>
                      {payment.refundedAmount > 0 && (
                        <p className="mt-0.5 whitespace-nowrap text-[11px] text-amber-300">
                          {t("adminPayments.refundedShort", {
                            amount: formatCurrency(
                              payment.refundedAmount,
                              payment.currency,
                              locale,
                            ),
                          })}
                        </p>
                      )}
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <AdminPill
                        tone={
                          GATEWAY_TONE[(payment.gateway ?? "").toUpperCase()] ??
                          "neutral"
                        }
                      >
                        {payment.gateway ?? "—"}
                      </AdminPill>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <AdminPill tone={PAYMENT_TONE[statusConfig.variant]}>
                        {t(statusConfig.labelKey)}
                      </AdminPill>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <div className="flex items-center justify-center gap-1">
                        <RowActionButton
                          icon={Eye}
                          label={t("common.view")}
                          onClick={() => setDetail(payment)}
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

      {detail && (
        <Modal
          isOpen
          onClose={() => setDetail(null)}
          title={t("adminPayments.detailTitle")}
          size="2xl"
        >
          <PaymentDetail payment={detail} />
        </Modal>
      )}
    </div>
  );
}

function PaymentDetail({ payment }: { payment: Payment }) {
  const { t, locale } = useTranslation();
  const statusConfig = getPaymentStatus(payment.status);
  const { data: buyer } = useQuery({
    queryKey: ["admin-payment-buyer", payment.userId],
    queryFn: () => adminUserService.get(payment.userId).catch(() => null),
  });
  const { data: orderStatus } = useQuery({
    queryKey: ["admin-payment-order-status", payment.orderId],
    queryFn: async () => {
      const page = await orderService.adminList({
        search: payment.orderId,
        page: 0,
        size: 5,
      });
      return (
        page.content.find((entry) => entry.orderId === payment.orderId)
          ?.status ?? null
      );
    },
  });
  const orderStatusConfig = orderStatus ? getOrderStatus(orderStatus) : null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
        <DetailField
          label={t("adminPayments.paymentId")}
          value={payment.paymentId}
          breakAll
        />
        <DetailField
          label={t("adminPayments.orderId")}
          value={payment.orderId}
          breakAll
        />
        <DetailField
          label={t("adminPayments.buyer")}
          value={
            <>
              <span>{buyer?.displayName ?? buyer?.username ?? "—"}</span>
              {buyer?.email && (
                <span className="block text-xs font-normal text-gray-500">
                  {buyer.email}
                </span>
              )}
            </>
          }
        />
        <DetailField
          label={t("adminPayments.amountLabel")}
          value={formatCurrency(payment.amount, payment.currency, locale)}
        />
        <DetailField
          label={t("adminPayments.gateway")}
          value={payment.gateway ?? "—"}
        />
        <DetailField
          label={t("common.status")}
          value={
            <AdminPill tone={PAYMENT_TONE[statusConfig.variant]}>
              {t(statusConfig.labelKey)}
            </AdminPill>
          }
        />
        <DetailField
          label={t("adminPayments.orderStatus")}
          value={
            orderStatusConfig ? (
              <AdminPill tone={PAYMENT_TONE[orderStatusConfig.variant]}>
                {t(orderStatusConfig.labelKey)}
              </AdminPill>
            ) : (
              "—"
            )
          }
        />
        <DetailField
          label={t("adminPayments.transaction")}
          value={payment.transactionNo ?? "—"}
          breakAll
        />
        <DetailField
          label={t("adminPayments.createdAt")}
          value={formatDateTime(payment.createdAt, locale)}
        />
        {payment.paidAt && (
          <DetailField
            label={t("adminPayments.paidAt")}
            value={formatDateTime(payment.paidAt, locale)}
          />
        )}
        {payment.refundedAmount > 0 && (
          <DetailField
            label={t("adminPayments.refundedLabel")}
            value={formatCurrency(
              payment.refundedAmount,
              payment.currency,
              locale,
            )}
          />
        )}
      </div>

      {payment.errorReason && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <p className="font-medium">{t("adminPayments.error")}</p>
          <p>
            {payment.errorCode ? `[${payment.errorCode}] ` : ""}
            {payment.errorReason}
          </p>
        </div>
      )}

      {payment.refundEligible && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-700">
          {t("adminPayments.refundAutoHint")}
        </div>
      )}
    </div>
  );
}

export default function AdminPaymentsPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminPaymentsInner />
    </AuthGuard>
  );
}
