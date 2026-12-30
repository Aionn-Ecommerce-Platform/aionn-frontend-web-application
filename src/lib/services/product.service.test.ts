import { beforeEach, describe, expect, it, vi } from "vitest";
import api from "@/shared/api";
import type { Product } from "@/types";
import { productService } from "./product.service";

vi.mock("@/shared/api", () => ({
  default: {
    post: vi.fn(),
    put: vi.fn(),
  },
}));

function product(overrides: Partial<Product> = {}): Product {
  return {
    productId: "prod-1",
    name: "Test product",
    categoryIds: [],
    brandId: null,
    ...overrides,
  } as Product;
}

describe("productService.create", () => {
  beforeEach(() => vi.clearAllMocks());

  it("exposes the created product ID before classification sync succeeds", async () => {
    vi.mocked(api.post).mockResolvedValue(product());
    vi.mocked(api.put).mockRejectedValueOnce(
      new Error("category update failed"),
    );
    const onProductCreated = vi.fn();

    await expect(
      productService.create(
        {
          name: "Test product",
          categoryIds: ["cat-1"],
          brandId: null,
        },
        { onProductCreated },
      ),
    ).rejects.toThrow("category update failed");

    expect(api.post).toHaveBeenCalledWith("/catalog/products", {
      name: "Test product",
    });
    expect(onProductCreated).toHaveBeenCalledWith("prod-1");
    expect(api.put).toHaveBeenCalledWith(
      "/catalog/products/prod-1/categories",
      {
        categoryIds: ["cat-1"],
      },
    );
  });

  it("returns the fully classified product on success", async () => {
    vi.mocked(api.post).mockResolvedValue(product());
    vi.mocked(api.put)
      .mockResolvedValueOnce(product({ categoryIds: ["cat-1"] }))
      .mockResolvedValueOnce(
        product({ categoryIds: ["cat-1"], brandId: "brand-1" }),
      );
    const onProductCreated = vi.fn();

    const created = await productService.create(
      {
        name: "Test product",
        categoryIds: ["cat-1"],
        brandId: "brand-1",
      },
      { onProductCreated },
    );

    expect(onProductCreated).toHaveBeenCalledWith("prod-1");
    expect(created.categoryIds).toEqual(["cat-1"]);
    expect(created.brandId).toBe("brand-1");
  });
});
