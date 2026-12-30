import api from "@/shared/api";
import type {
  Product,
  ProductSearchParams,
  ProductSearchResult,
  ProductStatus,
} from "@/types";
import { promotionService } from "./promotion.service";

interface ProductClassificationInput {
  categoryIds?: string[];
  brandId?: string | null;
}

interface CreateProductInput extends ProductClassificationInput {
  name: string;
}

interface CreateProductOptions {
  /**
   * Invoked as soon as the creation POST succeeds, before classification is
   * synced. Callers can retain the product ID even if classification fails.
   */
  onProductCreated?: (productId: string) => void;
}

interface UpdateProductContentInput extends ProductClassificationInput {
  images: string[];
  description: string;
  tags: string[];
}

interface DefineVariantInput {
  attributeValues: Record<string, string>;
  price: number;
  currency: string;
  /** Required before publish; carrier fees are quoted from real parcels. */
  weightGram: number;
  /** Optional parcel box (cm); supply all three together or omit. */
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
}

interface UpdateMediaInput {
  images: string[];
}

interface BulkPriceUpdateResult {
  updated: number;
  skipped: number;
  failedSkus: string[];
}

type FlashSaleMatch = {
  campaign: { campaignId: string; endDate: string };
  item: {
    skuId: string;
    salePrice: number;
    currency: string;
    saleStock: number;
    soldCount: number;
  };
};

function attachFlashSale(product: Product, matches: FlashSaleMatch[]): Product {
  const cheapest = matches.reduce((best, current) =>
    current.item.salePrice < best.item.salePrice ? current : best,
  );
  const skuOffersMap = new Map<
    string,
    {
      skuId: string;
      salePrice: number;
      currency: string;
      saleStock: number;
      soldCount: number;
    }
  >();
  for (const { item } of matches) {
    const existing = skuOffersMap.get(item.skuId);
    if (!existing || item.salePrice < existing.salePrice) {
      skuOffersMap.set(item.skuId, {
        skuId: item.skuId,
        salePrice: item.salePrice,
        currency: item.currency,
        saleStock: item.saleStock,
        soldCount: item.soldCount,
      });
    }
  }
  return {
    ...product,
    flashSale: {
      campaignId: cheapest.campaign.campaignId,
      endAt: cheapest.campaign.endDate,
      salePrice: cheapest.item.salePrice,
      currency: cheapest.item.currency,
      saleStock: cheapest.item.saleStock,
      soldCount: cheapest.item.soldCount,
      skuOffers: Array.from(skuOffersMap.values()),
    },
  } satisfies Product;
}

function sameCategorySet(
  left: string[] | undefined,
  right: string[] | undefined,
): boolean {
  const a = left ?? [];
  const b = right ?? [];
  return a.length === b.length && a.every((id) => b.includes(id));
}

/**
 * Product create/content endpoints only handle name/content. Categories and
 * brand are applied through their dedicated seller endpoints after the product
 * exists so the seller's selection is never silently dropped.
 */
async function syncProductClassification(
  product: Product,
  input: ProductClassificationInput,
): Promise<Product> {
  let current = product;

  if (
    input.categoryIds &&
    input.categoryIds.length > 0 &&
    !sameCategorySet(current.categoryIds, input.categoryIds)
  ) {
    current = await api.put<Product>(
      `/catalog/products/${product.productId}/categories`,
      { categoryIds: input.categoryIds },
    );
  }

  if (input.brandId && current.brandId !== input.brandId) {
    current = await api.put<Product>(
      `/catalog/products/${product.productId}/brand`,
      { brandId: input.brandId },
    );
  }

  return current;
}

