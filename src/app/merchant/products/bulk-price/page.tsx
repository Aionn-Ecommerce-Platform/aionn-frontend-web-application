"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, TrendingUp } from "lucide-react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Button, Modal, Select } from "@/shared/ui";
import AuthGuard from "@/components/auth/AuthGuard";
import { useTranslation } from "@/hooks";
import { merchantService, productService } from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatCurrency } from "@/shared/lib/utils";
import type { ProductVariant } from "@/types";

const CHANGE_TYPES = [
  {
    key: "SET",
    labelKey: "merchant.bulkPrice.typeSetLabel",
    hintKey: "merchant.bulkPrice.typeSetHint",
  },
  {
    key: "INCREASE_AMOUNT",
    labelKey: "merchant.bulkPrice.typeIncAmountLabel",
    hintKey: "merchant.bulkPrice.typeIncAmountHint",
  },
  {
    key: "DECREASE_AMOUNT",
    labelKey: "merchant.bulkPrice.typeDecAmountLabel",
    hintKey: "merchant.bulkPrice.typeDecAmountHint",
  },
  {
    key: "INCREASE_PERCENT",
    labelKey: "merchant.bulkPrice.typeIncPercentLabel",
    hintKey: "merchant.bulkPrice.typeIncPercentHint",
  },
  {
    key: "DECREASE_PERCENT",
    labelKey: "merchant.bulkPrice.typeDecPercentLabel",
    hintKey: "merchant.bulkPrice.typeDecPercentHint",
  },
] as const;

