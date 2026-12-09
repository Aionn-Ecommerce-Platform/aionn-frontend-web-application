import type { Order, Payment } from "@/types";

export type RefundState =
  | { kind: "none" }
  | { kind: "pending"; amount: number }
  | { kind: "partial"; refunded: number; remaining: number }
  | { kind: "refunded"; amount: number };

type OrderLike = Pick<Order, "status">;
type PaymentLike =
  | Pick<Payment, "status" | "amount" | "refundedAmount" | "gateway">
  | null
  | undefined;

/**
 * Derives the refund situation for an order.
 *
 * A cancelled order can still hold a PAID payment when the gateway refund
 * failed or is still being processed, so `order.status` alone is not enough to
 * decide whether money is still owed to the buyer.
 */
export function getRefundState(
  order: OrderLike | null | undefined,
  payment: PaymentLike,
): RefundState {
  if (!order || !payment) return { kind: "none" };

  const amount = payment.amount ?? 0;
  const refunded = payment.refundedAmount ?? 0;
  if (amount <= 0) return { kind: "none" };

  if (payment.status === "REFUNDED" || refunded >= amount) {
    return { kind: "refunded", amount: refunded > 0 ? refunded : amount };
  }
  if (refunded > 0) {
    return { kind: "partial", refunded, remaining: amount - refunded };
  }

  const cancelled =
    order.status === "CANCELLED" || order.status === "REJECTED";
  // COD money is collected on delivery, so a cancelled COD order never has
  // online money waiting to be returned.
  if (cancelled && payment.status === "PAID" && payment.gateway !== "COD") {
    return { kind: "pending", amount };
  }
  return { kind: "none" };
}
