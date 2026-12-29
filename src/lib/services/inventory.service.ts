import api from "@/shared/api";
import type {
  InventoryItem,
  InventoryStats,
  ManualAdjustmentType,
  PageResult,
  Reservation,
  StockTransfer,
  StockTransferStatus,
} from "@/types";

export const inventoryService = {
  get(skuId: string, warehouseId: string) {
    return api.get<InventoryItem>(`/inventory/items/${skuId}/${warehouseId}`);
  },

  listBySku(skuId: string) {
    return api.get<Pick<InventoryItem, "skuId" | "availableQty">[]>(
      "/inventory/items",
      { query: { skuId } },
    );
  },

  adminListBySku(skuId: string) {
    return api.get<InventoryItem[]>("/inventory/items/admin/by-sku", {
      query: { skuId },
    });
  },

  listByWarehouse(
    warehouseId: string,
    params: {
      page?: number;
      size?: number;
      search?: string;
      stockStatus?: "low" | "locked";
    } = {},
  ) {
    return api.page<InventoryItem>(
      `/inventory/items/by-warehouse/${warehouseId}`,
      {
        query: {
          page: params.page ?? 0,
          size: params.size ?? 50,
          search: params.search,
          stockStatus: params.stockStatus,
        },
      },
    );
  },

  statsByWarehouse(warehouseId: string) {
    return api.get<InventoryStats>(
      `/inventory/items/by-warehouse/${warehouseId}/stats`,
    );
  },

  adminStats() {
    return api.get<InventoryStats>("/inventory/items/admin/stats");
  },

  adminList(
    params: {
      merchantId?: string;
      search?: string;
      stockStatus?: "low" | "locked";
      page?: number;
      size?: number;
    } = {},
  ) {
    return api.page<InventoryItem>("/inventory/items/admin", {
      query: {
        merchantId: params.merchantId || undefined,
        search: params.search,
        stockStatus: params.stockStatus,
        page: params.page ?? 0,
        size: params.size ?? 30,
      },
    });
  },

  listLowStock(page = 0, size = 50): Promise<PageResult<InventoryItem>> {
    return api.page<InventoryItem>("/inventory/items/admin/low-stock", {
      query: { page, size },
    });
  },

  initialize(body: { skuId: string; warehouseId: string; initialQty: number }) {
    return api.post<InventoryItem>("/inventory/items", body);
  },

  configureSafetyStock(
    skuId: string,
    warehouseId: string,
    body: { safetyStockQty: number },
  ) {
    return api.put<InventoryItem>(
      `/inventory/items/${skuId}/${warehouseId}/safety-stock`,
      body,
    );
  },

  trackBatchAndExpiry(
    skuId: string,
    warehouseId: string,
    body: { batchNo: string; expiryDate: string },
  ) {
    return api.put<InventoryItem>(
      `/inventory/items/${skuId}/${warehouseId}/batch-expiry`,
      body,
    );
  },

  manualAdjustment(
    skuId: string,
    warehouseId: string,
    body: { qty: number; type: ManualAdjustmentType; reason?: string },
  ) {
    return api.post<InventoryItem>(
      `/inventory/items/${skuId}/${warehouseId}/manual-adjustment`,
      body,
    );
  },

  emergencyLock(skuId: string, warehouseId: string, body: { reason: string }) {
    return api.post<InventoryItem>(
      `/inventory/items/${skuId}/${warehouseId}/lock`,
      body,
    );
  },

  emergencyUnlock(skuId: string, warehouseId: string) {
    return api.post<InventoryItem>(
      `/inventory/items/${skuId}/${warehouseId}/unlock`,
    );
  },

  auditInventory(
    skuId: string,
    warehouseId: string,
    body: { actualQty: number },
  ) {
    return api.post<InventoryItem>(
      `/inventory/items/${skuId}/${warehouseId}/audit`,
      body,
    );
  },
};

export const stockTransferService = {
  initiate(body: {
    fromWarehouseId: string;
    toWarehouseId: string;
    skuId: string;
    qty: number;
  }) {
    return api.post<StockTransfer>("/inventory/transfers", body);
  },

  complete(transferId: string, body: { receivedQty: number }) {
    return api.post<StockTransfer>(
      `/inventory/transfers/${transferId}/complete`,
      body,
    );
  },

  cancel(transferId: string, body: { reason: string }) {
    return api.post<StockTransfer>(
      `/inventory/transfers/${transferId}/cancel`,
      body,
    );
  },

  get(transferId: string) {
    return api.get<StockTransfer>(`/inventory/transfers/${transferId}`);
  },

  list(
    params: {
      page?: number;
      size?: number;
      status?: StockTransferStatus;
    } = {},
  ) {
    return api.page<StockTransfer>("/inventory/transfers", {
      query: {
        page: params.page ?? 0,
        size: params.size ?? 20,
        status: params.status,
      },
    });
  },
};

export const stockReservationService = {
  list(
    params: {
      status?: string;
      search?: string;
      page?: number;
      size?: number;
    } = {},
  ) {
    return api.page<Reservation>("/inventory/reservations", {
      query: {
        status: params.status || undefined,
        search: params.search || undefined,
        page: params.page ?? 0,
        size: params.size ?? 20,
      },
    });
  },

  reserve(body: {
    skuId: string;
    warehouseId: string;
    orderId: string;
    qty: number;
    ttlSeconds: number;
  }) {
    return api.post<Reservation>("/inventory/reservations", body);
  },

  commit(reservationId: string) {
    return api.post<Reservation>(
      `/inventory/reservations/${reservationId}/commit`,
    );
  },

  release(reservationId: string, body: { reason: string }) {
    return api.post<Reservation>(
      `/inventory/reservations/${reservationId}/release`,
      body,
    );
  },

  get(reservationId: string) {
    return api.get<Reservation>(`/inventory/reservations/${reservationId}`);
  },
};
