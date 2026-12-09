"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Lock, Package } from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";
import { AdminHeader, AdminSearch, AdminStats } from "@/features/admin";
import { FilterDropdown } from "@/shared/ui";
import {
  inventoryService,
  merchantService,
  productService,
  warehouseService,
} from "@/lib/services";
import { useDebounce, useTranslation } from "@/hooks";
import { useAuthStore } from "@/stores/auth.store";
import { hasRole } from "@/shared/lib/role-utils";
import { InventoryTable, type ProductLookup } from "./InventoryTable";
import { AdminReservationsPanel } from "./AdminReservationsPanel";

type StockFilter = "" | "low" | "locked";
type InventoryTab = "stock" | "reservations";

function AdminInventoryInner() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const roles = useAuthStore((s) => s.user?.roles ?? []);
  const canManageReservations = hasRole(roles, "SYSTEM_ADMIN");
  const [tab, setTab] = useState<InventoryTab>("stock");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [stockStatus, setStockStatus] = useState<StockFilter>("");
  const [merchantId, setMerchantId] = useState("");
  const [page, setPage] = useState(0);
  const size = 30;

  const { data: stats } = useQuery({
    queryKey: ["admin-inventory", "stats"],
    queryFn: () => inventoryService.adminStats(),
  });

  const { data: merchantPage } = useQuery({
    queryKey: ["admin-inventory-merchants"],
    queryFn: () => merchantService.listPaged(0, 100),
  });
  const merchants = merchantPage?.content ?? [];
  const merchantNames = useMemo(
    () =>
      new Map(
        (merchantPage?.content ?? []).map((merchant) => [
          merchant.merchantId,
          merchant.name,
        ]),
      ),
    [merchantPage],
  );

  const { data: warehousePage } = useQuery({
    queryKey: ["admin-inventory-warehouses"],
    queryFn: () => warehouseService.adminList({ page: 0, size: 100 }),
  });
  const warehouseMap = useMemo(
    () =>
      new Map(
        (warehousePage?.content ?? []).map((warehouse) => [
          warehouse.warehouseId,
          warehouse,
        ]),
      ),
    [warehousePage],
  );

  const { data, isLoading } = useQuery({
    queryKey: [
      "admin-inventory",
      "list",
      { merchantId, search: debouncedSearch.trim(), stockStatus, page },
    ],
    queryFn: () =>
      inventoryService.adminList({
        merchantId: merchantId || undefined,
        search: debouncedSearch.trim() || undefined,
        stockStatus: stockStatus || undefined,
        page,
        size,
      }),
  });

  const items = data?.content ?? [];
  const totalElements = data?.totalElements ?? 0;

  const skuIds = useMemo(
    () => [...new Set((data?.content ?? []).map((item) => item.skuId))],
    [data],
  );
  const { data: products } = useQuery({
    queryKey: ["admin-inventory-products", skuIds.join(",")],
    queryFn: () => productService.resolveBySkuIds(skuIds),
    enabled: skuIds.length > 0,
  });
  const productBySku = useMemo<ProductLookup>(() => {
    const map: ProductLookup = new Map();
    for (const product of products ?? []) {
      for (const variant of product.variants) {
        map.set(variant.skuId, { product, variant });
      }
    }
    return map;
  }, [products]);

  return (
    <div className="min-h-screen">
      <AdminHeader icon={Package} title={t("adminInventory.title")} />

      <div className="mb-5 inline-flex rounded-xl border border-gray-400 bg-slate-800/80 p-1">
        {(
          [
            { key: "stock", labelKey: "adminInventory.tabStock" },
            { key: "reservations", labelKey: "adminInventory.tabReservations" },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              tab === item.key
                ? "bg-purple-500/40 text-white"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
            }`}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </div>

      {tab === "reservations" ? (
        <AdminReservationsPanel canManage={canManageReservations} />
      ) : (
        <>
          <AdminStats
            stats={[
              {
                label: t("adminInventory.statsTotalSkus"),
                value: stats?.totalSkus ?? "—",
                icon: Package,
                iconClass: "text-purple-300",
              },
              {
                label: t("adminInventory.statsLowStock"),
                value: stats?.lowStockSkus ?? "—",
                icon: AlertTriangle,
                iconClass: "text-amber-300",
              },
              {
                label: t("adminInventory.statsLocked"),
                value: stats?.lockedSkus ?? "—",
                icon: Lock,
                iconClass: "text-rose-300",
              },
              {
                label: t("adminInventory.statsAvailable"),
                value: stats?.availableQty ?? "—",
                icon: CheckCircle2,
                iconClass: "text-emerald-300",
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
                placeholder={t("adminInventory.searchPlaceholder")}
                fullWidth
              />
            </div>
            <FilterDropdown
              label={t("adminOrders.storeFilter")}
              value={merchantId}
              onChange={(value) => {
                setMerchantId(value);
                setPage(0);
              }}
              options={[
                { value: "", label: t("common.all") },
                ...merchants.map((merchant) => ({
                  value: merchant.merchantId,
                  label: merchant.name,
                })),
              ]}
            />
            <FilterDropdown
              label={t("common.status")}
              value={stockStatus}
              onChange={(value) => {
                setStockStatus(value as StockFilter);
                setPage(0);
              }}
              options={[
                { value: "", label: t("adminInventory.filterAll") },
                { value: "low", label: t("adminInventory.lowStock") },
                { value: "locked", label: t("adminInventory.statsLocked") },
              ]}
            />
          </div>

          <InventoryTable
            items={items}
            isLoading={isLoading}
            page={page}
            totalElements={totalElements}
            onPageChange={setPage}
            pageSize={size}
            qc={qc}
            emptyHint={t("adminInventory.emptyDescription")}
            products={productBySku}
            warehouses={warehouseMap}
            merchantNames={merchantNames}
          />
        </>
      )}
    </div>
  );
}

export default function AdminInventoryPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminInventoryInner />
    </AuthGuard>
  );
}
