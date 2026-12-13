import type { Warehouse } from "@/types";

/**
 * A carrier-ready pickup address needs the street line, a contact and the
 * province/district/ward codes used to resolve GHN's catalogue.
 */
export function hasValidPickupAddress(warehouse: Warehouse) {
  return Boolean(
    warehouse.address?.trim() &&
      warehouse.pickupName?.trim() &&
      warehouse.pickupPhone?.trim() &&
      warehouse.provinceCode &&
      warehouse.districtCode &&
      warehouse.wardCode,
  );
}
