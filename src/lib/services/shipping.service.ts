import api from "@/shared/api";
import type {
  Shipment,
  ShipmentAddress,
  ShipmentEvent,
  ShippingQuote,
} from "@/types";

interface ShippingQuoteItem {
  skuId: string;
  qty: number;
}

interface CreateShipmentInput {
  orderId: string;
  userId: string;
  address: ShipmentAddress;
  items: ShippingQuoteItem[];
  codAmount: number;
  shippingFee: number;
  currency: string;
}

interface CarrierWebhookInput {
  trackingCode: string;
  type: string;
  currentLocation?: string | null;
  statusDesc?: string | null;
  shipperName?: string | null;
  shipperPhone?: string | null;
  signatureUrl?: string | null;
  reason?: string | null;
  warehouseId?: string | null;
}

export const shippingService = {
  validateAddress(body: {
    provinceCode: string;
    districtCode: string;
    wardCode: string;
  }) {
    return api.post<{
      provinceName: string;
      districtName: string;
      wardName: string;
    }>("/shipping/address/validate", body);
  },

  /** Parcel dimensions are resolved server-side; the client sends only skuId+qty. */
  quote(
    address: ShipmentAddress,
    items: ShippingQuoteItem[],
    currency?: string,
    goodsSubtotal?: number,
  ) {
    return api.post<ShippingQuote>("/shipping/shipments/quote", {
      address,
      items,
      currency,
      goodsSubtotal,
    });
  },

  create(body: CreateShipmentInput) {
    return api.post<Shipment>("/shipping/shipments", body);
  },

  register(shipmentId: string) {
    return api.post<Shipment>(`/shipping/shipments/${shipmentId}/register`);
  },

  fetchLabel(shipmentId: string) {
    return api.post<Shipment>(`/shipping/shipments/${shipmentId}/label`);
  },

  cancel(shipmentId: string, reason: string) {
    return api.post<Shipment>(`/shipping/shipments/${shipmentId}/cancel`, {
      reason,
    });
  },

  listByOrder(orderId: string) {
    return api.get<Shipment[]>(`/shipping/shipments/by-order/${orderId}`);
  },

  createReturnPickup(returnId: string) {
    return api.post<Shipment>(`/shipping/shipments/returns/${returnId}`);
  },

  listByReturn(returnId: string) {
    return api.get<Shipment[]>(`/shipping/shipments/by-return/${returnId}`);
  },

  listEvents(shipmentId: string) {
    return api.get<ShipmentEvent[]>(`/shipping/shipments/${shipmentId}/events`);
  },

  applyCarrierWebhook(payload: CarrierWebhookInput) {
    return api.post<Shipment>("/shipping/webhooks/carrier", payload);
  },

  resolveIssue(
    shipmentId: string,
    body: { issueType: string; resolution: string },
  ) {
    return api.post<Shipment>(`/shipping/shipments/${shipmentId}/issue`, body);
  },

  get(shipmentId: string) {
    return api.get<Shipment>(`/shipping/shipments/${shipmentId}`);
  },
};
