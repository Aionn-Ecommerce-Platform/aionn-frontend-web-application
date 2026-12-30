"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { Button, Input } from "@/shared/ui";
import AuthGuard from "@/components/auth/AuthGuard";
import { useTranslation } from "@/hooks";
import { productService } from "@/lib/services";
import { getErrorMessage, getFieldErrors } from "@/shared/lib/errors";
import { isVideoUrl } from "@/shared/lib/media";
import {
  ProductClassificationCard,
  ProductImagesCard,
  VariantsCard,
  useProductMediaUpload,
} from "@/features/merchant";
import type { ProductVariant } from "@/types";

interface VariantDraft {
  attributes: { attribute: string; value: string }[];
  price: string;
  weightGram: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
}

const EMPTY_VARIANT: VariantDraft = {
  attributes: [{ attribute: "color", value: "" }],
  price: "",
  weightGram: "",
  lengthCm: "",
  widthCm: "",
  heightCm: "",
};

function attributeValuesOf(draft: VariantDraft) {
  return Object.fromEntries(
    (draft.attributes ?? [])
      .map((row) => ({
        attribute: row.attribute,
        value: row.value.trim(),
      }))
      .filter((row) => row.value.length > 0)
      .map((row) => [row.attribute, row.value]),
  );
}

function variantKey(draft: VariantDraft) {
  return (draft.attributes ?? [])
    .filter((row) => row.value.trim())
    .map((row) => `${row.attribute}:${row.value.trim()}`)
    .join("|");
}

function variantDisplayValue(draft: VariantDraft) {
  return (draft.attributes ?? [])
    .filter((row) => row.value.trim())
    .map((row) => row.value.trim())
    .join(" / ");
}

