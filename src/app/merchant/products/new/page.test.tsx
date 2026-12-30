import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  create: vi.fn(),
  defineVariant: vi.fn(),
  updateContent: vi.fn(),
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
  }),
  upload: {
    uploading: false,
    addMedia: vi.fn(),
    removeImage: vi.fn(),
    reorderImages: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("react-hot-toast", () => ({
  default: mocks.toast,
}));

vi.mock("@/hooks", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    locale: "en",
  }),
}));

vi.mock("@/components/auth/AuthGuard", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/lib/services", () => ({
  productService: {
    create: mocks.create,
    defineVariant: mocks.defineVariant,
    updateContent: mocks.updateContent,
  },
}));

vi.mock("@/shared/lib/errors", () => ({
  getErrorMessage: (err: unknown) =>
    err instanceof Error ? err.message : "request failed",
  getFieldErrors: () => ({}),
}));

vi.mock("@/features/merchant", () => ({
  useProductMediaUpload: () => mocks.upload,
  ProductImagesCard: () => null,
  VariantsCard: ({
    onDraft,
    onAdd,
  }: {
    onDraft: (draft: VariantDraft) => void;
    onAdd: () => Promise<boolean> | boolean;
  }) => (
    <div>
      <button
        type="button"
        onClick={() =>
          onDraft({
            attributes: [{ attribute: "color", value: "Red" }],
            price: "100",
            weightGram: "100",
            lengthCm: "",
            widthCm: "",
            heightCm: "",
          })
        }
      >
        fill-draft
      </button>
      <button type="button" onClick={() => void onAdd()}>
        add-variant
      </button>
    </div>
  ),
  ProductClassificationCard: ({
    categoryIds,
    onCategoryIdsChange,
    brandId,
    onBrandIdChange,
    allowClearBrand,
  }: {
    categoryIds: string[];
    onCategoryIdsChange: (next: string[]) => void;
    brandId: string;
    onBrandIdChange: (next: string) => void;
    allowClearBrand?: boolean;
  }) => (
    <div>
      <span data-testid="category-ids">{categoryIds.join(",")}</span>
      <span data-testid="brand-id">{brandId}</span>
      <span data-testid="allow-clear-brand">{String(allowClearBrand)}</span>
      <button type="button" onClick={() => onCategoryIdsChange(["cat-1"])}>
        set-category-1
      </button>
      <button type="button" onClick={() => onCategoryIdsChange(["cat-2"])}>
        set-category-2
      </button>
      <button type="button" onClick={() => onBrandIdChange("brand-b")}>
        select-brand-b
      </button>
    </div>
  ),
}));

import NewProductPage from "./page";

interface VariantDraft {
  attributes: { attribute: string; value: string }[];
  price: string;
  weightGram: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
}

async function waitForSubmitReady() {
  await waitFor(() =>
    expect(
      screen.getByRole("button", {
        name: "merchant.productNew.createProduct",
      }),
    ).toBeEnabled(),
  );
}

function fillForm() {
  fireEvent.change(screen.getByLabelText("merchant.productNew.productName"), {
    target: { value: "Test product" },
  });
  fireEvent.click(screen.getByText("fill-draft"));
  fireEvent.click(screen.getByText("add-variant"));
}

describe("NewProductPage retry handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.upload.uploading = false;
  });

  it("persists changed categories on retry after content already saved", async () => {
    mocks.create.mockResolvedValue({ productId: "prod-1", brandId: null });
    mocks.defineVariant
      .mockRejectedValueOnce(new Error("variant failed"))
      .mockResolvedValue({});
    mocks.updateContent.mockResolvedValue({ productId: "prod-1" });

    render(<NewProductPage />);
    fillForm();
    fireEvent.click(screen.getByText("set-category-1"));
    fireEvent.click(
      screen.getByRole("button", {
        name: "merchant.productNew.createProduct",
      }),
    );

    await waitFor(() =>
      expect(mocks.updateContent).toHaveBeenCalledWith(
        "prod-1",
        expect.objectContaining({ categoryIds: ["cat-1"] }),
      ),
    );
    await waitForSubmitReady();
    expect(mocks.push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("set-category-2"));
    expect(screen.getByTestId("category-ids")).toHaveTextContent("cat-2");
    fireEvent.click(
      screen.getByRole("button", {
        name: "merchant.productNew.createProduct",
      }),
    );

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("/merchant/products/prod-1/edit"),
    );
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.defineVariant).toHaveBeenCalledTimes(2);
    expect(mocks.updateContent).toHaveBeenCalledTimes(2);
    expect(mocks.updateContent).toHaveBeenLastCalledWith(
      "prod-1",
      expect.objectContaining({ categoryIds: ["cat-2"] }),
    );
  });

  it("disables brand clearing once a brand has been persisted", async () => {
    mocks.create.mockResolvedValue({ productId: "prod-2", brandId: "brand-b" });
    mocks.defineVariant.mockResolvedValue({});
    mocks.updateContent
      .mockRejectedValueOnce(new Error("content failed"))
      .mockResolvedValue({ productId: "prod-2", brandId: "brand-b" });

    render(<NewProductPage />);
    fillForm();
    fireEvent.click(screen.getByText("set-category-1"));
    fireEvent.click(screen.getByText("select-brand-b"));
    expect(screen.getByTestId("allow-clear-brand")).toHaveTextContent("true");
    fireEvent.click(
      screen.getByRole("button", {
        name: "merchant.productNew.createProduct",
      }),
    );

    await waitFor(() => expect(mocks.updateContent).toHaveBeenCalledTimes(1));
    await waitForSubmitReady();
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.getByTestId("allow-clear-brand")).toHaveTextContent("false");

    fireEvent.click(
      screen.getByRole("button", {
        name: "merchant.productNew.createProduct",
      }),
    );
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("/merchant/products/prod-2/edit"),
    );
    expect(screen.getByTestId("allow-clear-brand")).toHaveTextContent("false");
  });

  it("retries against the created product when classification fails", async () => {
    mocks.create.mockImplementation(
      async (
        _body: unknown,
        options?: { onProductCreated?: (productId: string) => void },
      ) => {
        options?.onProductCreated?.("prod-3");
        throw new Error("classification failed");
      },
    );
    mocks.defineVariant.mockResolvedValue({});
    mocks.updateContent.mockResolvedValue({ productId: "prod-3" });

    render(<NewProductPage />);
    fillForm();
    fireEvent.click(screen.getByText("set-category-1"));
    fireEvent.click(
      screen.getByRole("button", {
        name: "merchant.productNew.createProduct",
      }),
    );

    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    await waitForSubmitReady();
    expect(mocks.push).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", {
        name: "merchant.productNew.createProduct",
      }),
    );

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("/merchant/products/prod-3/edit"),
    );
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.defineVariant).toHaveBeenCalledWith(
      "prod-3",
      expect.objectContaining({ price: 100 }),
    );
    expect(mocks.updateContent).toHaveBeenCalledWith(
      "prod-3",
      expect.objectContaining({ categoryIds: ["cat-1"] }),
    );
  });
});
