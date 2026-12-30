"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Search, X } from "lucide-react";
import { Select } from "@/shared/ui";
import { useTranslation } from "@/hooks";
import { brandService, categoryService } from "@/lib/services";
import { qk } from "@/lib/query-keys";
import { cn } from "@/shared/lib/utils";
import type { Brand, CategoryTreeNode } from "@/types";

const BRAND_PAGE_SIZE = 100;

async function listAllActiveBrands(): Promise<Brand[]> {
  const firstPage = await brandService.list(0, BRAND_PAGE_SIZE, {
    status: "ACTIVE",
  });
  const brands = [...firstPage.content];
  for (let page = 1; page < firstPage.totalPages; page += 1) {
    const nextPage = await brandService.list(page, BRAND_PAGE_SIZE, {
      status: "ACTIVE",
    });
    brands.push(...nextPage.content);
  }
  return brands;
}

interface CategoryOption {
  id: string;
  name: string;
  path: string;
  depth: number;
}

function flattenCategoryTree(nodes: CategoryTreeNode[] | undefined) {
  const options: CategoryOption[] = [];
  const walk = (list: CategoryTreeNode[], parents: string[]) => {
    for (const node of list) {
      if (node.category.active === false) continue;
      const trail = [...parents, node.category.name];
      options.push({
        id: node.category.categoryId,
        name: node.category.name,
        path: trail.join(" › "),
        depth: parents.length,
      });
      walk(node.children ?? [], trail);
    }
  };
  walk(nodes ?? [], []);
  return options;
}

interface ProductClassificationCardProps {
  categoryIds: string[];
  onCategoryIdsChange: (next: string[]) => void;
  brandId: string;
  onBrandIdChange: (next: string) => void;
  categoryError?: string;
  disabled?: boolean;
  embedded?: boolean;
  /** The catalog API can assign a brand but not remove it once set. */
  allowClearBrand?: boolean;
}

export function ProductClassificationCard({
  categoryIds,
  onCategoryIdsChange,
  brandId,
  onBrandIdChange,
  categoryError,
  disabled = false,
  embedded = false,
  allowClearBrand = true,
}: ProductClassificationCardProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");

  const { data: categoryTree, isLoading: categoriesLoading } = useQuery({
    queryKey: qk.categoriesTree,
    queryFn: () => categoryService.tree(),
    staleTime: 5 * 60_000,
  });
  const { data: activeBrands } = useQuery({
    queryKey: ["brands", "active", "all"],
    queryFn: listAllActiveBrands,
    staleTime: 5 * 60_000,
  });

  const categoryOptions = useMemo(
    () => flattenCategoryTree(categoryTree),
    [categoryTree],
  );
  const categoryById = useMemo(
    () => new Map(categoryOptions.map((option) => [option.id, option])),
    [categoryOptions],
  );
  const filteredCategories = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return categoryOptions;
    return categoryOptions.filter((option) =>
      option.path.toLowerCase().includes(term),
    );
  }, [categoryOptions, search]);

  const brandOptions = useMemo(() => {
    const options = [
      ...(allowClearBrand
        ? [{ value: "", label: t("merchant.productClassification.noBrand") }]
        : []),
      ...(activeBrands ?? []).map((brand) => ({
        value: brand.brandId,
        label: brand.name,
      })),
    ];
    if (brandId && !options.some((option) => option.value === brandId)) {
      options.push({ value: brandId, label: brandId });
    }
    return options;
  }, [activeBrands, brandId, allowClearBrand, t]);

  function toggleCategory(id: string) {
    if (disabled) return;
    onCategoryIdsChange(
      categoryIds.includes(id)
        ? categoryIds.filter((current) => current !== id)
        : [...categoryIds, id],
    );
  }

  return (
    <div
      className={
        embedded
          ? ""
          : "bg-white rounded-2xl border border-gray-400 shadow-xs p-6"
      }
    >
      <div className="mb-4">
        <h2 className="font-semibold text-gray-900">
          {t("merchant.productClassification.title")}
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          {t("merchant.productClassification.hint")}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <p className="mb-1 block text-sm font-medium text-gray-700">
            {t("merchant.productClassification.categoriesLabel")}
            <span className="ml-1 text-red-500">*</span>
          </p>

          {categoryIds.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {categoryIds.map((id) => (
                <span
                  key={id}
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-brand/30 bg-brand/5 py-1 pl-3 pr-1 text-xs font-medium text-gray-900"
                >
                  <span className="truncate">
                    {categoryById.get(id)?.path ?? id}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleCategory(id)}
                    disabled={disabled}
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-200 hover:text-gray-900"
                    aria-label={t(
                      "merchant.productClassification.removeCategory",
                    )}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div
            className={cn(
              "rounded-xl border border-gray-400 bg-white",
              categoryError && "border-red-500",
            )}
          >
            <div className="relative border-b border-gray-200">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t(
                  "merchant.productClassification.searchPlaceholder",
                )}
                aria-label={t(
                  "merchant.productClassification.searchPlaceholder",
                )}
                className="w-full rounded-t-xl bg-transparent py-2.5 pl-9 pr-3 text-sm focus:outline-none"
              />
            </div>
            <div className="max-h-64 overflow-y-auto py-1">
              {categoriesLoading ? (
                <div className="flex justify-center py-6">
                  <Loader2 size={20} className="animate-spin text-brand" />
                </div>
              ) : filteredCategories.length === 0 ? (
                <p className="px-4 py-4 text-sm text-gray-500">
                  {t("merchant.productClassification.noCategories")}
                </p>
              ) : (
                filteredCategories.map((option) => {
                  const checked = categoryIds.includes(option.id);
                  return (
                    <label
                      key={option.id}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50",
                        checked && "font-semibold text-gray-950",
                        disabled && "cursor-not-allowed opacity-60",
                      )}
                      style={
                        search.trim()
                          ? undefined
                          : { paddingLeft: `${1 + option.depth * 1.25}rem` }
                      }
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggleCategory(option.id)}
                        className="h-4 w-4 rounded border-gray-400 accent-brand"
                      />
                      <span className="truncate">
                        {search.trim() ? option.path : option.name}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
          {categoryError && (
            <p className="mt-1 text-sm text-red-600">{categoryError}</p>
          )}
        </div>

        <div>
          <Select
            label={t("merchant.productClassification.brandLabel")}
            value={brandId}
            onChange={onBrandIdChange}
            options={brandOptions}
            placeholder={t("merchant.productClassification.noBrand")}
            disabled={disabled}
          />
          <p className="mt-1 text-xs text-gray-500">
            {t("merchant.productClassification.brandHint")}
          </p>
        </div>
      </div>
    </div>
  );
}
