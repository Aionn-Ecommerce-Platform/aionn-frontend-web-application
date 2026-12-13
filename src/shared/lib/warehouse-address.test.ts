import { describe, expect, it } from "vitest";
import { hasValidPickupAddress } from "./warehouse-address";
import type { Warehouse } from "@/types";

const base: Warehouse = {
  warehouseId: "WH_1",
  merchantId: "M_1",
  address: "39 Nguyen Thi Thap",
  pickupName: "Kho Test",
  pickupPhone: "0901234567",
  provinceCode: "79",
  districtCode: "760",
  wardCode: "26743",
  priorityLevel: 1,
  status: "ACTIVE",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("hasValidPickupAddress", () => {
  it("accepts a warehouse with address, contact and all codes", () => {
    expect(hasValidPickupAddress(base)).toBe(true);
  });

  it("rejects a warehouse without a street address", () => {
    expect(hasValidPickupAddress({ ...base, address: "  " })).toBe(false);
  });

  it("rejects a warehouse without pickup contact details", () => {
    expect(hasValidPickupAddress({ ...base, pickupName: null })).toBe(false);
    expect(hasValidPickupAddress({ ...base, pickupPhone: null })).toBe(false);
  });

  it("rejects a warehouse missing a geography code", () => {
    expect(hasValidPickupAddress({ ...base, wardCode: null })).toBe(false);
  });
});
