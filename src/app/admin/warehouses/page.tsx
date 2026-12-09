"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Loader2,
  PauseCircle,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  Button,
  FilterDropdown,
  Modal,
  Pagination,
  RowActionButton,
  Textarea,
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
import { merchantService, warehouseService } from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatDateTime } from "@/shared/lib/utils";
import { useDebounce, useTranslation } from "@/hooks";
import type { Warehouse, WarehouseStatus } from "@/types";

type StatusTab = "ALL" | WarehouseStatus;

const PAGE_SIZE = 20;

const STATUS_TABS: Array<{ value: StatusTab; labelKey: string }> = [
  { value: "ALL", labelKey: "common.all" },
  { value: "ACTIVE", labelKey: "merchant.warehouses.statusActive" },
  { value: "SUSPENDED", labelKey: "merchant.warehouses.statusSuspended" },
  { value: "INACTIVE", labelKey: "merchant.warehouses.statusInactive" },
];

const STATUS_LABEL_KEY: Record<string, string> = {
  ACTIVE: "merchant.warehouses.statusActive",
  SUSPENDED: "merchant.warehouses.statusSuspended",
  INACTIVE: "merchant.warehouses.statusInactive",
};

const STATUS_TONE: Record<string, "success" | "danger" | "neutral"> = {
  ACTIVE: "success",
  SUSPENDED: "danger",
  INACTIVE: "neutral",
};

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function AdminWarehousesInner() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState<StatusTab>("ALL");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<Warehouse | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<Warehouse | null>(null);
  const [reason, setReason] = useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      "admin-warehouses",
      {
        status: statusFilter,
        search: debouncedSearch.trim(),
        page,
      },
    ],
    queryFn: () =>
      warehouseService.adminList({
        search: debouncedSearch.trim() || undefined,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        page: page - 1,
        size: PAGE_SIZE,
      }),
  });

  const warehouses = useMemo(() => data?.content ?? [], [data]);
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  const { data: warehouseCounts } = useQuery({
    queryKey: ["admin-warehouse-counts"],
    queryFn: async () => {
      const [all, active, suspended, inactive] = await Promise.all([
        warehouseService.adminList({ page: 0, size: 1 }),
        warehouseService.adminList({ page: 0, size: 1, status: "ACTIVE" }),
        warehouseService.adminList({ page: 0, size: 1, status: "SUSPENDED" }),
        warehouseService.adminList({ page: 0, size: 1, status: "INACTIVE" }),
      ]);
      return {
        total: all.totalElements,
        active: active.totalElements,
        suspended: suspended.totalElements,
        inactive: inactive.totalElements,
      };
    },
  });

  const merchantIds = useMemo(
    () => [...new Set(warehouses.map((item) => item.merchantId))],
    [warehouses],
  );
  const { data: merchantNames } = useQuery({
    queryKey: ["admin-warehouse-merchants", merchantIds.join(",")],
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

  const refreshList = () =>
    qc.invalidateQueries({ queryKey: ["admin-warehouses"] });

  const applyUpdated = (updated: Warehouse) => {
    setDetail((current) =>
      current && current.warehouseId === updated.warehouseId
        ? updated
        : current,
    );
  };

  const suspendMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      warehouseService.suspend(id, { reason }),
    onSuccess: (updated) => {
      toast.success(t("adminWarehouses.suspendSuccess"));
      applyUpdated(updated);
      setSuspendTarget(null);
      setReason("");
      void refreshList();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const liftMutation = useMutation({
    mutationFn: (id: string) => warehouseService.liftSuspension(id),
    onSuccess: (updated) => {
      toast.success(t("adminWarehouses.resumeSuccess"));
      applyUpdated(updated);
      void refreshList();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const detailMerchantName = detail
    ? merchantNames?.get(detail.merchantId)
    : undefined;

  return (
    <div className="min-h-screen">
      <AdminHeader icon={WarehouseIcon} title={t("adminWarehouses.title")} />

      <AdminStats
        stats={[
          {
            label: t("adminWarehouses.statsTotal"),
            value: warehouseCounts?.total ?? "—",
            icon: WarehouseIcon,
            iconClass: "text-purple-300",
          },
          {
            label: t("adminWarehouses.statsActive"),
            value: warehouseCounts?.active ?? "—",
            icon: CheckCircle2,
            iconClass: "text-emerald-300",
          },
          {
            label: t("adminWarehouses.statsSuspended"),
            value: warehouseCounts?.suspended ?? "—",
            icon: PauseCircle,
            iconClass: "text-amber-300",
          },
          {
            label: t("adminWarehouses.statsInactive"),
            value: warehouseCounts?.inactive ?? "—",
            icon: AlertTriangle,
            iconClass: "text-slate-300",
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
            placeholder={t("adminWarehouses.searchPlaceholder")}
            fullWidth
          />
        </div>
        <FilterDropdown
          label={t("common.status")}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value as StatusTab);
            setPage(1);
          }}
          options={STATUS_TABS.map((tab) => ({
            value: tab.value,
            label: t(tab.labelKey),
          }))}
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : isError ? (
        <AdminEmpty
          icon={AlertCircle}
          title={t("common.error")}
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
      ) : warehouses.length === 0 ? (
        <AdminEmpty
          icon={WarehouseIcon}
          title={t("common.noResults")}
          description={t("adminConsole.totalCount", { count: 0 })}
        />
      ) : (
        <>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>
                  {t("adminWarehouses.warehouseColumn")}
                </th>
                <th className={centerTh}>{t("adminCod.merchant")}</th>
                <th className={centerTh}>{t("common.address")}</th>
                <th className={centerTh}>{t("common.status")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {warehouses.map((warehouse) => {
                const merchantName = merchantNames?.get(warehouse.merchantId);
                const displayName =
                  warehouse.pickupName?.trim() ||
                  (merchantName
                    ? t("adminWarehouses.warehouseOfMerchant", {
                        name: merchantName,
                      })
                    : t("adminWarehouses.unnamedWarehouse"));
                return (
                  <tr key={warehouse.warehouseId} className={adminRow}>
                    <td className={`${adminTd} text-center`}>
                      <p className="font-semibold text-white">{displayName}</p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <p className="mx-auto max-w-[160px] truncate text-sm font-medium text-white">
                        {merchantNames?.get(warehouse.merchantId) ?? "—"}
                      </p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <span className="mx-auto line-clamp-2 max-w-[260px] text-xs text-slate-300">
                        {warehouse.address ?? t("adminWarehouses.notUpdated")}
                      </span>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <AdminPill
                        tone={STATUS_TONE[warehouse.status] ?? "neutral"}
                      >
                        {t(
                          STATUS_LABEL_KEY[warehouse.status] ??
                            warehouse.status,
                        )}
                      </AdminPill>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <RowActionButton
                        icon={Eye}
                        label={t("common.view")}
                        onClick={() => setDetail(warehouse)}
                      />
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
          title={t("adminWarehouses.title")}
          size="lg"
        >
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold text-gray-900">
                  {detail.pickupName?.trim() ||
                    (detailMerchantName
                      ? t("adminWarehouses.warehouseOfMerchant", {
                          name: detailMerchantName,
                        })
                      : t("adminWarehouses.unnamedWarehouse"))}
                </h2>
                <p className="text-sm text-gray-500">
                  {t("adminWarehouses.warehouseIdLabel")}: {detail.warehouseId}
                </p>
              </div>
              <AdminPill tone={STATUS_TONE[detail.status] ?? "neutral"}>
                {t(STATUS_LABEL_KEY[detail.status] ?? detail.status)}
              </AdminPill>
            </div>

            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-gray-500">{t("adminCod.merchant")}</dt>
                <dd className="mt-0.5 font-medium text-gray-900">
                  {merchantNames?.get(detail.merchantId) ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">
                  {t("adminWarehouses.priority")}
                </dt>
                <dd className="mt-0.5 font-medium text-gray-900">
                  {detail.priorityLevel}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-gray-500">{t("common.address")}</dt>
                <dd className="mt-0.5 font-medium text-gray-900">
                  {detail.address ?? t("adminWarehouses.notUpdated")}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">{t("common.name")}</dt>
                <dd className="mt-0.5 font-medium text-gray-900">
                  {detail.pickupName ?? t("adminWarehouses.notUpdated")}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">{t("common.phone")}</dt>
                <dd className="mt-0.5 font-medium text-gray-900">
                  {detail.pickupPhone ?? t("adminWarehouses.notUpdated")}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">{t("common.createdAt")}</dt>
                <dd className="mt-0.5 font-medium text-gray-900">
                  {detail.createdAt
                    ? formatDateTime(detail.createdAt, locale)
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">{t("common.updatedAt")}</dt>
                <dd className="mt-0.5 font-medium text-gray-900">
                  {detail.updatedAt
                    ? formatDateTime(detail.updatedAt, locale)
                    : "—"}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2 border-t border-gray-300 pt-4">
              {detail.status === "SUSPENDED" ? (
                <Button
                  variant="success"
                  size="admin"
                  onClick={() => liftMutation.mutate(detail.warehouseId)}
                  loading={
                    liftMutation.isPending &&
                    liftMutation.variables === detail.warehouseId
                  }
                >
                  {t("adminWarehouses.resume")}
                </Button>
              ) : detail.status === "ACTIVE" ? (
                <Button
                  variant="danger"
                  size="admin"
                  onClick={() => {
                    setSuspendTarget(detail);
                    setReason("");
                  }}
                >
                  {t("adminWarehouses.suspend")}
                </Button>
              ) : (
                <p className="text-sm text-gray-500">
                  {t("adminWarehouses.closedHelp")}
                </p>
              )}
            </div>
          </div>
        </Modal>
      )}

      {suspendTarget && (
        <Modal
          isOpen
          onClose={() => {
            setSuspendTarget(null);
            setReason("");
          }}
          title={t("adminWarehouses.suspend")}
        >
          <div className="space-y-4">
            <div className="bg-gray-50 rounded-lg p-3 text-xs space-y-1">
              <p>
                <span className="text-gray-500">
                  {t("merchant.inventory.warehouseDropdownLabel")}:
                </span>{" "}
                <span className="">{suspendTarget.warehouseId}</span>
              </p>
              <p>
                <span className="text-gray-500">{t("adminCod.merchant")}:</span>{" "}
                <span className="font-medium">
                  {merchantNames?.get(suspendTarget.merchantId) ?? "—"}
                </span>
              </p>
            </div>
            <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 p-3 rounded-lg">
              <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
              <p>{t("adminWarehouses.suspendWarning")}</p>
            </div>
            <Textarea
              label={t("adminWarehouses.reason")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("adminWarehouses.reasonPlaceholder")}
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <Button
                size="admin"
                variant="outline"
                onClick={() => {
                  setSuspendTarget(null);
                  setReason("");
                }}
              >
                {t("common.cancel")}
              </Button>
              <Button
                size="admin"
                variant="danger"
                loading={suspendMutation.isPending}
                disabled={!reason.trim()}
                onClick={() =>
                  suspendMutation.mutate({
                    id: suspendTarget.warehouseId,
                    reason: reason.trim(),
                  })
                }
              >
                {t("adminWarehouses.suspendAction")}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function AdminWarehousesPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminWarehousesInner />
    </AuthGuard>
  );
}
