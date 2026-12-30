import { describe, expect, it } from "vitest";
import {
  MANUAL_ADJUSTMENT_LABEL_KEYS,
  MANUAL_ADJUSTMENT_TYPES,
  manualAdjustmentLabelKey,
} from "./stock-adjustment";

describe("manual stock adjustment types", () => {
  it("offers exactly the three adjustment types accepted by inventory-service", () => {
    expect([...MANUAL_ADJUSTMENT_TYPES]).toEqual([
      "MANUAL_INCREASE",
      "MANUAL_DECREASE",
      "DAMAGED",
    ]);
  });

  it("maps each type to its display label key", () => {
    expect(MANUAL_ADJUSTMENT_LABEL_KEYS).toEqual({
      MANUAL_INCREASE: "merchant.inventory.adjustIncrease",
      MANUAL_DECREASE: "merchant.inventory.adjustDecrease",
      DAMAGED: "merchant.inventory.adjustDamaged",
    });
    expect(manualAdjustmentLabelKey("MANUAL_INCREASE")).toBe(
      "merchant.inventory.adjustIncrease",
    );
    expect(manualAdjustmentLabelKey("MANUAL_DECREASE")).toBe(
      "merchant.inventory.adjustDecrease",
    );
    expect(manualAdjustmentLabelKey("DAMAGED")).toBe(
      "merchant.inventory.adjustDamaged",
    );
  });
});
