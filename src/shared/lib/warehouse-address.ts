import type { Warehouse } from "@/types";

const LOCALITY_PREFIXES = [
  "phường",
  "xã",
  "thị trấn",
  "quận",
  "huyện",
  "thị xã",
  "thành phố",
  "tp.",
  "tp",
  "tỉnh",
  "p.",
  "q.",
  "tx.",
  "ward",
  "district",
  "dist.",
  "dist",
  "province",
  "city",
  "hcmc",
  "ho chi minh",
  "vietnam",
  "vn",
];

function isLocalitySegment(segment: string) {
  const normalized = segment.trim().toLowerCase();
  return LOCALITY_PREFIXES.some(
    (prefix) =>
      normalized === prefix ||
      normalized.startsWith(`${prefix} `) ||
      normalized.startsWith(`${prefix}.`),
  );
}

/**
 * Stored pickup addresses ship with a locality suffix that the carrier codes
 * already describe. Strip that suffix before composing the address from the
 * current selectors, otherwise editing only the locality duplicates the names.
 */
export function stripLocalitySuffix(address: string) {
  const segments = address.split(",");
  while (segments.length > 1) {
    const last = segments[segments.length - 1] ?? "";
    if (!isLocalitySegment(last)) break;
    segments.pop();
  }
  return segments.join(",").trim();
}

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
