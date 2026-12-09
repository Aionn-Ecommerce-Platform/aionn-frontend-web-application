import type { PageResult } from "./common";

export type ProductStatus =
  | "DRAFT"
  | "PENDING_REVIEW"
  | "PUBLISHED"
  | "HIDDEN"
  | "DELETED"
  | "TAKEN_DOWN"
  | "REJECTED";

export interface ProductVariant {
  skuId: string;
  attributeValues: Record<string, string>;
  price: number;
  originalPrice?: number;
  currency: string;
  /** Weight is required to publish. */
  weightGram?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
}

interface FlashSaleSkuOffer {
  skuId: string;
  salePrice: number;
  currency: string;
  saleStock: number;
  soldCount: number;
}

export interface FlashSaleInfo {
  campaignId: string;
  endAt: string;
  salePrice: number;
  currency: string;
  saleStock: number;
  soldCount: number;
  skuOffers: FlashSaleSkuOffer[];
}

interface ActiveFlashSaleItem {
  registrationId: string;
  productId: string;
  skuId: string;
  merchantId: string;
  salePrice: number;
  currency: string;
  saleStock: number;
  soldCount: number;
}

export interface ActiveFlashSale {
  campaignId: string;
  name: string;
  startDate: string;
  endDate: string;
  items: ActiveFlashSaleItem[];
  page: number;
  size: number;
  totalItems: number;
  totalSold: number;
  totalStock: number;
  minSalePrice: number;
  maxSalePrice: number;
}

export interface Product {
  productId: string;
  merchantId: string;
  name: string;
  slug?: string | null;
  brandId: string | null;
  categoryIds: string[];
  imageList: string[];
  tags: string[];
  attributes: Record<string, string>;
  variants: ProductVariant[];
  description?: string | null;
  status: ProductStatus;
  createdAt: string;
  updatedAt: string;
  rating?: number;
  reviewCount?: number;
  soldCount?: number;
  isBestSeller?: boolean;
  flashSale?: FlashSaleInfo | null;
  provinceCode?: string | null;
  provinceName?: string | null;
}

export interface Category {
  categoryId: string;
  parentId: string | null;
  name: string;
  slug: string;
  iconUrl: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  translations?: Record<string, string> | null;
}

export interface CategoryTreeNode {
  category: Category;
  children: CategoryTreeNode[];
}

export type MerchantStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "CLOSED";

export interface Merchant {
  merchantId: string;
  ownerId: string;
  name: string;
  logoUrl: string | null;
  description: string | null;
  provinceCode: string | null;
  provinceName: string | null;
  businessType?: string | null;
  taxCode?: string | null;
  pickupAddress?: string | null;
  contactPhone?: string | null;
  sellerTermsAcceptedAt?: string | null;
  status: MerchantStatus;
  stripeAccountId?: string | null;
  stripeChargesEnabled?: boolean;
  stripePayoutsEnabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MerchantStorefrontStats {
  reviewCount: number;
  averageRating: number;
  productCount: number;
  followerCount: number;
  joinedAt: string | null;
  conversations: number;
  respondedConversations: number;
  medianFirstResponseSeconds: number | null;
  responseRatePercent: number;
  responseTimeBucket:
    | "MINUTES"
    | "HOUR"
    | "HOURS"
    | "DAYS"
    | "WEEKS"
    | "UNKNOWN";
  following: boolean;
}

export interface Brand {
  brandId: string;
  name: string;
  logoUrl: string | null;
  description: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttributeTemplate {
  templateId: string;
  categoryId: string;
  attributes: Record<string, boolean>;
  translations?: Record<string, Record<string, string>> | null;
  createdAt: string;
  updatedAt: string;
}

interface ProductSearchFacets {
  brands: Record<string, number>;
  categories: Record<string, number>;
  attributes: Record<string, Record<string, number>>;
  priceRange: { min: number | null; max: number | null } | null;
}

export interface ProductSearchResult {
  page: PageResult<Product>;
  facets: ProductSearchFacets;
}

export type ProductSort =
  | "RELEVANCE"
  | "NEWEST"
  | "PRICE_ASC"
  | "PRICE_DESC"
  | "BEST_SELLER";

export interface ProductSearchParams {
  q?: string;
  merchantId?: string;
  status?: ProductStatus;
  categoryIds?: string[];
  brandIds?: string[];
  priceMin?: number;
  priceMax?: number;

  attributes?: Record<string, string[]>;
  sort?: ProductSort;
  page?: number;
  size?: number;
  ratingMin?: number;
  onSale?: boolean;
  shipping?: string[];

  provinceCodes?: string[];
}