function NewProductInner() {
  const router = useRouter();
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [brandId, setBrandId] = useState("");
  const [categoryError, setCategoryError] = useState<string | undefined>();
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [newVariant, setNewVariant] = useState<VariantDraft>(EMPTY_VARIANT);
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdProductId, setCreatedProductId] = useState<string | null>(null);
  const [persistedBrandId, setPersistedBrandId] = useState("");
  const [savedVariantValues, setSavedVariantValues] = useState<string[]>([]);
  const [contentSaved, setContentSaved] = useState(false);

  const {
    uploading,
    addMedia: handleAddImage,
    removeImage: handleRemoveImage,
    reorderImages: handleReorderImages,
  } = useProductMediaUpload({
    images,
    setImages,
    messagePrefix: "merchant.productNew",
    successMessageKey: "merchant.productNew.uploadSuccess",
  });

  function handleRemoveVariantDraft(skuId: string) {
    const index = Number(skuId.replace("draft-", ""));
    setVariants((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleAddVariantDraft() {
    const attributes = (newVariant.attributes ?? [])
      .map((row) => ({
        attribute: row.attribute,
        value: row.value.trim(),
      }))
      .filter((row) => row.value.length > 0);
    const price = Number(newVariant.price);
    if (attributes.length === 0 || !Number.isFinite(price) || price <= 0) {
      toast.error(t("merchant.productEdit.errorVariantInputs"));
      return false;
    }
    if (
      new Set(attributes.map((row) => row.attribute)).size !== attributes.length
    ) {
      toast.error(t("merchant.productEdit.errorDuplicateAttribute"));
      return false;
    }
    const weightGram = Number(newVariant.weightGram);
    if (!Number.isFinite(weightGram) || weightGram <= 0) {
      toast.error(
        t("merchant.productNew.errorWeightRequired", {
          value: variantDisplayValue(newVariant),
        }),
      );
      return false;
    }
    const dims = [newVariant.lengthCm, newVariant.widthCm, newVariant.heightCm];
    if (dims.some((dim) => dim !== "" && !Number.isFinite(Number(dim)))) {
      toast.error(t("merchant.productNew.errorDimensionsInvalid"));
      return false;
    }
    const filledDims = dims.filter((dim) => dim !== "");
    if (filledDims.length > 0 && filledDims.length < dims.length) {
      toast.error(t("merchant.productNew.errorDimensionsIncomplete"));
      return false;
    }
    setVariants((prev) => [...prev, { ...newVariant, attributes }]);
    setNewVariant(EMPTY_VARIANT);
    toast.success(t("merchant.productEdit.variantAdded"));
    return true;
  }

  const displayVariants: ProductVariant[] = variants.map((variant, index) => {
    const lengthCm = variant.lengthCm === "" ? null : Number(variant.lengthCm);
    const widthCm = variant.widthCm === "" ? null : Number(variant.widthCm);
    const heightCm = variant.heightCm === "" ? null : Number(variant.heightCm);
    return {
      skuId: `draft-${index}`,
      attributeValues: attributeValuesOf(variant),
      price: Number(variant.price),
      currency: "VND",
      weightGram: Number(variant.weightGram),
      lengthCm,
      widthCm,
      heightCm,
    };
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (uploading) {
      toast.error(t("merchant.productNew.errorUploadInProgress"));
      return;
    }
    if (!name.trim()) {
      setFieldErrors({ name: t("merchant.productNew.errorNameRequired") });
      return;
    }
    if (categoryIds.length === 0) {
      const message = t("merchant.productClassification.categoryRequired");
      setCategoryError(message);
      toast.error(message);
      return;
    }
    setCategoryError(undefined);
    if (!variants.length) {
      toast.error(t("merchant.productNew.errorVariantRequired"));
      return;
    }
    if (images.length > 0 && !images.some((url) => !isVideoUrl(url))) {
      toast.error(t("merchant.productEdit.errorCoverImageRequired"));
      return;
    }
    setLoading(true);
    setFieldErrors({});
    let productId = createdProductId;
    if (!productId) {
      try {
        const product = await productService.create(
          {
            name: name.trim(),
            categoryIds,
            brandId: brandId || null,
          },
          {
            onProductCreated: (id) => {
              productId = id;
              setCreatedProductId(id);
            },
          },
        );
        productId = product.productId;
        setCreatedProductId(productId);
        if (brandId) setPersistedBrandId(brandId);
      } catch (err) {
        setFieldErrors(getFieldErrors(err));
        toast.error(
          getErrorMessage(err, t("merchant.productNew.createFailed")),
        );
        setLoading(false);
        return;
      }
    }

    let failures = 0;
    const newlySaved: string[] = [];
    for (const v of variants) {
      const key = variantKey(v);
      if (savedVariantValues.includes(key)) continue;
      const lengthCm = v.lengthCm === "" ? null : Number(v.lengthCm);
      const widthCm = v.widthCm === "" ? null : Number(v.widthCm);
      const heightCm = v.heightCm === "" ? null : Number(v.heightCm);
      const hasBox = lengthCm != null && widthCm != null && heightCm != null;
      try {
        await productService.defineVariant(productId, {
          attributeValues: attributeValuesOf(v),
          price: Number(v.price),
          currency: "VND",
          weightGram: Number(v.weightGram),
          ...(hasBox ? { lengthCm, widthCm, heightCm } : {}),
        });
        newlySaved.push(key);
      } catch (err) {
        failures += 1;
        toast.error(
          t("merchant.productNew.errorVariantFailed", {
            value: variantDisplayValue(v),
            error: getErrorMessage(err),
          }),
        );
      }
    }
    if (newlySaved.length > 0) {
      setSavedVariantValues((prev) => [...prev, ...newlySaved]);
    }

    let savedContent = contentSaved;
    const trimmedDescription = description.trim();
    if (!contentSaved) {
      try {
        const ordered = [...images];
        const coverIndex = ordered.findIndex((url) => !isVideoUrl(url));
        if (coverIndex > 0) {
          const [cover] = ordered.splice(coverIndex, 1);
          if (cover) ordered.unshift(cover);
        }
        await productService.updateContent(productId, {
          images: ordered,
          description: trimmedDescription,
          tags: [],
          categoryIds,
          brandId: brandId || null,
        });
        savedContent = true;
        setContentSaved(true);
        if (brandId) setPersistedBrandId(brandId);
      } catch (err) {
        failures += 1;
        toast.error(
          t("merchant.productNew.errorMediaFailed", {
            error: getErrorMessage(err),
          }),
        );
      }
    }

    if (failures || !savedContent) {
      toast.error(t("merchant.productNew.retryIncomplete"));
      setLoading(false);
      return;
    }

    toast.success(t("merchant.productNew.createSuccess"));
    setLoading(false);
    router.push(`/merchant/products/${productId}/edit`);
  }

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => router.push("/merchant/products")}
        className="group mb-6 inline-flex items-center gap-2 text-sm font-bold text-gray-600 transition-colors hover:text-gray-950"
      >
        <ArrowLeft
          size={16}
          className="text-gray-500 transition-transform group-hover:-translate-x-0.5 group-hover:text-gray-950"
        />
        {t("merchant.productNew.backToProducts")}
      </button>

      <div className="mb-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-gray-950 sm:text-3xl">
          {t("merchant.productNew.title")}
        </h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-gray-400 bg-white p-6 shadow-xs sm:p-8"
      >
        <div>
          <h2 className="mb-4 font-semibold text-gray-900">
            {t("merchant.productNew.basicInfo")}
          </h2>
          <Input
            id="name"
            label={t("merchant.productNew.productName")}
            placeholder={t("merchant.productNew.productNamePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
            maxLength={200}
            required
          />
        </div>

        <ProductClassificationCard
          categoryIds={categoryIds}
          onCategoryIdsChange={(next) => {
            setCategoryIds(next);
            setContentSaved(false);
            if (next.length > 0) setCategoryError(undefined);
          }}
          brandId={brandId}
          onBrandIdChange={(next) => {
            setBrandId(next);
            setContentSaved(false);
          }}
          categoryError={categoryError}
          disabled={loading}
          allowClearBrand={!persistedBrandId}
          embedded
        />

        <ProductImagesCard
          images={images}
          uploading={uploading}
          onAdd={handleAddImage}
          onRemove={handleRemoveImage}
          onReorder={handleReorderImages}
          embedded
        />

        <VariantsCard
          variants={displayVariants}
          removingSku={null}
          draft={newVariant}
          adding={false}
          onRemove={handleRemoveVariantDraft}
          onDraft={setNewVariant}
          onAdd={handleAddVariantDraft}
          embedded
        />

        <div>
          <div className="mb-4">
            <h2 className="font-semibold text-gray-900">
              {t("merchant.productEdit.descriptionTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-gray-500">
              {t("merchant.productEdit.descriptionHint")}
            </p>
          </div>
          <textarea
            rows={15}
            className="w-full rounded-lg border border-gray-400 px-4 py-2.5 text-sm focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
            placeholder={t("merchant.productEdit.descriptionPlaceholder")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={10000}
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-6">
          {variants.length === 0 && (
            <p className="mr-auto text-xs font-medium text-amber-600">
              {t("merchant.productNew.errorVariantRequired")}
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            loading={loading}
            disabled={uploading || variants.length === 0}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="mr-2 animate-spin" />
                {t("merchant.productNew.saving")}
              </>
            ) : (
              t("merchant.productNew.createProduct")
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => router.push("/merchant/products")}
            disabled={loading}
          >
            {t("merchant.productNew.cancel")}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function NewProductPage() {
  return (
    <AuthGuard requiredRoles={["MERCHANT"]}>
      <NewProductInner />
    </AuthGuard>
  );
}
