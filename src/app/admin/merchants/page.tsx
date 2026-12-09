"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Eye, Loader2, Pause, Percent, Play, Store } from "lucide-react";
import toast from "react-hot-toast";
import {
  Badge,
  Button,
  FilterDropdown,
  Input,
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
  adminPrimaryClass,
  adminRow,
  adminTd,
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import {
  adminUserService,
  geographyService,
  merchantService,
} from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import { hasRole } from "@/shared/lib/role-utils";
import { formatDateTime } from "@/shared/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import type { Merchant, MerchantStatus } from "@/types";
import { useDebounce, useTranslation } from "@/hooks";

const statusConfig: Record<
  MerchantStatus,
  { labelKey: string; tone: "success" | "warning" | "danger" }
> = {
  PENDING: { labelKey: "statuses.merchant.PENDING", tone: "warning" },
  ACTIVE: { labelKey: "statuses.merchant.ACTIVE", tone: "success" },
  SUSPENDED: { labelKey: "statuses.merchant.SUSPENDED", tone: "warning" },
  CLOSED: { labelKey: "statuses.merchant.CLOSED", tone: "danger" },
};

const STATUSES: MerchantStatus[] = ["PENDING", "ACTIVE", "SUSPENDED", "CLOSED"];

const PAGE_SIZE = 20;

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

type ActionType = "suspend" | "activate" | "close";

function DetailField({
  label,
  value,
  mono,
  className,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-gray-500">{label}</p>
      <p
        className={`font-medium text-gray-900 ${
          mono ? "break-all text-sm" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function AdminMerchantsInner() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const userRoles = useAuthStore((s) => s.user?.roles ?? []);
  const canManageCommission = hasRole(userRoles, "SYSTEM_ADMIN");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState<"" | MerchantStatus>("");
  const [provinceFilter, setProvinceFilter] = useState("");
  const [page, setPage] = useState(1);

  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [actionType, setActionType] = useState<ActionType | null>(null);
  const [reason, setReason] = useState("");
  const [commissionModal, setCommissionModal] = useState(false);
  const [commissionInput, setCommissionInput] = useState("");

  const { data: ownerProfile } = useQuery({
    queryKey: ["admin-merchant-owner", merchant?.ownerId],
    queryFn: () => adminUserService.get(merchant!.ownerId),
    enabled: detailOpen && !!merchant?.ownerId,
  });

  const { data: globalCommission } = useQuery({
    queryKey: ["admin-platform-commission"],
    queryFn: () => merchantService.getGlobalCommissionRate(),
    enabled: canManageCommission,
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["admin-merchant-list"],
    queryFn: () => merchantService.listPaged(0, 100),
  });

  const { data: provinces = [] } = useQuery({
    queryKey: ["provinces", "VN"],
    queryFn: () => geographyService.listProvinces("VN"),
    staleTime: 5 * 60 * 1000,
  });

  const allMerchants = useMemo(() => data?.content ?? [], [data]);

  const provinceOptions = useMemo(() => {
    const usedCodes = new Set(
      allMerchants
        .map((item) => item.provinceCode)
        .filter((code): code is string => Boolean(code)),
    );
    return provinces
      .filter(
        (province) =>
          !province.code.startsWith("VN-") && usedCodes.has(province.code),
      )
      .map((province) => ({
        code: province.code,
        name:
          locale === "en" && province.nameEn ? province.nameEn : province.name,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [provinces, allMerchants, locale]);

  const filtered = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase();
    return allMerchants.filter((item) => {
      const matchesSearch =
        !term ||
        item.name.toLowerCase().includes(term) ||
        item.merchantId.toLowerCase().includes(term) ||
        item.ownerId.toLowerCase().includes(term) ||
        (item.contactPhone ?? "").toLowerCase().includes(term);
      const matchesStatus = !statusFilter || item.status === statusFilter;
      const matchesProvince =
        !provinceFilter || item.provinceCode === provinceFilter;
      return matchesSearch && matchesStatus && matchesProvince;
    });
  }, [allMerchants, debouncedSearch, statusFilter, provinceFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const countByStatus = (status: MerchantStatus) =>
    allMerchants.filter((item) => item.status === status).length;

  const openDetail = (target: Merchant) => {
    setMerchant(target);
    setDetailOpen(true);
  };

  const refreshList = () => {
    qc.invalidateQueries({ queryKey: ["admin-merchant-list"] });
    void refetch();
  };

  const suspendMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      merchantService.suspend(id, { reason }),
    onSuccess: (updated) => {
      setMerchant(updated);
      toast.success(t("adminMerchants.suspendSuccess"));
      refreshList();
      closeAction();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const activateMutation = useMutation({
    mutationFn: ({
      id,
      reason,
    }: {
      id: string;
      reason: string;
      wasPending?: boolean;
    }) => merchantService.activate(id, { reason }),
    onSuccess: (updated, variables) => {
      setMerchant(updated);
      toast.success(
        t(
          variables.wasPending
            ? "adminMerchants.approveSuccess"
            : "adminMerchants.activateSuccess",
        ),
      );
      refreshList();
      closeAction();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const closeMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      merchantService.adminClose(id, { reason }),
    onSuccess: (updated) => {
      setMerchant(updated);
      toast.success(t("adminMerchants.closeSuccess"));
      refreshList();
      closeAction();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  function closeAction() {
    setActionType(null);
    setReason("");
  }

  const globalCommissionMutation = useMutation({
    mutationFn: (rate: number) =>
      merchantService.updateGlobalCommissionRate(rate),
    onSuccess: () => {
      setCommissionModal(false);
      setCommissionInput("");
      void qc.invalidateQueries({ queryKey: ["admin-platform-commission"] });
      toast.success(t("adminMerchants.globalCommissionSuccess"));
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  function submitGlobalCommission() {
    const rate = Number(commissionInput);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      toast.error(t("adminMerchants.commissionInvalid"));
      return;
    }
    globalCommissionMutation.mutate(rate / 100);
  }

  function submitAction() {
    if (!merchant || !actionType) return;
    if (!reason.trim()) {
      toast.error(t("adminMerchants.reasonRequired"));
      return;
    }
    const payload = { id: merchant.merchantId, reason: reason.trim() };
    if (actionType === "suspend") suspendMutation.mutate(payload);
    if (actionType === "activate")
      activateMutation.mutate({
        ...payload,
        wasPending: merchant.status === "PENDING",
      });
    if (actionType === "close") closeMutation.mutate(payload);
  }

  const isPending =
    suspendMutation.isPending ||
    activateMutation.isPending ||
    closeMutation.isPending;

  return (
    <div className="min-h-screen">
      <AdminHeader icon={Store} title={t("adminMerchants.title")} />

      <AdminStats
        stats={[
          {
            label: t("adminConsole.stats.total"),
            value: data?.totalElements ?? allMerchants.length,
            icon: Store,
          },
          {
            label: t("adminConsole.stats.active"),
            value: countByStatus("ACTIVE"),
            icon: Play,
            iconClass: "text-emerald-300",
          },
          {
            label: t("adminConsole.stats.suspended"),
            value: countByStatus("SUSPENDED"),
            icon: Pause,
            iconClass: "text-amber-300",
          },
          {
            label: t("statuses.merchant.PENDING"),
            value: countByStatus("PENDING"),
            icon: Clock,
            iconClass: "text-sky-300",
          },
        ]}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-64 flex-1">
          <AdminSearch
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder={t("adminMerchants.searchPlaceholder")}
            fullWidth
          />
        </div>
        <FilterDropdown
          label={t("common.status")}
          value={statusFilter || "ALL"}
          onChange={(value) => {
            setStatusFilter(value === "ALL" ? "" : (value as MerchantStatus));
            setPage(1);
          }}
          options={[
            { value: "ALL", label: t("common.all") },
            ...STATUSES.map((status) => ({
              value: status,
              label: t(statusConfig[status].labelKey),
            })),
          ]}
        />
        <FilterDropdown
          label={t("adminMerchants.province")}
          value={provinceFilter || "ALL"}
          onChange={(value) => {
            setProvinceFilter(value === "ALL" ? "" : value);
            setPage(1);
          }}
          options={[
            { value: "ALL", label: t("common.all") },
            ...provinceOptions.map((province) => ({
              value: province.code,
              label: province.name,
            })),
          ]}
        />
      </div>

      {canManageCommission && (
        <div className="mb-5 rounded-2xl border border-gray-500 bg-white/[0.04] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-2">
                <Percent size={16} className="text-purple-300" />
                <h2 className="text-sm font-semibold text-white">
                  {t("adminMerchants.globalCommissionTitle")}
                </h2>
              </div>
              <p className="text-xs text-slate-400">
                {t("adminMerchants.globalCommissionDescription")}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t("adminMerchants.globalCommissionCurrent")}
                </p>
                <p className="text-2xl font-semibold text-white">
                  {globalCommission?.commissionRate != null
                    ? `${(globalCommission.commissionRate * 100).toFixed(2)}%`
                    : "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCommissionInput(
                    globalCommission?.commissionRate != null
                      ? (globalCommission.commissionRate * 100).toFixed(2)
                      : "",
                  );
                  setCommissionModal(true);
                }}
                className={adminPrimaryClass}
              >
                {t("adminMerchants.globalCommissionAdjust")}
              </button>
            </div>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : pageItems.length === 0 ? (
        <AdminEmpty
          icon={Store}
          title={t("adminMerchants.emptyTitle")}
          description={t("adminMerchants.emptyDescription")}
        />
      ) : (
        <>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>{t("adminMerchants.title")}</th>
                <th className={centerTh}>{t("adminMerchants.businessType")}</th>
                <th className={centerTh}>{t("common.status")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((item) => (
                <tr key={item.merchantId} className={adminRow}>
                  <td className={`${adminTd} text-center`}>
                    <p className="mx-auto max-w-[220px] truncate font-semibold text-white">
                      {item.name}
                    </p>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    {item.businessType
                      ? t(
                          `merchant.register.businessTypeOptions.${item.businessType}`,
                        )
                      : "—"}
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <AdminPill tone={statusConfig[item.status].tone}>
                      {t(statusConfig[item.status].labelKey)}
                    </AdminPill>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <RowActionButton
                      icon={Eye}
                      label={t("common.view")}
                      onClick={() => openDetail(item)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminTable>

          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      {detailOpen && merchant !== null && (
        <Modal
          isOpen
          onClose={() => setDetailOpen(false)}
          title={t("adminMerchants.detailTitle")}
          size="full"
        >
          {merchant && (
            <div className="max-h-[80vh] space-y-6 overflow-y-auto pr-2">
              <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <DetailField
                  label={t("adminMerchants.storeName")}
                  value={merchant.name}
                />
                <DetailField
                  label={t("adminMerchants.merchantId")}
                  value={merchant.merchantId}
                  mono
                />
                <div>
                  <p className="text-gray-500">{t("adminMerchants.logo")}</p>
                  {merchant.logoUrl ? (
                    <a
                      href={merchant.logoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={merchant.logoUrl}
                      className="block max-w-full truncate font-medium text-purple-600 hover:underline"
                    >
                      {merchant.logoUrl}
                    </a>
                  ) : (
                    <p className="font-medium text-gray-900">
                      {t("adminMerchants.notUpdated")}
                    </p>
                  )}
                </div>
                <DetailField
                  label={t("adminMerchants.ownerId")}
                  value={
                    ownerProfile ? (
                      <>
                        <span>
                          {ownerProfile.displayName ??
                            ownerProfile.username ??
                            "—"}
                        </span>
                        {ownerProfile.email && (
                          <span className="block text-xs font-normal text-gray-500">
                            {ownerProfile.email}
                          </span>
                        )}
                      </>
                    ) : (
                      "—"
                    )
                  }
                />
                <div>
                  <p className="text-gray-500">{t("common.status")}</p>
                  <Badge
                    variant={
                      statusConfig[merchant.status].tone === "danger"
                        ? "danger"
                        : statusConfig[merchant.status].tone === "success"
                          ? "success"
                          : "warning"
                    }
                    className="!mt-1 !rounded-full !px-3 !py-1 !text-xs"
                  >
                    {t(statusConfig[merchant.status].labelKey)}
                  </Badge>
                </div>
                <DetailField
                  label={t("adminMerchants.businessType")}
                  value={
                    merchant.businessType
                      ? t(
                          `merchant.register.businessTypeOptions.${merchant.businessType}`,
                        )
                      : "—"
                  }
                />
                <DetailField
                  label={t("adminMerchants.taxCode")}
                  value={
                    merchant.taxCode?.trim() ||
                    (merchant.businessType === "INDIVIDUAL"
                      ? "—"
                      : t("adminMerchants.notUpdated"))
                  }
                />
                <DetailField
                  label={t("adminMerchants.contactPhone")}
                  value={
                    merchant.contactPhone?.trim() ||
                    t("adminMerchants.notUpdated")
                  }
                />
                <DetailField
                  label={t("adminMerchants.province")}
                  value={merchant.provinceName ?? "—"}
                />
                <DetailField
                  label={t("adminMerchants.pickupAddress")}
                  value={
                    merchant.pickupAddress?.trim() ||
                    t("adminMerchants.notUpdated")
                  }
                />
                <DetailField
                  label={t("adminMerchants.sellerTerms")}
                  value={
                    merchant.sellerTermsAcceptedAt
                      ? formatDateTime(merchant.sellerTermsAcceptedAt, locale)
                      : t("adminMerchants.notUpdated")
                  }
                />
                <DetailField
                  label={t("common.createdAt")}
                  value={formatDateTime(merchant.createdAt, locale)}
                />
                <DetailField
                  label={t("common.updatedAt")}
                  value={formatDateTime(merchant.updatedAt, locale)}
                />
                <div className="sm:col-span-2">
                  <p className="text-gray-500">{t("common.description")}</p>
                  <p className="font-medium text-gray-900">
                    {merchant.description ?? "—"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-300 pt-4">
                {merchant.status === "ACTIVE" && (
                  <Button
                    variant="danger"
                    size="admin"
                    onClick={() => setActionType("suspend")}
                  >
                    {t("adminMerchants.suspend")}
                  </Button>
                )}
                {(merchant.status === "SUSPENDED" ||
                  merchant.status === "PENDING") && (
                  <Button
                    variant="success"
                    size="admin"
                    onClick={() => setActionType("activate")}
                  >
                    {merchant.status === "PENDING"
                      ? t("adminMerchants.approve")
                      : t("adminMerchants.activate")}
                  </Button>
                )}
                {merchant.status !== "CLOSED" && (
                  <Button
                    variant="danger"
                    size="admin"
                    onClick={() => setActionType("close")}
                  >
                    {t("adminMerchants.close")}
                  </Button>
                )}
              </div>
            </div>
          )}
        </Modal>
      )}

      {actionType !== null && (
        <Modal
          isOpen
          onClose={closeAction}
          title={
            actionType === "suspend"
              ? t("adminMerchants.suspendTitle")
              : actionType === "activate"
                ? merchant?.status === "PENDING"
                  ? t("adminMerchants.approveTitle")
                  : t("adminMerchants.activateTitle")
                : t("adminMerchants.closeTitle")
          }
        >
          <div className="space-y-4">
            {actionType === "close" ? (
              <>
                <p className="text-sm text-gray-600">
                  {t("adminMerchants.closeWarning")}
                </p>
                <p className="text-xs text-gray-500">
                  {t("adminMerchants.closeOpenOrdersHint")}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-600">
                  {t("adminMerchants.auditHelp")}
                </p>
                {actionType === "suspend" && (
                  <p className="text-xs text-gray-500">
                    {t("adminMerchants.suspendHint")}
                  </p>
                )}
              </>
            )}
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("adminMerchants.reasonPlaceholder")}
              rows={4}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            <div className="flex justify-end gap-2">
              <Button
                size="admin"
                variant="outline"
                onClick={closeAction}
                disabled={isPending}
              >
                {t("common.cancel")}
              </Button>
              <Button
                size="admin"
                variant={
                  actionType === "close" || actionType === "suspend"
                    ? "danger"
                    : "success"
                }
                onClick={submitAction}
                loading={isPending}
              >
                {t("common.confirm")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {commissionModal && (
        <Modal
          isOpen
          onClose={() => setCommissionModal(false)}
          title={t("adminMerchants.globalCommissionModalTitle")}
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              {t("adminMerchants.globalCommissionDescription")}
            </p>
            <Input
              label={t("adminMerchants.commissionRateLabel")}
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={commissionInput}
              onChange={(e) => setCommissionInput(e.target.value)}
              placeholder="5.00"
            />
            <div className="flex justify-end gap-2">
              <Button
                size="admin"
                variant="outline"
                onClick={() => setCommissionModal(false)}
                disabled={globalCommissionMutation.isPending}
              >
                {t("common.cancel")}
              </Button>
              <Button
                size="admin"
                onClick={submitGlobalCommission}
                loading={globalCommissionMutation.isPending}
                disabled={!commissionInput.trim()}
                className={adminPrimaryClass}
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

export default function AdminMerchantsPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminMerchantsInner />
    </AuthGuard>
  );
}
