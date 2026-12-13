"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Button, Input, Modal, Select } from "@/shared/ui";
import { useTranslation } from "@/hooks";
import { qk } from "@/lib/query-keys";
import { addressService, geographyService } from "@/lib/services";
import type { AddressInput } from "@/lib/services";
import type { AddressType } from "@/types";
import { getErrorMessage, getFieldErrors } from "@/shared/lib/errors";
import { cleanProvinceName } from "@/shared/lib/address-utils";

interface FormState {
  contactName: string;
  phone: string;
  provinceCode: string;
  districtCode: string;
  wardCode: string;
  detailAddress: string;
  type: AddressType;
  isDefault: boolean;
}

const emptyForm: FormState = {
  contactName: "",
  phone: "",
  provinceCode: "",
  districtCode: "",
  wardCode: "",
  detailAddress: "",
  type: "HOME",
  isDefault: false,
};

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (addressId: string) => void;
}

export default function CheckoutAddressFormModal({
  isOpen,
  onClose,
  onCreated,
}: Props) {
  const { t, locale } = useTranslation();
  const qc = useQueryClient();

  const [form, setForm] = useState<FormState>(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const { data: provinces = [] } = useQuery({
    queryKey: qk.provinces(),
    queryFn: () => geographyService.listProvinces(),
    enabled: isOpen,
  });

  const { data: districts = [] } = useQuery({
    queryKey: qk.districts(form.provinceCode),
    queryFn: () => geographyService.listDistricts(form.provinceCode),
    enabled: isOpen && Boolean(form.provinceCode),
  });

  const { data: wards = [] } = useQuery({
    queryKey: qk.wards(form.districtCode),
    queryFn: () => geographyService.listWards(form.districtCode),
    enabled: isOpen && Boolean(form.districtCode),
  });

  async function handleSubmit() {
    setSubmitting(true);
    setFieldErrors({});
    try {
      const body: AddressInput = {
        contactName: form.contactName.trim(),
        phone: form.phone.trim(),
        provinceCode: form.provinceCode,
        districtCode: form.districtCode,
        wardCode: form.wardCode,
        detailAddress: form.detailAddress.trim(),
        type: form.type,
        isDefault: form.isDefault,
      };
      const created = await addressService.create(body);
      if (form.isDefault && !created?.isDefault && created?.addressId) {
        try {
          await addressService.setDefault(created.addressId);
        } catch (setDefaultError) {
          toast.error(getErrorMessage(setDefaultError));
        }
      }
      toast.success(t("addresses.addSuccess"));
      await qc.invalidateQueries({ queryKey: qk.addresses });
      if (created?.addressId) onCreated?.(created.addressId);
      onClose();
    } catch (err) {
      setFieldErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const addressTypes: { value: AddressType; label: string }[] = [
    { value: "HOME", label: t("addresses.home") },
    { value: "OFFICE", label: t("addresses.office") },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("addresses.addNewAddress")}
      size="lg"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={t("addresses.receiverName")}
            value={form.contactName}
            onChange={(e) =>
              setForm({ ...form, contactName: e.target.value })
            }
            error={fieldErrors.contactName}
            required
          />
          <Input
            label={t("addresses.phone")}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            error={fieldErrors.phone}
            required
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select
            label={t("addresses.province")}
            value={form.provinceCode}
            onChange={(val) =>
              setForm({
                ...form,
                provinceCode: val,
                districtCode: "",
                wardCode: "",
              })
            }
            placeholder={t("addresses.selectProvince")}
            options={provinces.map((p) => {
              const rawName = locale === "en" && p.nameEn ? p.nameEn : p.name;
              return {
                value: p.code,
                label: cleanProvinceName(rawName),
              };
            })}
            required
          />
          <Select
            label={t("addresses.district")}
            value={form.districtCode}
            onChange={(val) =>
              setForm({ ...form, districtCode: val, wardCode: "" })
            }
            disabled={!form.provinceCode}
            placeholder={t("addresses.selectDistrict")}
            options={districts.map((d) => {
              const rawName = locale === "en" && d.nameEn ? d.nameEn : d.name;
              const capitalized = rawName
                .trim()
                .split(/\s+/)
                .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                .join(" ");
              return { value: d.code, label: capitalized };
            })}
            required
          />
          <Select
            label={t("addresses.ward")}
            value={form.wardCode}
            onChange={(val) => setForm({ ...form, wardCode: val })}
            disabled={!form.districtCode}
            placeholder={t("addresses.selectWard")}
            options={wards.map((w) => {
              const rawName = locale === "en" && w.nameEn ? w.nameEn : w.name;
              const capitalized = rawName
                .trim()
                .split(/\s+/)
                .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                .join(" ");
              return { value: w.code, label: capitalized };
            })}
            required
          />
        </div>
        <Input
          label={t("addresses.detailAddress")}
          value={form.detailAddress}
          onChange={(e) => setForm({ ...form, detailAddress: e.target.value })}
          placeholder={t("addresses.detailPlaceholder")}
          error={fieldErrors.detailAddress}
          required
        />
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            {t("addresses.addressType")}
          </label>
          <div className="flex gap-2">
            {addressTypes.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setForm({ ...form, type: option.value })}
                className={`rounded-lg border px-4 py-2 text-sm transition-all ${
                  form.type === option.value
                    ? "border-brand bg-brand/5 font-bold text-brand-strong"
                    : "border-gray-400 text-gray-700 hover:border-gray-400"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) =>
                setForm({ ...form, isDefault: e.target.checked })
              }
              className="rounded border-gray-400 text-brand focus:ring-brand/30"
            />
            <span>{t("addresses.setDefault")}</span>
          </label>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            {t("common.cancel")}
          </Button>
          <Button onClick={handleSubmit} loading={submitting}>
            {t("common.add")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
