"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, Loader2, Zap } from "lucide-react";
import toast from "react-hot-toast";
import {
  Button,
  FilterDropdown,
  Modal,
  Pagination,
  RowActionButton,
} from "@/shared/ui";
import { promptWithSwal } from "@/shared/lib/swal";
import {
  AdminEmpty,
  AdminPill,
  AdminSearch,
  AdminStats,
  AdminTable,
  adminRow,
  adminTd,
} from "@/features/admin";
import {
  campaignService,
  flashSaleService,
  merchantService,
  productService,
} from "@/lib/services";
import type {
  FlashSaleRegistration,
  FlashSaleRegistrationStatus,
} from "@/lib/services/flash-sale.service";
import type { PromotionCampaign } from "@/shared/types";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatCurrency, formatDateTime } from "@/shared/lib/utils";
import { formatVariantLabel } from "@/shared/lib/product-utils";
import { useTranslation, useDebounce } from "@/hooks";

const PAGE_SIZE = 20;

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

type FlashSaleTab = FlashSaleRegistrationStatus | "ALL";

const TABS: Array<{ key: FlashSaleRegistrationStatus; labelKey: string }> = [
  { key: "PENDING", labelKey: "statuses.flashSaleRegistration.PENDING" },
  { key: "APPROVED", labelKey: "statuses.flashSaleRegistration.APPROVED" },
  { key: "REJECTED", labelKey: "statuses.flashSaleRegistration.REJECTED" },
  { key: "CANCELLED", labelKey: "statuses.flashSaleRegistration.CANCELLED" },
];

const STATUS_TONE: Record<
  FlashSaleRegistrationStatus,
  "warning" | "success" | "danger" | "neutral"
> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  CANCELLED: "neutral",
};

