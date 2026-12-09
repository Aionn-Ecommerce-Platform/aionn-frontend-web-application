"use client";

import { AppImage } from "@/shared/ui";

import { useState } from "react";
import {
  Package,
  Check,
  X,
  AlertTriangle,
  Loader2,
  Eye,
  Clock,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  Button,
  FilterDropdown,
  Modal,
  Textarea,
  Select,
  ConfirmDialog,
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
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { getProductStatus } from "@/lib/domain/status/product";
import { productService, merchantService } from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import { getProductCoverImage } from "@/shared/lib/media";
import { useDebounce, useTranslation } from "@/hooks";
import type { Product, ProductStatus } from "@/types";

const REVIEW_STATUSES: ProductStatus[] = [
  "PENDING_REVIEW",
  "PUBLISHED",
  "REJECTED",
  "HIDDEN",
  "TAKEN_DOWN",
];

const REJECT_REASON_CODES = [
  {
    value: "POLICY_VIOLATION",
    labelKey: "adminProductApproval.reasonCodes.POLICY_VIOLATION",
  },
  {
    value: "MISLEADING_INFO",
    labelKey: "adminProductApproval.reasonCodes.MISLEADING_INFO",
  },
  {
    value: "PROHIBITED_ITEM",
    labelKey: "adminProductApproval.reasonCodes.PROHIBITED_ITEM",
  },
  {
    value: "COUNTERFEIT",
    labelKey: "adminProductApproval.reasonCodes.COUNTERFEIT",
  },
  {
    value: "POOR_QUALITY",
    labelKey: "adminProductApproval.reasonCodes.POOR_QUALITY",
  },
  {
    value: "WRONG_CATEGORY",
    labelKey: "adminProductApproval.reasonCodes.WRONG_CATEGORY",
  },
  {
    value: "MISSING_INFO",
    labelKey: "adminProductApproval.reasonCodes.MISSING_INFO",
  },
  { value: "OTHER", labelKey: "adminProductApproval.reasonCodes.OTHER" },
];
import { formatCurrency, formatDateTime } from "@/shared/lib/utils";

const TONE = {
  default: "neutral",
  info: "info",
  success: "success",
  warning: "warning",
  danger: "danger",
} as const;

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function AdminProductApprovalInner() {
  const { t, locale } = useTranslation();
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] =
    useState<ProductStatus>("PENDING_REVIEW");
  const qc = useQueryClient();
  const query = {
    page,
    size: 30,
    search: debouncedSearch.trim() || undefined,
    status: statusFilter,
  };
  const { data, isLoading: loading } = useQuery({
    queryKey: qk.adminPendingReviews(query),
    queryFn: () => productService.listPendingReviews(query),
  });

  const { data: statusCounts } = useQuery({
    queryKey: ["admin-product-review-counts"],
    queryFn: async () => {
      const [pending, published, rejected] = await Promise.all([
        productService.listPendingReviews({
          page: 0,
          size: 1,
          status: "PENDING_REVIEW",
        }),
        productService.listPendingReviews({
          page: 0,
          size: 1,
          status: "PUBLISHED",
        }),
        productService.listPendingReviews({
          page: 0,
          size: 1,
          status: "REJECTED",
        }),
      ]);
      return {
        pending: pending.totalElements,
        published: published.totalElements,
        rejected: rejected.totalElements,
      };
    },
  });
  const refetch = () => qc.invalidateQueries({ queryKey: ["products"] });
  const [viewProduct, setViewProduct] = useState<Product | null>(null);
  const [actionModal, setActionModal] = useState<{
    action: "approve" | "reject" | "takedown";
    productId: string;
  } | null>(null);
  const [reasonCode, setReasonCode] = useState("");
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);

  const products = data?.content || [];
  const totalPages = data?.totalElements
    ? Math.ceil(data.totalElements / data.size)
    : 1;

  const merchantIds = [...new Set(products.map((item) => item.merchantId))];
  const { data: merchantNames } = useQuery({
    queryKey: ["admin-product-merchants", merchantIds.join(",")],
    queryFn: async () => {
      const rows = await Promise.all(
        merchantIds.map((id) => merchantService.get(id).catch(() => null)),
      );
      return new Map(
        rows
          .filter((row): row is NonNullable<typeof row> => row !== null)
          .map((row) => [row.merchantId, row.name] as const),
      );
    },
    enabled: merchantIds.length > 0,
  });

  async function handleApprove(productId: string) {
    setSaving(true);
    try {
      await productService.adminApprove(productId);
      toast.success(t("adminProductApproval.approveSuccess"));
      void refetch();
      setActionModal(null);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleReject() {
    if (!actionModal || !reasonCode) {
      toast.error(t("adminProductApproval.reasonCodeRequired"));
      return;
    }
    setSaving(true);
    try {
      await productService.reject(actionModal.productId, {
        reasonCode,
        feedback: feedback || undefined,
      });
      toast.success(t("adminProductApproval.rejectSuccess"));
      void refetch();
      setActionModal(null);
      setReasonCode("");
      setFeedback("");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleTakedown() {
    if (!actionModal || !feedback) {
      toast.error(t("adminProductApproval.takedownReasonRequired"));
      return;
    }
    setSaving(true);
    try {
      await productService.emergencyTakedown(actionModal.productId, {
        reason: feedback,
      });
      toast.success(t("adminProductApproval.takedownSuccess"));
      void refetch();
      setActionModal(null);
      setFeedback("");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen">
      <AdminHeader icon={Package} title={t("adminProductApproval.title")} />

      <AdminStats
        stats={[
          {
            label: t("adminProductApproval.statsPending"),
            value: statusCounts?.pending ?? "—",
            icon: Clock,
            iconClass: "text-amber-300",
          },
          {
            label: t("adminProductApproval.statsPublished"),
            value: statusCounts?.published ?? "—",
            icon: Check,
            iconClass: "text-emerald-300",
          },
          {
            label: t("adminProductApproval.statsRejected"),
            value: statusCounts?.rejected ?? "—",
            icon: X,
            iconClass: "text-rose-300",
          },
          {
            label: t("adminProductApproval.statsTotal"),
            value: statusCounts
              ? statusCounts.pending +
                statusCounts.published +
                statusCounts.rejected
              : "—",
            icon: Package,
            iconClass: "text-purple-300",
          },
        ]}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-64 flex-1">
          <AdminSearch
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(0);
            }}
            placeholder={t("adminProductApproval.searchPlaceholder")}
            fullWidth
          />
        </div>
        <FilterDropdown
          label={t("common.status")}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value as ProductStatus);
            setPage(0);
          }}
          options={REVIEW_STATUSES.map((status) => ({
            value: status,
            label: t(getProductStatus(status).labelKey),
          }))}
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : products.length > 0 ? (
        <>
          <AdminTable className="[&_table]:table-fixed">
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={`${centerTh} w-[46%]`}>
                  {t("adminProductApproval.productColumn")}
                </th>
                <th className={`${centerTh} w-[18%]`}>
                  {t("adminProductApproval.shopColumn")}
                </th>
                <th className={`${centerTh} w-[16%]`}>{t("common.status")}</th>
                <th className={`${centerTh} w-[20%]`}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.productId} className={adminRow}>
                  <td className={adminTd}>
                    <div className="flex items-start gap-3 text-left">
                      {product.imageList && product.imageList.length > 0 ? (
                        <AppImage
                          src={getProductCoverImage(product.imageList)}
                          alt={product.name}
                          className="h-14 w-14 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg">
                          <Package className="text-slate-500" size={24} />
                        </div>
                      )}
                      <div className="min-w-0 max-w-[320px]">
                        <p
                          className="truncate text-sm font-semibold text-white"
                          title={product.name}
                        >
                          {product.name}
                        </p>
                        <p
                          className="mt-1 truncate text-xs text-slate-400"
                          title={product.description ?? ""}
                        >
                          {product.description || "—"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <p
                      className="mx-auto max-w-[140px] truncate text-sm font-medium text-white"
                      title={
                        merchantNames?.get(product.merchantId) ?? undefined
                      }
                    >
                      {merchantNames?.get(product.merchantId) ?? "—"}
                    </p>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <AdminPill
                      tone={TONE[getProductStatus(product.status).variant]}
                    >
                      {t(getProductStatus(product.status).labelKey)}
                    </AdminPill>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <div className="inline-flex items-center justify-center gap-1">
                      {product.status === "PENDING_REVIEW" && (
                        <>
                          <RowActionButton
                            icon={Check}
                            label={t("adminProductApproval.approve")}
                            tone="success"
                            onClick={() =>
                              setActionModal({
                                action: "approve",
                                productId: product.productId,
                              })
                            }
                          />
                          <RowActionButton
                            icon={X}
                            label={t("adminProductApproval.reject")}
                            tone="danger"
                            onClick={() =>
                              setActionModal({
                                action: "reject",
                                productId: product.productId,
                              })
                            }
                          />
                        </>
                      )}
                      {product.status === "PUBLISHED" && (
                        <RowActionButton
                          icon={AlertTriangle}
                          label={t("adminProductApproval.emergencyTakedown")}
                          tone="danger"
                          onClick={() =>
                            setActionModal({
                              action: "takedown",
                              productId: product.productId,
                            })
                          }
                        />
                      )}
                      <RowActionButton
                        icon={Eye}
                        label={t("common.details")}
                        onClick={() => setViewProduct(product)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminTable>

          {data && (
            <Pagination
              currentPage={page + 1}
              totalPages={totalPages}
              onPageChange={(nextPage) => setPage(nextPage - 1)}
            />
          )}
        </>
      ) : (
        <AdminEmpty
          icon={Package}
          title={t("adminProductApproval.emptyTitle")}
          description={t("adminProductApproval.emptyPending")}
        />
      )}

      <ConfirmDialog
        isOpen={actionModal?.action === "approve"}
        onClose={() => setActionModal(null)}
        onConfirm={() => actionModal && handleApprove(actionModal.productId)}
        title={t("adminProductApproval.approveTitle")}
        buttonSize="admin"
        message={t("adminProductApproval.approveMessage")}
        confirmLabel={t("adminProductApproval.approve")}
        variant="success"
        loading={saving}
      />

      <Modal
        isOpen={actionModal?.action === "reject"}
        onClose={() => {
          setActionModal(null);
          setReasonCode("");
          setFeedback("");
        }}
        title={t("adminProductApproval.rejectTitle")}
        size="md"
      >
        <div className="space-y-4">
          <Select
            label={t("adminProductApproval.reasonCode")}
            value={reasonCode}
            onChange={setReasonCode}
            placeholder={t("adminProductApproval.reasonCodePlaceholder")}
            options={REJECT_REASON_CODES.map((reason) => ({
              value: reason.value,
              label: t(reason.labelKey),
            }))}
          />
          <Textarea
            label={t("adminProductApproval.feedback")}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder={t("adminProductApproval.feedbackPlaceholder")}
            rows={4}
          />
          <div className="flex justify-end gap-2">
            <Button
              size="admin"
              variant="outline"
              onClick={() => {
                setActionModal(null);
                setReasonCode("");
                setFeedback("");
              }}
              disabled={saving}
            >
              {t("common.cancel")}
            </Button>
            <Button
              size="admin"
              variant="danger"
              onClick={handleReject}
              loading={saving}
              disabled={!reasonCode}
            >
              {t("adminProductApproval.confirmReject")}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={actionModal?.action === "takedown"}
        onClose={() => {
          setActionModal(null);
          setFeedback("");
        }}
        title={t("adminProductApproval.takedownTitle")}
        size="md"
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-4">
            <p className="text-sm font-medium text-rose-900">
              {t("adminProductApproval.takedownWarning")}
            </p>
            <p className="mt-1 text-xs text-rose-700">
              {t("adminProductApproval.takedownHelp")}
            </p>
          </div>
          <Textarea
            label={t("adminProductApproval.takedownReason")}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder={t("adminProductApproval.takedownPlaceholder")}
            rows={4}
          />
          <div className="flex justify-end gap-2">
            <Button
              size="admin"
              variant="outline"
              onClick={() => {
                setActionModal(null);
                setFeedback("");
              }}
              disabled={saving}
            >
              {t("common.cancel")}
            </Button>
            <Button
              size="admin"
              variant="danger"
              onClick={handleTakedown}
              loading={saving}
              disabled={!feedback}
            >
              {t("adminProductApproval.confirmTakedown")}
            </Button>
          </div>
        </div>
      </Modal>

      {viewProduct && (
        <Modal
          isOpen={true}
          onClose={() => setViewProduct(null)}
          title={t("adminProductApproval.detailTitle")}
          size="2xl"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-gray-400 bg-gray-50 p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  {t("adminProductApproval.shopColumn")}
                </p>
                <p className="mt-1 text-sm font-semibold text-gray-900">
                  {merchantNames?.get(viewProduct.merchantId) ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  {t("common.status")}
                </p>
                <div className="mt-1">
                  <AdminPill
                    tone={TONE[getProductStatus(viewProduct.status).variant]}
                  >
                    {t(getProductStatus(viewProduct.status).labelKey)}
                  </AdminPill>
                </div>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  {t("adminProductApproval.submittedAt")}
                </p>
                <p className="mt-1 text-sm font-medium text-gray-900">
                  {formatDateTime(viewProduct.createdAt, locale)}
                </p>
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-sm font-medium text-gray-900">
                {t("common.images")}
              </h4>
              <div className="flex flex-wrap gap-2">
                {viewProduct.imageList.map((img, idx) => (
                  <AppImage
                    key={idx}
                    src={img}
                    alt=""
                    className="w-24 h-24 object-cover rounded"
                  />
                ))}
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-sm font-medium text-gray-900">
                {t("adminProductApproval.description")}
              </h4>
              <div className="max-h-40 overflow-y-auto rounded-lg border border-gray-400 bg-gray-50 p-3">
                <p className="whitespace-pre-wrap break-words text-sm text-gray-600">
                  {viewProduct.description || "—"}
                </p>
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-sm font-medium text-gray-900">
                {t("adminProductApproval.variantCount", {
                  count: viewProduct.variants.length,
                })}
              </h4>
              <div className="space-y-2">
                {viewProduct.variants.map((v, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded bg-gray-50 p-2"
                  >
                    <span className="text-sm text-gray-700">
                      {Object.entries(v.attributeValues)
                        .map(([k, val]) => `${k}: ${val}`)
                        .join(", ")}
                    </span>
                    <span className="text-sm font-medium text-gray-900">
                      {formatCurrency(v.price, v.currency, locale)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {viewProduct.status === "PENDING_REVIEW" && (
              <div className="flex justify-end gap-2 border-t border-gray-400 pt-4">
                <Button
                  size="admin"
                  variant="danger"
                  onClick={() => {
                    setViewProduct(null);
                    setReasonCode("");
                    setFeedback("");
                    setActionModal({
                      action: "reject",
                      productId: viewProduct.productId,
                    });
                  }}
                >
                  {t("adminProductApproval.reject")}
                </Button>
                <Button
                  size="admin"
                  variant="success"
                  loading={saving}
                  onClick={async () => {
                    const approved = await handleApprove(viewProduct.productId);
                    if (approved) setViewProduct(null);
                  }}
                >
                  {t("adminProductApproval.approve")}
                </Button>
              </div>
            )}
            {viewProduct.status === "PUBLISHED" && (
              <div className="flex justify-end border-t border-gray-400 pt-4">
                <Button
                  size="admin"
                  variant="danger"
                  onClick={() => {
                    setViewProduct(null);
                    setFeedback("");
                    setActionModal({
                      action: "takedown",
                      productId: viewProduct.productId,
                    });
                  }}
                >
                  {t("adminProductApproval.emergencyTakedown")}
                </Button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function AdminProductApprovalPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminProductApprovalInner />
    </AuthGuard>
  );
}