function MerchantBulkPriceInner() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [selectedProductId, setSelectedProductId] = useState("");
  const [selectedSkuIds, setSelectedSkuIds] = useState<string[]>([]);
  const [changeType, setChangeType] =
    useState<(typeof CHANGE_TYPES)[number]["key"]>("SET");
  const [value, setValue] = useState("");
  const [currency, setCurrency] = useState("VND");
  const [confirming, setConfirming] = useState(false);

  const { data: merchant } = useQuery({
    queryKey: ["merchant", "me"],
    queryFn: () => merchantService.getMine(),
    staleTime: 60_000,
  });

  const { data: products = [], isLoading: productsLoading } = useQuery({
    queryKey: ["merchant-products", "bulk-price"],
    queryFn: () => productService.listAllMine(),
    enabled: !!merchant?.merchantId,
  });

  const selectedProduct = products.find(
    (product) => product.productId === selectedProductId,
  );
  const variants = selectedProduct?.variants ?? [];
  const allVariantsSelected =
    variants.length > 0 &&
    variants.every((variant) => selectedSkuIds.includes(variant.skuId));

  const attributeLabels: Record<string, string> = {
    color: t("merchant.productEdit.attrColor"),
    size: t("merchant.productEdit.attrSize"),
    storage: t("merchant.productEdit.attrStorage"),
    material: t("merchant.productEdit.attrMaterial"),
  };

  function variantLabel(variant: ProductVariant) {
    return Object.entries(variant.attributeValues)
      .map(([key, item]) => {
        const label =
          attributeLabels[key] ??
          key
            .replace(/[_-]+/g, " ")
            .replace(/\b\w/g, (char) => char.toUpperCase());
        return `${label}: ${item}`;
      })
      .join(" · ");
  }

  const mutation = useMutation({
    mutationFn: () =>
      productService.bulkPriceUpdate({
        skuIds: selectedSkuIds,
        changeType,
        value: Number(value),
        currency,
      }),
    onSuccess: () => {
      toast.success(
        t("merchant.bulkPrice.applySuccess", {
          count: selectedSkuIds.length,
        }),
      );
      void queryClient.invalidateQueries({ queryKey: ["merchant-products"] });
      setSelectedSkuIds([]);
      setValue("");
      setConfirming(false);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  function toggleSku(skuId: string) {
    setSelectedSkuIds((prev) =>
      prev.includes(skuId)
        ? prev.filter((item) => item !== skuId)
        : [...prev, skuId],
    );
  }

  function toggleAllSkus() {
    setSelectedSkuIds(
      allVariantsSelected ? [] : variants.map((variant) => variant.skuId),
    );
  }

  function submit() {
    if (selectedSkuIds.length === 0) {
      toast.error(t("merchant.bulkPrice.errorEmpty"));
      return;
    }
    if (!value || Number(value) < 0) {
      toast.error(t("merchant.bulkPrice.errorInvalidValue"));
      return;
    }
    setConfirming(true);
  }

  const cfg = CHANGE_TYPES.find((c) => c.key === changeType)!;

  return (
    <div>
      <div>
        <Link
          href="/merchant/products"
          className="group mb-6 inline-flex items-center gap-2 text-sm font-bold text-gray-600 transition-colors hover:text-gray-950"
        >
          <ArrowLeft
            size={16}
            className="text-gray-500 transition-transform group-hover:-translate-x-0.5 group-hover:text-gray-950"
          />
          {t("merchant.bulkPrice.backToList")}
        </Link>

        <h1 className="mb-6 flex items-center gap-2 text-2xl font-extrabold tracking-tight text-gray-950 sm:text-3xl">
          <TrendingUp size={24} className="text-brand" />
          {t("merchant.bulkPrice.title")}
        </h1>

        <div className="max-w-3xl bg-white rounded-2xl border border-gray-400 shadow-xs p-5 mb-4 space-y-4">
          <Select
            label={t("merchant.bulkPrice.selectProductLabel")}
            value={selectedProductId}
            onChange={(productId) => {
              setSelectedProductId(productId);
              setSelectedSkuIds([]);
            }}
            options={products.map((product) => ({
              value: product.productId,
              label: product.name,
            }))}
            placeholder={
              productsLoading
                ? t("common.loading")
                : t("merchant.bulkPrice.selectProductPlaceholder")
            }
            disabled={productsLoading || products.length === 0}
          />

          {!productsLoading && products.length === 0 && (
            <p className="text-sm text-gray-500">
              {t("merchant.bulkPrice.noProducts")}
            </p>
          )}

          {selectedProductId && (
            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-gray-700">
                  {t("merchant.bulkPrice.selectSkusLabel")}
                </p>
                {variants.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleAllSkus}
                    className="cursor-pointer text-xs font-semibold text-brand hover:text-brand-strong"
                  >
                    {allVariantsSelected
                      ? t("merchant.bulkPrice.clearSkuSelection")
                      : t("merchant.bulkPrice.selectAllSkus")}
                  </button>
                )}
              </div>

              {variants.length === 0 ? (
                <p className="text-sm text-gray-500">
                  {t("merchant.bulkPrice.noVariants")}
                </p>
              ) : (
                <div className="max-h-80 divide-y divide-gray-200 overflow-y-auto rounded-xl border border-gray-300">
                  {variants.map((variant) => {
                    const checked = selectedSkuIds.includes(variant.skuId);
                    return (
                      <label
                        key={variant.skuId}
                        className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors ${
                          checked ? "bg-brand/5" : "hover:bg-gray-50"
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? "border-brand bg-brand text-white"
                              : "border-gray-400 bg-white"
                          }`}
                        >
                          {checked && <Check size={11} strokeWidth={3} />}
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSku(variant.skuId)}
                          className="sr-only"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-gray-900">
                            {variantLabel(variant) ||
                              t("merchant.bulkPrice.noVariantAttributes")}
                          </span>
                          <span className="block truncate font-mono text-xs text-gray-400">
                            {variant.skuId}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-bold text-gray-950">
                          {formatCurrency(variant.price, variant.currency)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              <p className="mt-2 text-xs text-gray-500">
                {t("merchant.bulkPrice.skuCount", {
                  count: selectedSkuIds.length,
                })}
              </p>
            </div>
          )}
        </div>

        <div className="max-w-3xl bg-white rounded-2xl border border-gray-400 shadow-xs p-5 mb-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              {t("merchant.bulkPrice.changeTypeLabel")}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CHANGE_TYPES.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setChangeType(c.key)}
                  className={`text-left px-3 py-2.5 rounded-lg border text-sm transition-colors ${
                    changeType === c.key
                      ? "border-brand bg-brand/10 text-brand-strong"
                      : "border-gray-200 hover:border-gray-400"
                  }`}
                >
                  <p className="font-medium">{t(c.labelKey)}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{t(c.hintKey)}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t("merchant.bulkPrice.valueLabel")}
              </label>
              <input
                type="number"
                min="0"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={changeType.includes("PERCENT") ? "10" : "100000"}
                className="w-full px-3 py-2 border border-gray-400 rounded-lg text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t("merchant.bulkPrice.currencyLabel")}
              </label>
              <input
                type="text"
                maxLength={3}
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                disabled={changeType.includes("PERCENT")}
                className="w-full px-3 py-2 border border-gray-400 rounded-lg text-sm uppercase focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-gray-50"
              />
            </div>
          </div>
        </div>

        <div className="max-w-3xl flex justify-end">
          <Button
            onClick={submit}
            disabled={selectedSkuIds.length === 0 || !value}
          >
            {t("merchant.bulkPrice.previewApply")}
          </Button>
        </div>

        {confirming && (
          <Modal
            isOpen={confirming}
            onClose={() => {
              if (!mutation.isPending) setConfirming(false);
            }}
            title={t("merchant.bulkPrice.confirmTitle")}
            size="sm"
          >
            <p className="text-sm text-gray-600">
              {t("merchant.bulkPrice.confirmBody", {
                label: t(cfg.labelKey),
                value: value,
                unit: changeType.includes("PERCENT") ? "%" : ` ${currency}`,
                count: selectedSkuIds.length,
              })}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setConfirming(false)}
                disabled={mutation.isPending}
              >
                {t("merchant.bulkPrice.cancel")}
              </Button>
              <Button
                onClick={() => mutation.mutate()}
                loading={mutation.isPending}
              >
                {t("merchant.bulkPrice.apply")}
              </Button>
            </div>
          </Modal>
        )}
      </div>
    </div>
  );
}

export default function MerchantBulkPricePage() {
  return (
    <AuthGuard requiredRoles={["MERCHANT"]}>
      <MerchantBulkPriceInner />
    </AuthGuard>
  );
}
