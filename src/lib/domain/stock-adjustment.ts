import type { ManualAdjustmentType } from "@/types";

export const MANUAL_ADJUSTMENT_TYPES: readonly ManualAdjustmentType[] = [
  "MANUAL_INCREASE",
  "MANUAL_DECREASE",
  "DAMAGED",
] as const;

export const MANUAL_ADJUSTMENT_LABEL_KEYS: Record<
  ManualAdjustmentType,
  string
> = {
  MANUAL_INCREASE: "merchant.inventory.adjustIncrease",
  MANUAL_DECREASE: "merchant.inventory.adjustDecrease",
  DAMAGED: "merchant.inventory.adjustDamaged",
};

export function manualAdjustmentLabelKey(type: ManualAdjustmentType) {
  return MANUAL_ADJUSTMENT_LABEL_KEYS[type];
}
