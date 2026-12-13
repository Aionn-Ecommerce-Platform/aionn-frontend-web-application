"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Button, Modal } from "@/shared/ui";
import {
  geographyService,
  merchantService,
  shippingService,
  warehouseService,
} from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import { useTranslation } from "@/hooks";
import { stripLocalitySuffix } from "@/shared/lib/warehouse-address";
import type { Warehouse } from "@/types";
import { WarehouseLocationPicker } from "./WarehouseLocationPicker";

type Mode = "create" | "edit";

type Props = {
  mode: Mode;
  warehouse?: Warehouse | null;
  onClose: () => void;
  onSuccess: (warehouse: Warehouse) => void;
};

type FieldErrors = Partial<
  Record<
    | "pickupName"
    | "pickupPhone"
    | "provinceCode"
    | "districtCode"
    | "wardCode"
    | "address"
    | "priority",
    string
  >
>;

const VALIDATION_ERROR = "warehouse-address-validation";

export function WarehouseAddressModal({
  mode,
  warehouse,
  onClose,
  onSuccess,
}: Props) {
  const { t } = useTranslation();
  const [pickupName, setPickupName] = useState(warehouse?.pickupName ?? "");
  const [pickupPhone, setPickupPhone] = useState(warehouse?.pickupPhone ?? "");
  const [provinceCode, setProvinceCode] = useState(
    warehouse?.provinceCode ?? "",
  );
  const [districtCode, setDistrictCode] = useState(
    warehouse?.districtCode ?? "",
  );
  const [wardCode, setWardCode] = useState(warehouse?.wardCode ?? "");
  const [address, setAddress] = useState(() =>
    stripLocalitySuffix(warehouse?.address ?? ""),
  );
  const [priority, setPriority] = useState(
    String(warehouse?.priorityLevel ?? 1),
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const { data: merchant } = useQuery({
    queryKey: ["merchant", "me"],
    queryFn: () => merchantService.getMine(),
    enabled: mode === "create",
  });

  const { data: provinces } = useQuery({
    queryKey: ["geography", "provinces", "VN"],
    queryFn: () => geographyService.listProvinces("VN"),
  });
  const { data: districts } = useQuery({
    queryKey: ["geography", "districts", provinceCode],
    queryFn: () => geographyService.listDistricts(provinceCode),
    enabled: Boolean(provinceCode),
  });
  const { data: wards } = useQuery({
    queryKey: ["geography", "wards", districtCode],
    queryFn: () => geographyService.listWards(districtCode),
    enabled: Boolean(districtCode),
  });

  const provinceName = provinces?.find(
    (item) => item.code === provinceCode,
  )?.name;
  const districtName = districts?.find(
    (item) => item.code === districtCode,
  )?.name;
  const wardName = wards?.find((item) => item.code === wardCode)?.name;
  const fullAddress = useMemo(
    () =>
      [address.trim(), wardName, districtName, provinceName]
        .filter(Boolean)
        .join(", "),
    [address, wardName, districtName, provinceName],
  );

  const mutation = useMutation({
    mutationFn: async () => {
      const errors = validate();
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        throw new Error(VALIDATION_ERROR);
      }
      setFieldErrors({});

      // Resolve against the carrier catalogue before persisting. Booking the
      // shipment resolves the same codes again, but failing here keeps a typo
      // out of the database.
      await shippingService.validateAddress({
        provinceCode,
        districtCode,
        wardCode,
      });

      const body = {
        // Compose from the current selectors so changing the locality replaces
        // the old suffix instead of keeping stale ward/district/province names.
        address: fullAddress,
        pickupName: pickupName.trim(),
        pickupPhone: pickupPhone.trim(),
        provinceCode,
        districtCode,
        wardCode,
      };

      if (mode === "edit" && warehouse) {
        return warehouseService.updateAddress(warehouse.warehouseId, body);
      }
      if (!merchant) {
        throw new Error(t("merchant.warehouses.merchantNotReady"));
      }
      return warehouseService.create({
        ...body,
        merchantId: merchant.merchantId,
        priorityLevel: Number(priority) || 1,
      });
    },
    onSuccess: (saved) => {
      toast.success(
        t(
          mode === "edit"
            ? "merchant.warehouses.toastAddressUpdated"
            : "merchant.warehouses.toastCreated",
        ),
      );
      onSuccess(saved);
    },
    onError: (err) => {
      if (err instanceof Error && err.message === VALIDATION_ERROR) {
        return;
      }
      toast.error(getErrorMessage(err));
    },
  });

  function validate(): FieldErrors {
    const errors: FieldErrors = {};
    if (!pickupName.trim()) {
      errors.pickupName = t("merchant.warehouses.pickupNameRequired");
    }
    if (!pickupPhone.trim()) {
      errors.pickupPhone = t("merchant.warehouses.pickupPhoneRequired");
    }
    if (!provinceCode) {
      errors.provinceCode = t("merchant.warehouses.provinceRequired");
    }
    if (!districtCode) {
      errors.districtCode = t("merchant.warehouses.districtRequired");
    }
    if (!wardCode) {
      errors.wardCode = t("merchant.warehouses.wardRequired");
    }
    if (!address.trim()) {
      errors.address = t("merchant.warehouses.addressRequired");
    }
    if (mode === "create" && (!priority || Number(priority) < 1)) {
      errors.priority = t("merchant.warehouses.priorityRequired");
    }
    return errors;
  }

  const fieldClass =
    "w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand/20";
  const errorClass = "border-rose-400 focus:border-rose-500";
  const normalClass = "border-gray-400 focus:border-brand";

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t(
        mode === "edit"
          ? "merchant.warehouses.editAddressTitle"
          : "merchant.warehouses.createTitle",
      )}
      size="xl"
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-sky-800">
          {t("merchant.warehouses.addressHelp")}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            label={t("merchant.warehouses.pickupNameLabel")}
            error={fieldErrors.pickupName}
          >
            <input
              value={pickupName}
              onChange={(event) => setPickupName(event.target.value)}
              placeholder={t("merchant.warehouses.pickupNamePlaceholder")}
              className={`${fieldClass} ${
                fieldErrors.pickupName ? errorClass : normalClass
              }`}
            />
          </Field>
          <Field
            label={t("merchant.warehouses.pickupPhoneLabel")}
            error={fieldErrors.pickupPhone}
          >
            <input
              value={pickupPhone}
              onChange={(event) => setPickupPhone(event.target.value)}
              placeholder={t("merchant.warehouses.pickupPhonePlaceholder")}
              className={`${fieldClass} ${
                fieldErrors.pickupPhone ? errorClass : normalClass
              }`}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field
            label={t("merchant.warehouses.provinceLabel")}
            error={fieldErrors.provinceCode}
          >
            <select
              value={provinceCode}
              onChange={(event) => {
                setProvinceCode(event.target.value);
                setDistrictCode("");
                setWardCode("");
              }}
              className={`${fieldClass} ${
                fieldErrors.provinceCode ? errorClass : normalClass
              }`}
            >
              <option value="">
                {t("merchant.warehouses.geographyPlaceholder")}
              </option>
              {provinces?.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={t("merchant.warehouses.districtLabel")}
            error={fieldErrors.districtCode}
          >
            <select
              value={districtCode}
              onChange={(event) => {
                setDistrictCode(event.target.value);
                setWardCode("");
              }}
              disabled={!provinceCode}
              className={`${fieldClass} disabled:bg-gray-50 ${
                fieldErrors.districtCode ? errorClass : normalClass
              }`}
            >
              <option value="">
                {t("merchant.warehouses.geographyPlaceholder")}
              </option>
              {districts?.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={t("merchant.warehouses.wardLabel")}
            error={fieldErrors.wardCode}
          >
            <select
              value={wardCode}
              onChange={(event) => setWardCode(event.target.value)}
              disabled={!districtCode}
              className={`${fieldClass} disabled:bg-gray-50 ${
                fieldErrors.wardCode ? errorClass : normalClass
              }`}
            >
              <option value="">
                {t("merchant.warehouses.geographyPlaceholder")}
              </option>
              {wards?.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field
          label={t("merchant.warehouses.addressLabel")}
          error={fieldErrors.address}
        >
          <textarea
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            rows={3}
            placeholder={t("merchant.warehouses.addressPlaceholder")}
            className={`${fieldClass} ${
              fieldErrors.address ? errorClass : normalClass
            }`}
          />
          <div className="mt-3">
            <WarehouseLocationPicker
              address={fullAddress || address}
              onAddressChange={setAddress}
            />
          </div>
        </Field>

        {mode === "create" && (
          <Field
            label={t("merchant.warehouses.priorityRangeLabel")}
            error={fieldErrors.priority}
          >
            <input
              type="number"
              min="1"
              max="100"
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              className={`${fieldClass} ${
                fieldErrors.priority ? errorClass : normalClass
              }`}
            />
          </Field>
        )}

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {t("merchant.warehouses.cancelBtn")}
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={mode === "create" && !merchant}
          >
            {t(
              mode === "edit"
                ? "merchant.warehouses.saveAddressBtn"
                : "merchant.warehouses.createBtn",
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-gray-700">
        {label}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