export const productService = {
  get(productId: string) {
    return api.get<Product>(`/catalog/products/${productId}`, {
      anonymous: true,
    });
  },
  async getWithActiveFlashSale(productId: string) {
    const [product, campaigns] = await Promise.all([
      this.get(productId),
      promotionService.getActiveFlashSales(100).catch(() => []),
    ]);
    const matches = campaigns.flatMap((campaign) =>
      campaign.items
        .filter((item) => item.productId === productId)
        .map((item) => ({ campaign, item })),
    );
    if (matches.length === 0) return product;

    return attachFlashSale(product, matches);
  },
  resolveBySkuIds(skuIds: string[]) {
    return api.get<Product[]>("/catalog/products/by-skus", {
      anonymous: true,
      query: { skuIds: skuIds.join(",") },
    });
  },
  async resolveBySkuIdsWithActiveFlashSale(skuIds: string[]) {
    if (skuIds.length === 0) return [];
    const [products, campaigns] = await Promise.all([
      this.resolveBySkuIds(skuIds),
      promotionService.getActiveFlashSales(100).catch(() => []),
    ]);
    const saleItems = campaigns.flatMap((campaign) =>
      campaign.items.map((item) => ({ campaign, item })),
    );
    return products.map((product) => {
      const matches = saleItems.filter(
        ({ item }) => item.productId === product.productId,
      );
      return matches.length > 0 ? attachFlashSale(product, matches) : product;
    });
  },
  searchSuggestions(keyword: string, limit = 5) {
    return api.get<ProductSearchResult>("/catalog/products/search/catalog", {
      anonymous: true,
      query: { q: keyword, page: 0, size: limit },
    });
  },
  listMine(page = 0, size = 20) {
    return api.page<Product>("/catalog/products/merchant", {
      query: { page, size },
    });
  },
  listMineFiltered(params: {
    page: number;
    size: number;
    search?: string;
    status?: ProductStatus;
    categoryIds?: string[];
    minPrice?: string;
    maxPrice?: string;
  }) {
    return api.page<Product>("/catalog/products/merchant", {
      query: {
        page: params.page,
        size: params.size,
        search: params.search,
        status: params.status,
        categoryIds: params.categoryIds?.length
          ? params.categoryIds.join(",")
          : undefined,
        minPrice: params.minPrice,
        maxPrice: params.maxPrice,
      },
    });
  },
  merchantStats() {
    return api.get<{
      total: number;
      published: number;
      variants: number;
      sold: number;
    }>("/catalog/products/merchant/stats");
  },

  async listAllMine() {
    const first = await this.listMine(0, 100);
    const content = [...first.content];
    for (let page = 1; page < first.totalPages; page++) {
      const next = await this.listMine(page, 100);
      content.push(...next.content);
    }
    return content;
  },

  async listByMerchant(merchantId: string, page = 0, size = 20) {
    const result = await this.search({ merchantId, page, size });
    return result.page;
  },

  async search(params: ProductSearchParams) {
    if (params.onSale) {
      const [campaigns, discounted] = await Promise.all([
        promotionService.getActiveFlashSales(100),
        this.searchCatalog({ ...params, onSale: true }).catch(() => null),
      ]);
      const saleItems = campaigns.flatMap((campaign) =>
        campaign.items.map((item) => ({ campaign, item })),
      );
      const skuIds = [...new Set(saleItems.map(({ item }) => item.skuId))];
      const resolvedProducts =
        skuIds.length > 0 ? await this.resolveBySkuIds(skuIds) : [];

      const products: Product[] = resolvedProducts.map((product) => {
        const matches = saleItems.filter(
          ({ item }) => item.productId === product.productId,
        );
        return attachFlashSale(product, matches);
      });

      const byId = new Map<string, Product>(
        products.map((p) => [p.productId, p]),
      );
      const flashSaleByProduct = new Map<string, Product["flashSale"]>(
        products
          .filter((p) => p.flashSale)
          .map((p) => [p.productId, p.flashSale]),
      );
      for (const dp of discounted?.page.content ?? []) {
        if (!byId.has(dp.productId)) {
          const flash = flashSaleByProduct.get(dp.productId);
          byId.set(dp.productId, flash ? { ...dp, flashSale: flash } : dp);
        }
      }
      const merged = Array.from(byId.values());

      const normalizedQuery = params.q?.trim().toLocaleLowerCase();
      const filtered = merged.filter((product) => {
        const salePrice =
          product.flashSale?.salePrice ??
          Math.min(...(product.variants ?? []).map((v) => v.price), Infinity);
        return (
          (!normalizedQuery ||
            product.name.toLocaleLowerCase().includes(normalizedQuery)) &&
          (!params.merchantId || product.merchantId === params.merchantId) &&
          (!params.status || product.status === params.status) &&
          (!params.categoryIds?.length ||
            params.categoryIds.some((id) =>
              product.categoryIds.includes(id),
            )) &&
          (!params.brandIds?.length ||
            (product.brandId !== null &&
              params.brandIds.includes(product.brandId))) &&
          (params.priceMin === undefined || salePrice >= params.priceMin) &&
          (params.priceMax === undefined || salePrice <= params.priceMax) &&
          (params.ratingMin === undefined ||
            (product.rating ?? 0) >= params.ratingMin) &&
          (!params.provinceCodes?.length ||
            (product.provinceCode !== null &&
              product.provinceCode !== undefined &&
              params.provinceCodes.includes(product.provinceCode))) &&
          (!params.attributes ||
            (() => {
              const requestedEntries = Object.entries(params.attributes).filter(
                ([, values]) => Boolean(values && values.length > 0),
              );
              if (requestedEntries.length === 0) return true;

              const remainingForVariants: [string, string[]][] = [];
              for (const [attrKey, allowedValues] of requestedEntries) {
                const productAttrValue = product.attributes?.[attrKey];
                if (
                  productAttrValue !== undefined &&
                  productAttrValue !== null
                ) {
                  if (!allowedValues.includes(productAttrValue)) {
                    return false;
                  }
                } else {
                  remainingForVariants.push([attrKey, allowedValues]);
                }
              }

              if (remainingForVariants.length === 0) return true;

              return (
                product.variants?.some((variant) =>
                  remainingForVariants.every(([attrKey, allowedValues]) => {
                    const val = variant.attributeValues?.[attrKey];
                    return (
                      val !== undefined &&
                      val !== null &&
                      allowedValues.includes(val)
                    );
                  }),
                ) ?? false
              );
            })())
        );
      });

      const effectivePrice = (p: Product) =>
        p.flashSale?.salePrice ??
        Math.min(...(p.variants ?? []).map((v) => v.price), Infinity);
      filtered.sort((left, right) => {
        if (params.sort === "PRICE_ASC") {
          return effectivePrice(left) - effectivePrice(right);
        }
        if (params.sort === "PRICE_DESC") {
          return effectivePrice(right) - effectivePrice(left);
        }
        if (params.sort === "BEST_SELLER") {
          return (right.soldCount ?? 0) - (left.soldCount ?? 0);
        }
        if (params.sort === "NEWEST") {
          return Date.parse(right.createdAt) - Date.parse(left.createdAt);
        }
        return 0;
      });

      const page = params.page ?? 0;
      const size = params.size ?? 20;
      const totalElements = filtered.length;
      const content = filtered.slice(page * size, (page + 1) * size);
      const countBy = (values: Array<string | null>) =>
        values.reduce<Record<string, number>>((counts, value) => {
          if (value) counts[value] = (counts[value] ?? 0) + 1;
          return counts;
        }, {});
      const prices = filtered.map((product) => {
        const v = effectivePrice(product);
        return v === Infinity ? 0 : v;
      });

      const attributeFacets: Record<string, Record<string, number>> = {};
      for (const product of filtered) {
        if (product.attributes) {
          for (const [key, value] of Object.entries(product.attributes)) {
            if (value) {
              attributeFacets[key] = attributeFacets[key] ?? {};
              attributeFacets[key][value] =
                (attributeFacets[key][value] ?? 0) + 1;
            }
          }
        }
        if (product.variants) {
          for (const variant of product.variants) {
            if (variant.attributeValues) {
              for (const [key, value] of Object.entries(
                variant.attributeValues,
              )) {
                if (value) {
                  attributeFacets[key] = attributeFacets[key] ?? {};
                  attributeFacets[key][value] =
                    (attributeFacets[key][value] ?? 0) + 1;
                }
              }
            }
          }
        }
      }

      return {
        page: {
          content,
          page,
          size,
          totalElements,
          totalPages: size > 0 ? Math.ceil(totalElements / size) : 0,
        },
        facets: {
          brands: countBy(filtered.map((product) => product.brandId)),
          categories: countBy(
            filtered.flatMap((product) => product.categoryIds),
          ),
          attributes: attributeFacets,
          priceRange:
            prices.length > 0
              ? { min: Math.min(...prices), max: Math.max(...prices) }
              : null,
        },
      } satisfies ProductSearchResult;
    }

    return this.searchCatalog(params);
  },

  /** Separate from {@link search} so the onSale branch can query without recursing. */
  async searchCatalog(params: ProductSearchParams) {
    const query: Record<string, string | number | boolean | undefined> = {
      q: params.q,
      merchantId: params.merchantId,
      priceMin: params.priceMin,
      priceMax: params.priceMax,
      sort: params.sort,
      page: params.page ?? 0,
      size: params.size ?? 20,
      ratingMin: params.ratingMin,
      onSale: params.onSale,
    };
    if (params.categoryIds && params.categoryIds.length > 0) {
      query.categoryIds = params.categoryIds.join(",");
    }
    if (params.brandIds && params.brandIds.length > 0) {
      query.brandIds = params.brandIds.join(",");
    }
    if (params.provinceCodes && params.provinceCodes.length > 0) {
      query.provinceCodes = params.provinceCodes.join(",");
    }
    if (params.attributes) {
      for (const [k, values] of Object.entries(params.attributes)) {
        if (values && values.length > 0) {
          query[`attr.${k}`] = values.join(",");
        }
      }
    }
    return api.get<ProductSearchResult>("/catalog/products/search/catalog", {
      anonymous: true,
      query,
    });
  },

  /** Backend exposes only PENDING_REVIEW products on this endpoint. */
  listPendingReviews(
    params: {
      page?: number;
      size?: number;
      search?: string;
      status?: ProductStatus;
    } = {},
  ) {
    return api.page<Product>("/catalog/products/admin/reviews", {
      query: {
        page: params.page ?? 0,
        size: params.size ?? 20,
        search: params.search,
        status: params.status,
      },
    });
  },
  /**
   * @deprecated Use recommendationService.getSimilarProducts or recommendationService.getAlsoBought instead.
   */
  getRelated(productId: string, limit = 5) {
    return api.get<Product[]>(
      `/catalog/products/${productId}/recommendations`,
      {
        anonymous: true,
        query: { limit },
      },
    );
  },
  /**
   * @deprecated Use recommendationService.getHomeFeed instead.
   */
  getPopular(limit = 5) {
    return api.get<Product[]>("/catalog/products/recommendations/popular", {
      anonymous: true,
      query: { limit },
    });
  },
  /**
   * @deprecated Use recommendationService.getHomeFeed instead.
   */
  getPersonalized(categoryIds: string[], brandIds: string[], limit = 5) {
    return api.get<Product[]>(
      "/catalog/products/recommendations/personalized",
      {
        query: {
          categoryIds:
            categoryIds.length > 0 ? categoryIds.join(",") : undefined,
          brandIds: brandIds.length > 0 ? brandIds.join(",") : undefined,
          limit,
        },
      },
    );
  },
  trackView(productId: string) {
    return api.post<void>(`/catalog/products/${productId}/view`, {});
  },

  async create(body: CreateProductInput, options?: CreateProductOptions) {
    const created = await api.post<Product>("/catalog/products", {
      name: body.name,
    });
    options?.onProductCreated?.(created.productId);
    return syncProductClassification(created, body);
  },
  clone(productId: string) {
    return api.post<Product>(`/catalog/products/${productId}/clone`);
  },
  defineVariant(productId: string, body: DefineVariantInput) {
    return api.post<Product>(`/catalog/products/${productId}/variants`, body);
  },
  removeVariant(productId: string, skuId: string) {
    return api.post<Product>(
      `/catalog/products/${productId}/variants/${skuId}/remove`,
    );
  },
  updateMedia(productId: string, body: UpdateMediaInput) {
    return api.put<Product>(`/catalog/products/${productId}/media`, body);
  },
  async updateContent(productId: string, body: UpdateProductContentInput) {
    const updated = await api.put<Product>(
      `/catalog/products/${productId}/content`,
      {
        images: body.images,
        description: body.description,
        tags: body.tags,
      },
    );
    return syncProductClassification(updated, body);
  },
  updateDescription(productId: string, description: string) {
    return api.put<Product>(`/catalog/products/${productId}/description`, {
      description,
    });
  },
  assignBrand(productId: string, brandId: string) {
    return api.put<Product>(`/catalog/products/${productId}/brand`, {
      brandId,
    });
  },
  assignCategories(productId: string, categoryIds: string[]) {
    return api.put<Product>(`/catalog/products/${productId}/categories`, {
      categoryIds,
    });
  },
  defineAttributes(productId: string, attributes: Record<string, string>) {
    return api.put<Product>(`/catalog/products/${productId}/attributes`, {
      attributes,
    });
  },
  changeVariantPrice(
    productId: string,
    skuId: string,
    newPrice: number,
    currency: string,
  ) {
    return api.put<Product>(
      `/catalog/products/${productId}/variants/${skuId}/price`,
      { newPrice, currency },
    );
  },
  /** Update the shipping parcel (weight required; box optional but complete). */
  changeVariantParcel(
    productId: string,
    skuId: string,
    parcel: {
      weightGram: number;
      lengthCm?: number;
      widthCm?: number;
      heightCm?: number;
    },
  ) {
    return api.put<Product>(
      `/catalog/products/${productId}/variants/${skuId}/parcel`,
      parcel,
    );
  },
  submitForReview(productId: string) {
    return api.post<Product>(`/catalog/products/${productId}/submit-review`);
  },
  withdrawReview(productId: string) {
    return api.post<Product>(`/catalog/products/${productId}/withdraw-review`);
  },
  deactivate(productId: string, reason: string) {
    return api.post<Product>(`/catalog/products/${productId}/deactivate`, {
      reason,
    });
  },
  restore(productId: string) {
    return api.post<Product>(`/catalog/products/${productId}/restore`);
  },
  deleteProduct(productId: string) {
    return api.post<Product>(`/catalog/products/${productId}/delete`);
  },
  undeleteProduct(productId: string) {
    return api.post<Product>(`/catalog/products/${productId}/undelete`);
  },
  publish(productId: string) {
    return api.post<Product>(`/catalog/products/${productId}/publish`);
  },
  adminApprove(productId: string) {
    return api.post<Product>(`/catalog/products/admin/${productId}/approve`);
  },
  reject(productId: string, body: { reasonCode: string; feedback?: string }) {
    return api.post<Product>(`/catalog/products/${productId}/reject`, body);
  },
  async bulkPriceUpdate(body: {
    skuIds: string[];
    changeType: string;
    value: number;
    currency: string;
  }) {
    const products = await this.resolveBySkuIds(body.skuIds);
    const variants = new Map(
      products.flatMap((product) =>
        product.variants.map(
          (variant) =>
            [variant.skuId, { productId: product.productId, variant }] as const,
        ),
      ),
    );
    const items = body.skuIds.map((skuId) => {
      const match = variants.get(skuId);
      if (!match) throw new Error(`SKU ${skuId} was not found`);
      const current = match.variant.price;
      const amount = body.value;
      const newPrice =
        body.changeType === "SET"
          ? amount
          : body.changeType === "INCREASE_AMOUNT"
            ? current + amount
            : body.changeType === "DECREASE_AMOUNT"
              ? current - amount
              : body.changeType === "INCREASE_PERCENT"
                ? current * (1 + amount / 100)
                : current * (1 - amount / 100);
      if (newPrice <= 0)
        throw new Error(`New price for SKU ${skuId} must be positive`);
      return {
        productId: match.productId,
        skuId,
        newPrice: Math.round(newPrice),
        currency: body.changeType.includes("PERCENT")
          ? match.variant.currency
          : body.currency,
      };
    });
    return api.put<BulkPriceUpdateResult>("/catalog/products/variants/prices", {
      items,
    });
  },
  emergencyTakedown(productId: string, body: { reason: string }) {
    return api.post<Product>(`/catalog/products/${productId}/takedown`, body);
  },
};
