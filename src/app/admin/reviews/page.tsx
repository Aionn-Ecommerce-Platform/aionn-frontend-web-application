"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  EyeOff,
  Eye,
  Flag,
  Loader2,
  MessageSquare,
  RotateCcw,
  Star,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  AppImage,
  Button,
  ConfirmDialog,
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
import { useDebounce, useTranslation } from "@/hooks";
import { productService, reviewService } from "@/lib/services";
import type { Review, ReviewStatus } from "@/lib/services/review.service";
import { getReviewStatus } from "@/lib/domain/status/review";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatDateTime } from "@/shared/lib/utils";

const TONE = {
  default: "neutral",
  info: "info",
  success: "success",
  warning: "warning",
  danger: "danger",
} as const;

type ReviewTab = "ALL" | "REPORTED" | "HIDDEN";

const TABS: Array<{ value: ReviewTab; labelKey: string }> = [
  { value: "ALL", labelKey: "common.all" },
  { value: "REPORTED", labelKey: "adminReviews.tabReported" },
  { value: "HIDDEN", labelKey: "statuses.review.HIDDEN" },
];

const RATINGS = [5, 4, 3, 2, 1] as const;

const PAGE_SIZE = 30;

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function tabStatus(tab: ReviewTab): ReviewStatus | undefined {
  return tab === "ALL" ? undefined : tab;
}

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function AdminReviewsInner() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [tab, setTab] = useState<ReviewTab>("ALL");
  const [ratingFilter, setRatingFilter] = useState<"" | number>("");
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [page, setPage] = useState(1);
  const [hideTarget, setHideTarget] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [detailReview, setDetailReview] = useState<Review | null>(null);

  const trimmedSearch = debouncedSearch.trim();
  const { from, to } = useMemo(() => {
    if (!year) return { from: undefined, to: undefined };
    const y = Number(year);
    const m = month ? Number(month) : 0;
    if (!m) {
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    }
    const lastDay = new Date(y, m, 0).getDate();
    if (!day) {
      return {
        from: `${y}-${pad2(m)}-01`,
        to: `${y}-${pad2(m)}-${pad2(lastDay)}`,
      };
    }
    const exact = `${y}-${pad2(m)}-${pad2(Number(day))}`;
    return { from: exact, to: exact };
  }, [year, month, day]);

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 5 }, (_, index) =>
    String(currentYear - index),
  );
  const daysInMonth =
    year && month ? new Date(Number(year), Number(month), 0).getDate() : 31;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [
      "admin-reviews",
      {
        tab,
        rating: ratingFilter,
        from,
        to,
        search: trimmedSearch,
        page,
      },
    ],
    queryFn: () =>
      reviewService.adminList({
        search: trimmedSearch || undefined,
        status: tabStatus(tab),
        rating: ratingFilter || undefined,
        from,
        to,
        page: page - 1,
        size: PAGE_SIZE,
      }),
    retry: false,
  });

  const reviews = useMemo(() => data?.content ?? [], [data]);
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  const { data: reviewCounts } = useQuery({
    queryKey: ["admin-review-counts"],
    queryFn: async () => {
      const [all, visible, reported, hidden] = await Promise.all([
        reviewService.adminList({ page: 0, size: 1 }),
        reviewService.adminList({ page: 0, size: 1, status: "VISIBLE" }),
        reviewService.adminList({ page: 0, size: 1, status: "REPORTED" }),
        reviewService.adminList({ page: 0, size: 1, status: "HIDDEN" }),
      ]);
      return {
        total: all.totalElements,
        visible: visible.totalElements,
        reported: reported.totalElements,
        hidden: hidden.totalElements,
      };
    },
  });

  const productCache = useRef(new Map<string, string>());
  const productIds = useMemo(
    () => Array.from(new Set(reviews.map((review) => review.productId))),
    [reviews],
  );
  const productIdsKey = productIds.join(",");

  const { data: productNames } = useQuery({
    queryKey: ["admin-review-product-names", productIdsKey],
    queryFn: async () => {
      const entries = await Promise.all(
        productIds.map(async (productId) => {
          const cached = productCache.current.get(productId);
          if (cached) return [productId, cached] as const;
          try {
            const product = await productService.get(productId);
            productCache.current.set(productId, product.name);
            return [productId, product.name] as const;
          } catch {
            return [productId, productId] as const;
          }
        }),
      );
      return Object.fromEntries(entries) as Record<string, string>;
    },
    enabled: productIds.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const hideMutation = useMutation({
    mutationFn: (reviewId: string) => reviewService.hide(reviewId),
    onSuccess: () => {
      toast.success(t("adminReviews.hiddenToast"));
      setHideTarget(null);
      setDetailReview(null);
      qc.invalidateQueries({ queryKey: ["admin-reviews"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const restoreMutation = useMutation({
    mutationFn: (reviewId: string) => reviewService.unhide(reviewId),
    onSuccess: () => {
      toast.success(t("adminReviews.restoredToast"));
      setDetailReview(null);
      qc.invalidateQueries({ queryKey: ["admin-reviews"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const dismissReportMutation = useMutation({
    mutationFn: (reviewId: string) => reviewService.unhide(reviewId),
    onSuccess: () => {
      toast.success(t("adminReviews.dismissReportSuccess"));
      setDetailReview(null);
      qc.invalidateQueries({ queryKey: ["admin-reviews"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (reviewId: string) => reviewService.adminDelete(reviewId),
    onSuccess: () => {
      toast.success(t("adminReviews.deletedToast"));
      setDeleteTarget(null);
      setDetailReview(null);
      qc.invalidateQueries({ queryKey: ["admin-reviews"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const productName = (productId: string) =>
    productNames?.[productId] ?? productId;

  return (
    <div className="min-h-screen">
      <AdminHeader icon={Star} title={t("adminReviews.title")} />

      <AdminStats
        stats={[
          {
            label: t("adminReviews.statsTotal"),
            value: reviewCounts?.total ?? "—",
            icon: Star,
            iconClass: "text-purple-300",
          },
          {
            label: t("adminReviews.statsVisible"),
            value: reviewCounts?.visible ?? "—",
            icon: Eye,
            iconClass: "text-emerald-300",
          },
          {
            label: t("adminReviews.statsReported"),
            value: reviewCounts?.reported ?? "—",
            icon: Flag,
            iconClass: "text-amber-300",
          },
          {
            label: t("adminReviews.statsHidden"),
            value: reviewCounts?.hidden ?? "—",
            icon: EyeOff,
            iconClass: "text-rose-300",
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
              placeholder={t("adminReviews.searchPlaceholder")}
              fullWidth
            />
          </div>
          <FilterDropdown
            label={t("common.status")}
            value={tab}
            onChange={(value) => {
              setTab(value as ReviewTab);
              setPage(1);
            }}
            options={TABS.map((tabOption) => ({
              value: tabOption.value,
              label: t(tabOption.labelKey),
            }))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterDropdown
            label={t("adminReviews.ratingFilter")}
            value={ratingFilter ? String(ratingFilter) : "ALL"}
            onChange={(value) => {
              setRatingFilter(value === "ALL" ? "" : Number(value));
              setPage(1);
            }}
            options={[
              { value: "ALL", label: t("adminReviews.allRatings") },
              ...RATINGS.map((rating) => ({
                value: String(rating),
                label: t("adminReviews.ratingOption", { count: rating }),
              })),
            ]}
          />
          <FilterDropdown
            label={t("adminReviews.yearFilter")}
            value={year || "ALL"}
            onChange={(value) => {
              setYear(value === "ALL" ? "" : value);
              setMonth("");
              setDay("");
              setPage(1);
            }}
            options={[
              { value: "ALL", label: t("common.all") },
              ...yearOptions.map((option) => ({
                value: option,
                label: option,
              })),
            ]}
          />
          <FilterDropdown
            label={t("adminReviews.monthFilter")}
            value={month || "ALL"}
            disabled={!year}
            onChange={(value) => {
              setMonth(value === "ALL" ? "" : value);
              setDay("");
              setPage(1);
            }}
            options={[
              { value: "ALL", label: t("common.all") },
              ...Array.from({ length: 12 }, (_, index) =>
                String(index + 1),
              ).map((option) => ({
                value: option,
                label: t("adminReviews.monthOption", {
                  month: Number(option),
                }),
              })),
            ]}
          />
          <FilterDropdown
            label={t("adminReviews.dayFilter")}
            value={day || "ALL"}
            disabled={!year || !month}
            onChange={(value) => {
              setDay(value === "ALL" ? "" : value);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: t("common.all") },
              ...Array.from({ length: daysInMonth }, (_, index) =>
                String(index + 1),
              ).map((option) => ({ value: option, label: option })),
            ]}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : error ? (
        <AdminEmpty
          icon={AlertCircle}
          title={t("adminReviews.loadFailed")}
          description={t("adminReviews.loadFailedDescription")}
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
      ) : reviews.length === 0 ? (
        <AdminEmpty
          icon={MessageSquare}
          title={t("common.noResults")}
          description={
            tab === "REPORTED"
              ? t("adminReviews.emptyReported")
              : t("adminConsole.totalCount", { count: 0 })
          }
        />
      ) : (
        <>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>
                  {t("merchant.productList.colProduct")}
                </th>
                <th className={centerTh}>{t("adminUsers.user")}</th>
                <th className={centerTh}>{t("reviews.rating")}</th>
                <th className={centerTh}>{t("reviews.content")}</th>
                <th className={centerTh}>{t("common.status")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {reviews.map((review) => (
                <tr key={review.reviewId} className={adminRow}>
                  <td className={`${adminTd} text-center`}>
                    <p
                      className="mx-auto max-w-[150px] truncate font-semibold text-white"
                      title={productName(review.productId)}
                    >
                      {productName(review.productId)}
                    </p>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <p className="mx-auto max-w-[130px] truncate text-sm font-medium text-white">
                      {review.userDisplayName ??
                        review.userName ??
                        review.userId}
                    </p>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <p className="inline-flex items-center gap-1 text-sm font-semibold text-amber-300">
                      {review.rating}/5
                      <Star size={12} fill="currentColor" />
                    </p>
                    <p className="mt-0.5 whitespace-nowrap text-xs text-slate-400">
                      {formatDateTime(review.createdAt, locale)}
                    </p>
                  </td>
                  <td className={adminTd}>
                    {review.title && (
                      <p className="mb-0.5 line-clamp-1 text-sm font-semibold text-white">
                        {review.title}
                      </p>
                    )}
                    <p className="line-clamp-2 max-w-[480px] text-sm text-slate-300">
                      {review.content}
                    </p>
                    {review.reportReason && (
                      <p className="mt-1 line-clamp-1 text-xs text-rose-300">
                        {t("adminReviews.reportReason", {
                          reason: review.reportReason,
                        })}
                      </p>
                    )}
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <AdminPill
                      tone={TONE[getReviewStatus(review.status).variant]}
                    >
                      {t(getReviewStatus(review.status).labelKey)}
                    </AdminPill>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <div className="flex items-center justify-center gap-1">
                      <RowActionButton
                        icon={Eye}
                        label={t("common.details")}
                        onClick={() => setDetailReview(review)}
                      />
                      {review.status === "VISIBLE" && (
                        <RowActionButton
                          icon={EyeOff}
                          label={t("adminReviews.hide")}
                          tone="warning"
                          onClick={() => setHideTarget(review.reviewId)}
                        />
                      )}
                      {review.status === "HIDDEN" && (
                        <RowActionButton
                          icon={RotateCcw}
                          label={t("adminReviews.restore")}
                          tone="success"
                          loading={
                            restoreMutation.isPending &&
                            restoreMutation.variables === review.reviewId
                          }
                          onClick={() =>
                            restoreMutation.mutate(review.reviewId)
                          }
                        />
                      )}
                      {review.status === "REPORTED" && (
                        <>
                          <RowActionButton
                            icon={CheckCircle2}
                            label={t("adminReviews.dismissReport")}
                            tone="success"
                            loading={
                              dismissReportMutation.isPending &&
                              dismissReportMutation.variables ===
                                review.reviewId
                            }
                            onClick={() =>
                              dismissReportMutation.mutate(review.reviewId)
                            }
                          />
                          <RowActionButton
                            icon={EyeOff}
                            label={t("adminReviews.hide")}
                            tone="warning"
                            onClick={() => setHideTarget(review.reviewId)}
                          />
                        </>
                      )}
                      {review.status !== "DELETED" && (
                        <RowActionButton
                          icon={Trash2}
                          label={t("adminReviews.delete")}
                          tone="danger"
                          onClick={() => setDeleteTarget(review.reviewId)}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminTable>

          <Pagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      {detailReview && (
        <Modal
          isOpen
          onClose={() => setDetailReview(null)}
          title={t("adminReviews.detailTitle")}
          size="2xl"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-400 bg-gray-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-gray-500">
                  {t("merchant.productList.colProduct")}
                </p>
                <p className="font-medium text-gray-900">
                  {productName(detailReview.productId)}
                </p>
              </div>
              <div>
                <p className="text-gray-500">{t("adminUsers.user")}</p>
                <p className="font-medium text-gray-900">
                  {detailReview.userDisplayName ??
                    detailReview.userName ??
                    detailReview.userId}
                </p>
              </div>
              <div>
                <p className="text-gray-500">{t("reviews.rating")}</p>
                <p className="inline-flex items-center gap-1 font-semibold text-amber-600">
                  {detailReview.rating}/5
                  <Star size={13} fill="currentColor" />
                </p>
              </div>
              <div>
                <p className="text-gray-500">{t("common.status")}</p>
                <AdminPill
                  tone={TONE[getReviewStatus(detailReview.status).variant]}
                >
                  {t(getReviewStatus(detailReview.status).labelKey)}
                </AdminPill>
              </div>
            </div>

            <div className="rounded-xl border border-gray-400 p-4">
              {detailReview.title && (
                <p className="mb-1 font-semibold text-gray-900">
                  {detailReview.title}
                </p>
              )}
              <p className="whitespace-pre-line text-sm text-gray-700">
                {detailReview.content || "—"}
              </p>
              {detailReview.reportReason && (
                <p className="mt-2 text-xs text-rose-600">
                  {t("adminReviews.reportReason", {
                    reason: detailReview.reportReason,
                  })}
                </p>
              )}
              <p className="mt-3 text-xs text-gray-500">
                {formatDateTime(detailReview.createdAt, locale)}
              </p>
            </div>

            {detailReview.imageUrls.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-gray-900">
                  {t("common.images")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {detailReview.imageUrls.map((url, index) => (
                    <a
                      key={`${url}-${index}`}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="relative h-24 w-24 overflow-hidden rounded-lg border border-gray-400"
                    >
                      <AppImage
                        src={url}
                        alt={t("adminReviews.imageAlt", { index: index + 1 })}
                        fill
                        sizes="96px"
                        className="object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {detailReview.merchantReply && (
              <div className="rounded-xl border border-purple-200 bg-purple-50 p-4">
                <p className="mb-1 text-xs font-semibold text-purple-700">
                  {t("adminReviews.merchantReply")}
                </p>
                <p className="whitespace-pre-line text-sm text-purple-900">
                  {detailReview.merchantReply}
                </p>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-400 pt-4">
              {detailReview.status === "VISIBLE" && (
                <Button
                  size="admin"
                  variant="warning"
                  onClick={() => {
                    setDetailReview(null);
                    setHideTarget(detailReview.reviewId);
                  }}
                >
                  {t("adminReviews.hide")}
                </Button>
              )}
              {detailReview.status === "REPORTED" && (
                <>
                  <Button
                    size="admin"
                    variant="success"
                    loading={
                      dismissReportMutation.isPending &&
                      dismissReportMutation.variables === detailReview.reviewId
                    }
                    onClick={() =>
                      dismissReportMutation.mutate(detailReview.reviewId)
                    }
                  >
                    {t("adminReviews.dismissReport")}
                  </Button>
                  <Button
                    size="admin"
                    variant="warning"
                    onClick={() => {
                      setDetailReview(null);
                      setHideTarget(detailReview.reviewId);
                    }}
                  >
                    {t("adminReviews.hide")}
                  </Button>
                </>
              )}
              {detailReview.status === "HIDDEN" && (
                <Button
                  size="admin"
                  variant="success"
                  loading={
                    restoreMutation.isPending &&
                    restoreMutation.variables === detailReview.reviewId
                  }
                  onClick={() => restoreMutation.mutate(detailReview.reviewId)}
                >
                  {t("adminReviews.restore")}
                </Button>
              )}
              {detailReview.status !== "DELETED" && (
                <Button
                  size="admin"
                  variant="danger"
                  onClick={() => {
                    setDetailReview(null);
                    setDeleteTarget(detailReview.reviewId);
                  }}
                >
                  {t("adminReviews.delete")}
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}

      <ConfirmDialog
        isOpen={hideTarget !== null}
        onClose={() => setHideTarget(null)}
        onConfirm={() => hideTarget && hideMutation.mutate(hideTarget)}
        title={t("adminReviews.hideTitle")}
        buttonSize="admin"
        message={t("adminReviews.hideMessage")}
        confirmLabel={t("adminReviews.confirmHide")}
        loading={hideMutation.isPending}
      />

      <ConfirmDialog
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
        title={t("adminReviews.deleteTitle")}
        buttonSize="admin"
        message={t("adminReviews.deleteMessage")}
        confirmLabel={t("adminReviews.confirmDelete")}
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}

export default function AdminReviewsPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminReviewsInner />
    </AuthGuard>
  );
}
