"use client";

import { Input, Select } from "@/shared/ui";
import { cleanProvinceName } from "@/shared/lib/address-utils";

interface AddressFormValues {
  contactName: string;
  phone: string;
  provinceCode: string;
  districtCode: string;
  wardCode: string;
  detailAddress: string;
}

interface GeoOption {
  code: string;
  name: string;
  nameEn?: string | null;
}

interface AddressFormFieldsProps {
  form: AddressFormValues;
  onChange: (patch: Partial<AddressFormValues>) => void;
  errors?: Record<string, string>;
  provinces: GeoOption[];
  districts: GeoOption[];
  wards: GeoOption[];
  locale: string;
  t: (key: string) => string;
}

function capitalizeWords(value: string) {
  return value
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function geoLabel(option: GeoOption, locale: string) {
  return locale === "en" && option.nameEn ? option.nameEn : option.name;
}

export function AddressFormFields({
  form,
  onChange,
  errors,
  provinces,
  districts,
  wards,
  locale,
  t,
}: AddressFormFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label={t("addresses.receiverName")}
          value={form.contactName}
          onChange={(e) => onChange({ contactName: e.target.value })}
          error={errors?.contactName}
          required
        />
        <Input
          label={t("addresses.phone")}
          value={form.phone}
          onChange={(e) => onChange({ phone: e.target.value })}
          error={errors?.phone}
          required
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Select
          label={t("addresses.province")}
          value={form.provinceCode}
          onChange={(value) =>
            onChange({ provinceCode: value, districtCode: "", wardCode: "" })
          }
          placeholder={t("addresses.selectProvince")}
          options={provinces.map((province) => ({
            value: province.code,
            label: cleanProvinceName(geoLabel(province, locale)),
          }))}
          required
        />
        <Select
          label={t("addresses.district")}
          value={form.districtCode}
          onChange={(value) =>
            onChange({ districtCode: value, wardCode: "" })
          }
          disabled={!form.provinceCode}
          placeholder={t("addresses.selectDistrict")}
          options={districts.map((district) => ({
            value: district.code,
            label: capitalizeWords(geoLabel(district, locale)),
          }))}
          required
        />
        <Select
          label={t("addresses.ward")}
          value={form.wardCode}
          onChange={(value) => onChange({ wardCode: value })}
          disabled={!form.districtCode}
          placeholder={t("addresses.selectWard")}
          options={wards.map((ward) => ({
            value: ward.code,
            label: capitalizeWords(geoLabel(ward, locale)),
          }))}
          required
        />
      </div>
      <Input
        label={t("addresses.detailAddress")}
        value={form.detailAddress}
        onChange={(e) => onChange({ detailAddress: e.target.value })}
        placeholder={t("addresses.detailPlaceholder")}
        error={errors?.detailAddress}
        required
      />
    </>
  );
}
