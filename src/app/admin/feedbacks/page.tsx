"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  MessageSquare,
  Star,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  Button,
  FilterDropdown,
  Modal,
  Pagination,
  RowActionButton,
  Select,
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
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import { adminFeedbackService, adminUserService } from "@/lib/services";
import type {
  FeedbackCategory,
  FeedbackResponse,
  FeedbackStatus,
} from "@/lib/services/feedback.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatDateTime } from "@/shared/lib/utils";
import { useDebounce, useTranslation } from "@/hooks";

const STATUSES: FeedbackStatus[] = ["OPEN", "IN_REVIEW", "RESOLVED", "CLOSED"];

const CATEGORIES: FeedbackCategory[] = [
  "GENERAL",
  "BUG",
  "FEATURE_REQUEST",
  "COMPLAINT",
  "CONTACT",
];

const STATUS_CFG: Record<
  FeedbackStatus,
  {
    labelKey: string;
    variant: "default" | "info" | "success" | "warning" | "danger";
  }
> = {
  OPEN: { labelKey: "statuses.feedback.OPEN", variant: "warning" },
  IN_REVIEW: { labelKey: "statuses.feedback.IN_REVIEW", variant: "info" },
  RESOLVED: { labelKey: "statuses.feedback.RESOLVED", variant: "success" },
  CLOSED: { labelKey: "statuses.feedback.CLOSED", variant: "default" },
};

const TONE = {
  default: "neutral",
  info: "info",
  success: "success",
  warning: "warning",
  danger: "danger",
} as const;

