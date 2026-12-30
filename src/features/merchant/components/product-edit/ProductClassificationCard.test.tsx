import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Brand } from "@/types";

const mocks = vi.hoisted(() => ({
  listBrands: vi.fn(),
  categoryTree: vi.fn(),
}));

vi.mock("@/hooks", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    locale: "en",
  }),
}));

vi.mock("@/lib/services", () => ({
  brandService: {
    list: mocks.listBrands,
  },
  categoryService: {
    tree: mocks.categoryTree,
  },
}));

import { ProductClassificationCard } from "./ProductClassificationCard";

function brand(brandId: string, name: string): Brand {
  return {
    brandId,
    name,
    logoUrl: null,
    description: null,
    status: "ACTIVE",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

function renderCard(
  props: Partial<React.ComponentProps<typeof ProductClassificationCard>> = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ProductClassificationCard
        categoryIds={[]}
        onCategoryIdsChange={vi.fn()}
        brandId=""
        onBrandIdChange={vi.fn()}
        {...props}
      />
    </QueryClientProvider>,
  );
}

describe("ProductClassificationCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.categoryTree.mockResolvedValue([]);
  });

  it("loads later active-brand pages and lets the seller select them", async () => {
    mocks.listBrands
      .mockResolvedValueOnce({
        content: [brand("brand-1", "Brand 1")],
        page: 0,
        size: 100,
        totalElements: 101,
        totalPages: 2,
      })
      .mockResolvedValueOnce({
        content: [brand("brand-101", "Brand 101")],
        page: 1,
        size: 100,
        totalElements: 101,
        totalPages: 2,
      });
    const onBrandIdChange = vi.fn();

    renderCard({ onBrandIdChange });

    await waitFor(() =>
      expect(mocks.listBrands).toHaveBeenCalledWith(1, 100, {
        status: "ACTIVE",
      }),
    );
    fireEvent.click(screen.getByText("merchant.productClassification.noBrand"));
    fireEvent.click(await screen.findByText("Brand 101"));

    expect(onBrandIdChange).toHaveBeenCalledWith("brand-101");
  });

  it("keeps the existing-brand fallback for an unlisted brand", async () => {
    mocks.listBrands.mockResolvedValue({
      content: [brand("brand-1", "Brand 1")],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });

    renderCard({ brandId: "existing-brand" });

    await waitFor(() =>
      expect(mocks.listBrands).toHaveBeenCalledWith(0, 100, {
        status: "ACTIVE",
      }),
    );
    expect(mocks.listBrands).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("existing-brand"));
    expect(screen.getAllByText("existing-brand").length).toBeGreaterThanOrEqual(
      1,
    );
  });
});
