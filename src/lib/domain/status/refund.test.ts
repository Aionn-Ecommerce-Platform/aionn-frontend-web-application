import { describe, expect, it } from "vitest";
import { getRefundState } from "./refund";
import type { Order, Payment } from "@/types";

const order = (status: Order["status"]) => ({ status }) as Order;

const payment = (
  status: Payment["status"],
  amount: number,
  refundedAmount: number,
  gateway = "VNPAY",
) => ({ status, amount, refundedAmount, gateway }) as Payment;

describe("getRefundState", () => {
  it("returns none without a payment", () => {
    expect(getRefundState(order("CANCELLED"), null)).toEqual({ kind: "none" });
  });

  it("reports a pending refund for a paid cancelled order", () => {
    expect(
      getRefundState(
        order("CANCELLED"),
        payment("PAID", 25661000, 0),
      ),
    ).toEqual({ kind: "pending", amount: 25661000 });
  });

  it("does not report a refund for a paid, non-cancelled order", () => {
    expect(
      getRefundState(order("COMPLETED"), payment("PAID", 100, 0)),
    ).toEqual({ kind: "none" });
  });

  it("does not report a refund for a cancelled COD order", () => {
    expect(
      getRefundState(
        order("CANCELLED"),
        payment("PAID", 100, 0, "COD"),
      ),
    ).toEqual({ kind: "none" });
  });

  it("reports a fully refunded payment", () => {
    expect(
      getRefundState(order("CANCELLED"), payment("REFUNDED", 100, 100)),
    ).toEqual({ kind: "refunded", amount: 100 });
  });

  it("treats a fully refunded amount as refunded", () => {
    expect(
      getRefundState(order("CANCELLED"), payment("PAID", 100, 100)),
    ).toEqual({ kind: "refunded", amount: 100 });
  });

  it("reports a partial refund", () => {
    expect(
      getRefundState(order("CANCELLED"), payment("PAID", 100, 40)),
    ).toEqual({ kind: "partial", refunded: 40, remaining: 60 });
  });
});