const NEXT_STATUSES: Record<FeedbackStatus, FeedbackStatus[]> = {
  OPEN: ["IN_REVIEW", "RESOLVED", "CLOSED"],
  IN_REVIEW: ["RESOLVED", "CLOSED"],
  RESOLVED: ["CLOSED"],
  CLOSED: [],
};

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function AdminFeedbacksInner() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"" | FeedbackStatus>("");
  const [categoryFilter, setCategoryFilter] = useState<"" | FeedbackCategory>(
    "",
  );
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [page, setPage] = useState(0);
  const size = 30;
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");

  const [active, setActive] = useState<FeedbackResponse | null>(null);
  const [reply, setReply] = useState("");
  const [statusValue, setStatusValue] = useState<FeedbackStatus>("OPEN");

  const searchTerm = debouncedSearch.trim() || undefined;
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

  const { data, isLoading, isError } = useQuery({
    queryKey: [
      "admin-feedbacks",
      {
        status: tab,
        category: categoryFilter,
        search: searchTerm,
        from,
        to,
        page,
      },
    ],
    queryFn: () =>
      adminFeedbackService.list({
        status: (tab || undefined) as FeedbackStatus | undefined,
        category: (categoryFilter || undefined) as FeedbackCategory | undefined,
        search: searchTerm,
        from,
        to,
        page,
        size,
      }),
  });
  const items = data?.content ?? [];
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  const { data: feedbackCounts } = useQuery({
    queryKey: ["admin-feedback-counts"],
    queryFn: async () => {
      const lists = await Promise.all(
        STATUSES.map((status) =>
          adminFeedbackService.list({ status, page: 0, size: 1 }),
        ),
      );
      return STATUSES.reduce<Record<string, number>>((acc, status, index) => {
        acc[status] = lists[index]?.totalElements ?? 0;
        return acc;
      }, {});
    },
  });

  const userIds = [
    ...new Set(items.map((item) => item.userId).filter(Boolean)),
  ] as string[];
  const { data: senders } = useQuery({
    queryKey: ["admin-feedback-senders", userIds.join(",")],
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

  const handlerId = active?.handledBy;
  const { data: handler } = useQuery({
    queryKey: ["admin-feedback-handler", handlerId],
    queryFn: () => adminUserService.get(handlerId!).catch(() => null),
    enabled: !!handlerId,
  });

  function refresh() {
    qc.invalidateQueries({ queryKey: ["admin-feedbacks"] });
    qc.invalidateQueries({ queryKey: ["admin-feedback-counts"] });
  }

  const replyMu = useMutation({
    mutationFn: (vars: {
      feedbackId: string;
      reply: string;
      newStatus?: FeedbackStatus;
    }) =>
      adminFeedbackService.reply(vars.feedbackId, {
        reply: vars.reply,
        newStatus: vars.newStatus,
      }),
    onSuccess: () => {
      toast.success(t("adminFeedbacks.replySuccess"));
      closeDetail();
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const statusMu = useMutation({
    mutationFn: (vars: { feedbackId: string; status: FeedbackStatus }) =>
      adminFeedbackService.changeStatus(vars.feedbackId, vars.status),
    onSuccess: () => {
      toast.success(t("adminFeedbacks.statusSuccess"));
      closeDetail();
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  function openDetail(fb: FeedbackResponse) {
    setActive(fb);
    setReply(fb.adminReply ?? "");
    setStatusValue(fb.status);
  }

  function closeDetail() {
    setActive(null);
    setReply("");
  }

  function save() {
    if (!active) return;
    const statusChanged = statusValue !== active.status;
    if (!reply.trim() && !statusChanged) {
      toast.error(t("adminFeedbacks.replyRequired"));
      return;
    }
    if (reply.trim()) {
      replyMu.mutate({
        feedbackId: active.feedbackId,
        reply: reply.trim(),
        newStatus: statusChanged ? statusValue : undefined,
      });
    } else {
      statusMu.mutate({ feedbackId: active.feedbackId, status: statusValue });
    }
  }

  const totalCount = STATUSES.reduce(
    (sum, status) => sum + (feedbackCounts?.[status] ?? 0),
    0,
  );

  const senderName = (fb: FeedbackResponse) =>
    (fb.userId && senders?.get(fb.userId)?.displayName) ||
    (fb.userId && senders?.get(fb.userId)?.username) ||
    fb.userId ||
    "—";
  const senderEmail = (fb: FeedbackResponse) =>
    fb.contactEmail ||
    (fb.userId ? senders?.get(fb.userId)?.email : null) ||
    "—";

  return (
    <div className="min-h-screen">
      <AdminHeader icon={MessageSquare} title={t("adminFeedbacks.title")} />

      <AdminStats
        columns="lg:grid-cols-5"
        stats={[
          {
            label: t("adminFeedbacks.statsTotal"),
            value: totalCount,
            icon: MessageSquare,
          },
          {
            label: t("statuses.feedback.OPEN"),
            value: feedbackCounts?.OPEN ?? 0,
            icon: Clock,
            iconClass: "text-amber-300",
          },
          {
            label: t("statuses.feedback.IN_REVIEW"),
            value: feedbackCounts?.IN_REVIEW ?? 0,
            icon: Eye,
            iconClass: "text-sky-300",
          },
          {
            label: t("statuses.feedback.RESOLVED"),
            value: feedbackCounts?.RESOLVED ?? 0,
            icon: CheckCircle2,
            iconClass: "text-emerald-300",
          },
          {
            label: t("statuses.feedback.CLOSED"),
            value: feedbackCounts?.CLOSED ?? 0,
            icon: XCircle,
            iconClass: "text-slate-300",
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
                setPage(0);
              }}
              placeholder={t("adminFeedbacks.searchPlaceholder")}
              fullWidth
            />
          </div>
          <FilterDropdown
            label={t("common.status")}
            value={tab || "ALL"}
            onChange={(value) => {
              setTab(value === "ALL" ? "" : (value as FeedbackStatus));
              setPage(0);
            }}
            options={[
              { value: "ALL", label: t("common.all") },
              ...STATUSES.map((status) => ({
                value: status,
                label: t(STATUS_CFG[status].labelKey),
              })),
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterDropdown
            label={t("adminFeedbacks.category")}
            value={categoryFilter || "ALL"}
            onChange={(value) => {
              setCategoryFilter(
                value === "ALL" ? "" : (value as FeedbackCategory),
              );
              setPage(0);
            }}
            options={[
              { value: "ALL", label: t("common.all") },
              ...CATEGORIES.map((category) => ({
                value: category,
                label: t(`adminFeedbacks.categories.${category}`),
              })),
            ]}
          />
          <FilterDropdown
            label={t("adminFeedbacks.yearFilter")}
            value={year || "ALL"}
            onChange={(value) => {
              setYear(value === "ALL" ? "" : value);
              setMonth("");
              setDay("");
              setPage(0);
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
            label={t("adminFeedbacks.monthFilter")}
            value={month || "ALL"}
            disabled={!year}
            onChange={(value) => {
              setMonth(value === "ALL" ? "" : value);
              setDay("");
              setPage(0);
            }}
            options={[
              { value: "ALL", label: t("common.all") },
              ...Array.from({ length: 12 }, (_, index) =>
                String(index + 1),
              ).map((option) => ({
                value: option,
                label: t("adminFeedbacks.monthOption", {
                  month: Number(option),
                }),
              })),
            ]}
          />
          <FilterDropdown
            label={t("adminFeedbacks.dayFilter")}
            value={day || "ALL"}
            disabled={!year || !month}
            onChange={(value) => {
              setDay(value === "ALL" ? "" : value);
              setPage(0);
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
      ) : isError ? (
        <AdminEmpty
          icon={AlertCircle}
          title={t("adminFeedbacks.errorTitle")}
          description={t("adminFeedbacks.errorDescription")}
        />
      ) : items.length === 0 ? (
        <AdminEmpty
          icon={MessageSquare}
          title={t("adminFeedbacks.emptyTitle")}
          description={t("adminFeedbacks.emptyDescription")}
        />
      ) : (
        <AdminTable>
          <thead>
            <tr className="border-b border-slate-500/60 bg-white/[0.03]">
              <th className={centerTh}>{t("adminFeedbacks.sender")}</th>
              <th className={centerTh}>{t("adminFeedbacks.category")}</th>
              <th className={`${centerTh} w-[200px]`}>
                {t("adminFeedbacks.subject")}
              </th>
              <th className={centerTh}>{t("common.status")}</th>
              <th className={centerTh}>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((fb) => {
              const cfg = STATUS_CFG[fb.status];
              return (
                <tr key={fb.feedbackId} className={adminRow}>
                  <td className={`${adminTd} text-center`}>
                    <p className="mx-auto max-w-[160px] truncate font-medium text-white">
                      {senderName(fb)}
                    </p>
                    <p className="mx-auto max-w-[180px] truncate text-xs text-slate-400">
                      {senderEmail(fb)}
                    </p>
                    {fb.contactPhone && (
                      <p className="text-xs text-slate-500">
                        {fb.contactPhone}
                      </p>
                    )}
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <div className="flex flex-col items-center gap-1">
                      <AdminPill tone="neutral">
                        {t(`adminFeedbacks.categories.${fb.category}`)}
                      </AdminPill>
                      {fb.rating != null && (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-300">
                          <Star size={11} fill="currentColor" /> {fb.rating}/5
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={`${adminTd} w-[200px]`}>
                    <p className="max-w-[200px] truncate text-sm font-semibold text-white">
                      {fb.subject?.trim() || "—"}
                    </p>
                    <p className="mt-0.5 max-w-[200px] truncate text-xs text-slate-400">
                      {formatDateTime(fb.createdAt, locale)}
                    </p>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <AdminPill tone={TONE[cfg.variant]}>
                      {t(cfg.labelKey)}
                    </AdminPill>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <RowActionButton
                      icon={MessageSquare}
                      label={t("adminFeedbacks.reply")}
                      tone="purple"
                      onClick={() => openDetail(fb)}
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
        onPageChange={(nextPage) => setPage(nextPage - 1)}
      />

      {active && (
        <Modal
          isOpen
          onClose={closeDetail}
          title={t("adminFeedbacks.detailTitle")}
          size="2xl"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-400 bg-gray-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-gray-500">{t("adminFeedbacks.sender")}</p>
                <p className="font-medium text-gray-900">
                  {senderName(active)}
                </p>
              </div>
              <div>
                <p className="text-gray-500">Email</p>
                <p className="break-all font-medium text-gray-900">
                  {senderEmail(active)}
                </p>
              </div>
              <div>
                <p className="text-gray-500">{t("common.phone")}</p>
                <p className="font-medium text-gray-900">
                  {active.contactPhone ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-gray-500">{t("adminFeedbacks.category")}</p>
                <p className="font-medium text-gray-900">
                  {t(`adminFeedbacks.categories.${active.category}`)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-gray-400 p-4">
              {active.subject && (
                <p className="mb-1 font-semibold text-gray-900">
                  {active.subject}
                </p>
              )}
              <p className="whitespace-pre-line text-sm text-gray-700">
                {active.content}
              </p>
              {active.rating != null && (
                <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                  <Star size={12} fill="currentColor" /> {active.rating}/5
                </p>
              )}
            </div>

            {active.adminReply && (
              <div className="rounded-xl border border-purple-200 bg-purple-50 p-4">
                <p className="mb-1 text-xs font-semibold text-purple-700">
                  {t("adminFeedbacks.adminReply")}
                  {active.handledBy && (
                    <span className="font-normal text-purple-500">
                      {" · "}
                      {handler?.displayName ??
                        handler?.username ??
                        t("adminFeedbacks.adminFallback")}
                      {active.handledAt &&
                        ` · ${formatDateTime(active.handledAt, locale)}`}
                    </span>
                  )}
                </p>
                <p className="whitespace-pre-line text-sm text-purple-900">
                  {active.adminReply}
                </p>
              </div>
            )}

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                {t("adminFeedbacks.replyContent")}
              </label>
              <textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                readOnly={active.status === "CLOSED"}
                rows={4}
                className={`w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 ${
                  active.status === "CLOSED"
                    ? "cursor-not-allowed bg-gray-100 text-gray-500"
                    : ""
                }`}
                placeholder={t("adminFeedbacks.replyPlaceholder")}
              />
            </div>

            <Select
              label={t("adminFeedbacks.statusAfterReply")}
              value={statusValue}
              onChange={(value) => setStatusValue(value as FeedbackStatus)}
              disabled={active.status === "CLOSED"}
              options={[active.status, ...NEXT_STATUSES[active.status]].map(
                (status) => ({
                  value: status,
                  label: t(STATUS_CFG[status].labelKey),
                }),
              )}
            />

            <div className="flex justify-end gap-2 border-t border-gray-400 pt-4">
              <Button size="admin" variant="outline" onClick={closeDetail}>
                {t("common.cancel")}
              </Button>
              <Button
                size="admin"
                className={adminPrimaryClass}
                onClick={save}
                disabled={active.status === "CLOSED"}
                loading={replyMu.isPending || statusMu.isPending}
              >
                {t("common.save")}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function AdminFeedbacksPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminFeedbacksInner />
    </AuthGuard>
  );
}