export function AdminFlashSalesPanel() {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();
  const [tab, setTab] = useState<FlashSaleTab>("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<FlashSaleRegistration | null>(null);
  const debouncedSearch = useDebounce(search.trim(), 300);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-flash-sales", tab, debouncedSearch],
    queryFn: async () => {
      const searchTerm = debouncedSearch || undefined;
      if (tab !== "ALL") {
        return flashSaleService.listByStatus(tab, 100, searchTerm);
      }
      const lists = await Promise.all(
        TABS.map((entry) =>
          flashSaleService.listByStatus(entry.key, 100, searchTerm),
        ),
      );
      return lists
        .flat()
        .sort((a, b) =>
          (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""),
        );
    },
  });
  const items = useMemo(() => data ?? [], [data]);

  const { data: counts } = useQuery({
    queryKey: ["admin-flash-sales-counts"],
    queryFn: async () => {
      const lists = await Promise.all(
        TABS.map((entry) => flashSaleService.listByStatus(entry.key, 100)),
      );
      return TABS.reduce<Record<FlashSaleRegistrationStatus, number>>(
        (acc, entry, index) => {
          acc[entry.key] = lists[index]?.length ?? 0;
          return acc;
        },
        { PENDING: 0, APPROVED: 0, REJECTED: 0, CANCELLED: 0 },
      );
    },
  });

  const skuIds = useMemo(
    () => [...new Set(items.map((item) => item.skuId))],
    [items],
  );
  const campaignIds = useMemo(
    () => [...new Set(items.map((item) => item.campaignId))],
    [items],
  );
  const merchantIds = useMemo(
    () => [...new Set(items.map((item) => item.merchantId))],
    [items],
  );

  const { data: products = [] } = useQuery({
    queryKey: ["admin-flash-sale-products", skuIds.join(",")],
    queryFn: () => productService.resolveBySkuIds(skuIds),
    enabled: skuIds.length > 0,
  });

  const { data: campaigns = [] } = useQuery({
    queryKey: ["admin-flash-sale-campaigns", campaignIds.join(",")],
    queryFn: async () => {
      const rows = await Promise.all(
        campaignIds.map((id) => campaignService.get(id).catch(() => null)),
      );
      return rows.filter((row): row is PromotionCampaign => row !== null);
    },
    enabled: campaignIds.length > 0,
  });

  const { data: merchants = [] } = useQuery({
    queryKey: ["admin-flash-sale-merchants", merchantIds.join(",")],
    queryFn: async () => {
      const rows = await Promise.all(
        merchantIds.map((id) => merchantService.get(id).catch(() => null)),
      );
      return rows.filter((row): row is NonNullable<typeof row> => row !== null);
    },
    enabled: merchantIds.length > 0,
  });

  const skuLookup = useMemo(() => {
    const map = new Map<
      string,
      { productName: string; variantLabel: string }
    >();
    products.forEach((product) => {
      product.variants.forEach((variant) => {
        map.set(variant.skuId, {
          productName: product.name,
          variantLabel:
            formatVariantLabel(variant.attributeValues) ||
            t("merchant.flashSales.register.defaultVariant"),
        });
      });
    });
    return map;
  }, [products, t]);

  const campaignLookup = useMemo(
    () => new Map(campaigns.map((item) => [item.campaignId, item])),
    [campaigns],
  );
  const merchantLookup = useMemo(
    () => new Map(merchants.map((item) => [item.merchantId, item])),
    [merchants],
  );

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const visible = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function refresh() {
    qc.invalidateQueries({ queryKey: ["admin-flash-sales"] });
    qc.invalidateQueries({ queryKey: ["admin-flash-sales-counts"] });
  }

  const approveMu = useMutation({
    mutationFn: (registrationId: string) =>
      flashSaleService.approve(registrationId),
    onSuccess: () => {
      toast.success(t("adminFlashSales.approveSuccess"));
      setSelected(null);
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const rejectMu = useMutation({
    mutationFn: (vars: { registrationId: string; reason: string }) =>
      flashSaleService.reject(vars.registrationId, vars.reason),
    onSuccess: () => {
      toast.success(t("adminFlashSales.rejectSuccess"));
      setSelected(null);
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  async function handleReject(item: FlashSaleRegistration) {
    const reason = await promptWithSwal({
      title: t("adminFlashSales.rejectTitle"),
      text: t("adminFlashSales.rejectHelp"),
      input: "textarea",
      inputPlaceholder: t("adminFlashSales.reasonPlaceholder"),
      confirmButtonText: t("common.rejected"),
      cancelButtonText: t("common.cancel"),
      variant: "danger",
      buttonSize: "admin",
      requiredMessage: t("adminFlashSales.reasonRequired"),
    });
    if (reason === null) return;
    rejectMu.mutate({ registrationId: item.registrationId, reason });
  }

  const displayCount = (value?: number) =>
    value === undefined ? 0 : value >= 100 ? "100+" : value;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Zap size={18} className="text-purple-300" />
        <h2 className="text-lg font-semibold text-white">
          {t("adminFlashSales.title")}
        </h2>
      </div>

      <AdminStats
        columns="lg:grid-cols-4"
        stats={TABS.map((entry) => ({
          label: t(entry.labelKey),
          value: displayCount(counts?.[entry.key]),
          icon: Zap,
          iconClass:
            entry.key === "PENDING"
              ? "text-amber-300"
              : entry.key === "APPROVED"
                ? "text-emerald-300"
                : entry.key === "REJECTED"
                  ? "text-rose-300"
                  : "text-slate-300",
        }))}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-64 flex-1">
          <AdminSearch
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder={t("adminFlashSales.searchPlaceholder")}
            fullWidth
          />
        </div>
        <FilterDropdown
          label={t("common.status")}
          value={tab}
          onChange={(value) => {
            setTab(value as FlashSaleTab);
            setPage(1);
          }}
          options={[
            { value: "ALL", label: t("common.all") },
            ...TABS.map((entry) => ({
              value: entry.key,
              label: t(entry.labelKey),
            })),
          ]}
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : visible.length === 0 ? (
        <AdminEmpty
          icon={Zap}
          title={t("adminFlashSales.emptyTitle")}
          description={t("adminFlashSales.emptyDescription")}
        />
      ) : (
        <>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>
                  {t("adminFlashSales.productStore")}
                </th>
                <th className={centerTh}>{t("adminFlashSales.campaign")}</th>
                <th className={centerTh}>{t("adminFlashSales.salePrice")}</th>
                <th className={centerTh}>{t("adminFlashSales.stock")}</th>
                <th className={centerTh}>{t("common.status")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const sku = skuLookup.get(item.skuId);
                const campaign = campaignLookup.get(item.campaignId);
                const merchant = merchantLookup.get(item.merchantId);
                const soldPct =
                  item.saleStock > 0
                    ? Math.min(100, (item.soldCount / item.saleStock) * 100)
                    : 0;
                return (
                  <tr key={item.registrationId} className={adminRow}>
                    <td className={`${adminTd} text-center`}>
                      <p className="mx-auto max-w-[220px] truncate font-semibold text-white">
                        {sku?.productName ??
                          t("adminFlashSales.unknownProduct")}
                      </p>
                      {sku?.variantLabel && (
                        <p className="mx-auto max-w-[220px] truncate text-xs text-slate-400">
                          {sku.variantLabel}
                        </p>
                      )}
                      <p className="mx-auto max-w-[220px] truncate text-xs text-slate-500">
                        {merchant?.name ?? "—"}
                      </p>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <p className="text-sm font-medium text-white">
                        {campaign?.name ?? "—"}
                      </p>
                    </td>
                    <td className={`${adminTd} whitespace-nowrap text-center`}>
                      {formatCurrency(item.salePrice, item.currency, locale)}
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <p className="text-xs text-slate-300">
                        {t("adminFlashSales.soldOf", {
                          sold: item.soldCount,
                          stock: item.saleStock,
                        })}
                      </p>
                      <div className="mx-auto mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-500"
                          style={{ width: `${soldPct}%` }}
                        />
                      </div>
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <AdminPill tone={STATUS_TONE[item.status]}>
                        {t(`statuses.flashSaleRegistration.${item.status}`)}
                      </AdminPill>
                      {item.rejectReason && (
                        <p className="mx-auto mt-1 max-w-[180px] text-xs text-rose-300">
                          {item.rejectReason}
                        </p>
                      )}
                    </td>
                    <td className={`${adminTd} text-center`}>
                      <RowActionButton
                        icon={Eye}
                        label={t("common.view")}
                        onClick={() => setSelected(item)}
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

      {selected &&
        (() => {
          const sku = skuLookup.get(selected.skuId);
          const campaign = campaignLookup.get(selected.campaignId);
          const merchant = merchantLookup.get(selected.merchantId);
          return (
            <Modal
              isOpen
              onClose={() => setSelected(null)}
              title={t("adminFlashSales.detailTitle")}
              size="2xl"
            >
              <div className="max-h-[78vh] space-y-5 overflow-y-auto pr-1">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-gray-900">
                      {sku?.productName ?? t("adminFlashSales.unknownProduct")}
                    </h2>
                    {sku?.variantLabel && (
                      <p className="mt-1 text-sm text-gray-500">
                        {sku.variantLabel}
                      </p>
                    )}
                  </div>
                  <AdminPill tone={STATUS_TONE[selected.status]}>
                    {t(`statuses.flashSaleRegistration.${selected.status}`)}
                  </AdminPill>
                </div>

                <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-gray-500">
                      {t("adminFlashSales.merchant")}
                    </p>
                    <p className="font-medium text-gray-900">
                      {merchant?.name ?? "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">
                      {t("adminFlashSales.campaign")}
                    </p>
                    <p className="font-medium text-gray-900">
                      {campaign?.name ?? "—"}
                    </p>
                    {campaign && (
                      <p className="mt-0.5 text-xs text-gray-500">
                        {formatDateTime(campaign.startDate, locale)} →{" "}
                        {formatDateTime(campaign.endDate, locale)}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-gray-500">
                      {t("adminFlashSales.salePrice")}
                    </p>
                    <p className="font-medium text-gray-900">
                      {formatCurrency(
                        selected.salePrice,
                        selected.currency,
                        locale,
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">
                      {t("adminFlashSales.stock")}
                    </p>
                    <p className="font-medium text-gray-900">
                      {t("adminFlashSales.soldOf", {
                        sold: selected.soldCount,
                        stock: selected.saleStock,
                      })}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">
                      {t("adminFlashSales.submitted")}
                    </p>
                    <p className="font-medium text-gray-900">
                      {formatDateTime(selected.submittedAt, locale)}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">
                      {t("adminFlashSales.decidedLabel")}
                    </p>
                    <p className="font-medium text-gray-900">
                      {selected.decidedAt
                        ? formatDateTime(selected.decidedAt, locale)
                        : "—"}
                    </p>
                  </div>
                </div>

                {selected.rejectReason && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    {t("adminFlashSales.rejectReason", {
                      reason: selected.rejectReason,
                    })}
                  </div>
                )}

                {selected.status === "PENDING" && (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-300 pt-4">
                    <Button
                      variant="danger"
                      size="admin"
                      onClick={() => void handleReject(selected)}
                    >
                      {t("adminFlashSales.rejectAction")}
                    </Button>
                    <Button
                      variant="success"
                      size="admin"
                      loading={approveMu.isPending}
                      onClick={() => approveMu.mutate(selected.registrationId)}
                    >
                      {t("adminFlashSales.approveAction")}
                    </Button>
                  </div>
                )}
              </div>
            </Modal>
          );
        })()}
    </div>
  );
}
