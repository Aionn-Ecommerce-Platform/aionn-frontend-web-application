import api from "@/shared/api";

interface MerchantBalance {
  merchantId: string;
  currency: string;
  pending: number;
  available: number;
  updatedAt: string;
}

export type PayoutStatus =
  | "PENDING"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export interface MerchantPayout {
  payoutId: string;
  merchantId: string;
  amount: number;
  currency: string;
  status: PayoutStatus;
  bankName: string | null;
  bankAccountNo: string | null;
  bankAccountName: string | null;
  externalRef: string | null;
  note: string | null;
  requestedAt: string;
  completedAt: string | null;
  failedAt: string | null;
  failureReason: string | null;
}

interface RequestPayoutInput {
  amount: number;
  currency?: string;
  bankName: string;
  bankAccountNo: string;
  bankAccountName: string;
  note?: string;
}

export const merchantPayoutService = {
  getBalance(currency = "VND") {
    return api.get<MerchantBalance>("/payments/merchant/balance", {
      query: { currency },
    });
  },
  listMine(limit = 50) {
    return api.get<MerchantPayout[]>("/payments/merchant/payouts", {
      query: { limit },
    });
  },
  request(body: RequestPayoutInput) {
    return api.post<MerchantPayout>("/payments/merchant/payouts", body);
  },
  cancel(payoutId: string) {
    return api.post<MerchantPayout>(
      `/payments/merchant/payouts/${payoutId}/cancel`,
    );
  },
};

export const adminPayoutService = {
  list(status?: PayoutStatus, page = 0, size = 20, search = "") {
    return api.page<MerchantPayout>("/admin/payouts", {
      query: {
        status: status || undefined,
        search: search.trim() || undefined,
        page,
        size,
      },
    });
  },
  stats() {
    return api.get<{
      total: number;
      pending: number;
      processing: number;
      completed: number;
      failed: number;
    }>("/admin/payouts/stats");
  },
  complete(payoutId: string, externalRef: string) {
    return api.post<MerchantPayout>(`/admin/payouts/${payoutId}/complete`, {
      externalRef,
    });
  },
  fail(payoutId: string, reason: string) {
    return api.post<MerchantPayout>(`/admin/payouts/${payoutId}/fail`, {
      reason,
    });
  },
};

export type CodReconciliationStatus = "PENDING" | "REMITTED" | "MISMATCH";

export interface CodReconciliation {
  codId: string;
  orderId: string;
  shipmentId: string | null;
  merchantId: string;
  trackingCode: string | null;
  expectedAmount: number;
  collectedAmount: number | null;
  carrierFee: number | null;
  netAmount: number | null;
  currency: string;
  status: CodReconciliationStatus;
  remittanceRef: string | null;
  note: string | null;
  remittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const adminCodReconciliationService = {
  list(status?: CodReconciliationStatus, page = 0, size = 20, search = "") {
    return api.page<CodReconciliation>("/payments/admin/cod-reconciliations", {
      query: {
        status: status || undefined,
        search: search.trim() || undefined,
        page,
        size,
      },
    });
  },
  stats() {
    return api.get<{
      total: number;
      pending: number;
      remitted: number;
      mismatch: number;
    }>("/payments/admin/cod-reconciliations/stats");
  },
  reconcile(
    codId: string,
    body: {
      collectedAmount: number;
      carrierFee?: number;
      remittanceRef?: string;
      note?: string;
    },
  ) {
    return api.post<CodReconciliation>(
      `/payments/admin/cod-reconciliations/${codId}/reconcile`,
      body,
    );
  },
};

export const stripeConnectService = {
  getOnboardingLink() {
    return api.post<{ url: string }>(
      "/payments/stripe-connect/onboarding-link",
    );
  },
};
