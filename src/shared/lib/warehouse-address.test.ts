import { describe, expect, it } from "vitest";
import {
  hasValidPickupAddress,
  stripLocalitySuffix,
} from "./warehouse-address";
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

describe("stripLocalitySuffix", () => {
  it("keeps a street line that has no locality suffix", () => {
    expect(stripLocalitySuffix("39 Nguyen Thi Thap")).toBe(
      "39 Nguyen Thi Thap",
    );
  });

  it("removes Vietnamese ward, district and province segments", () => {
    expect(
      stripLocalitySuffix(
        "39 Nguyen Thi Thap, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh",
      ),
    ).toBe("39 Nguyen Thi Thap");
  });

  it("removes legacy seed suffixes that do not match the current codes", () => {
    expect(
      stripLocalitySuffix(
        "116 Nguyễn Văn Linh, Quận 7, TP. Hồ Chí Minh",
      ),
    ).toBe("116 Nguyễn Văn Linh");
    expect(
      stripLocalitySuffix("100 Le Loi Street, Dist 1, HCMC, VN"),
    ).toBe("100 Le Loi Street");
  });

  it("does not reduce an address to an empty street line", () => {
    expect(stripLocalitySuffix("Quận 7")).toBe("Quận 7");
  });
});
