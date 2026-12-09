import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fire = vi.fn();
const close = vi.fn();
const getCancelButton = vi.fn();

vi.mock("sweetalert2", () => ({
  default: {
    fire: (...args: unknown[]) => fire(...args),
    close: () => close(),
    getCancelButton: () => getCancelButton(),
    DismissReason: { cancel: "cancel", esc: "esc", backdrop: "backdrop" },
  },
}));

vi.mock("@/hooks", () => ({
  useTranslation: () => ({ t: (key: string) => key, locale: "vi" }),
}));

import ConfirmDialog from "./ConfirmDialog";

describe("ConfirmDialog", () => {
  beforeEach(() => {
    fire.mockReset();
    close.mockReset();
    getCancelButton.mockReset();
    getCancelButton.mockReturnValue(null);
  });

  it("does not open SweetAlert2 when closed", () => {
    render(
      <ConfirmDialog
        isOpen={false}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Title"
        message="Message"
      />,
    );

    expect(fire).not.toHaveBeenCalled();
  });

  it("opens a danger confirmation and invokes onConfirm", async () => {
    type SwalOptions = {
      title?: string;
      icon?: string;
      showCancelButton?: boolean;
      customClass?: { confirmButton?: string };
      preConfirm?: () => unknown;
    };
    let options: SwalOptions = {};
    fire.mockImplementation((values: SwalOptions) => {
      options = values;
      return Promise.resolve({ isConfirmed: true });
    });
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        isOpen
        onClose={vi.fn()}
        onConfirm={onConfirm}
        title="Delete?"
        message="This cannot be undone"
        confirmLabel="Delete"
      />,
    );

    await waitFor(() => expect(fire).toHaveBeenCalledTimes(1));
    expect(options.title).toBe("Delete?");
    expect(options.icon).toBe("warning");
    expect(options.showCancelButton).toBe(true);
    expect(options.customClass?.confirmButton).toContain("aionn-swal-danger");

    options.preConfirm?.();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when the user cancels", async () => {
    fire.mockResolvedValue({ isConfirmed: false, dismiss: "cancel" });
    const onClose = vi.fn();

    render(
      <ConfirmDialog
        isOpen
        onClose={onClose}
        onConfirm={vi.fn()}
        title="Title"
        message="Message"
      />,
    );

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("keeps complex dialogs with children on Headless UI", () => {
    const { getByText } = render(
      <ConfirmDialog
        isOpen
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Cancellation reason"
        message="Tell us why"
      >
        <input aria-label="reason" />
      </ConfirmDialog>,
    );

    expect(getByText("Cancellation reason")).toBeInTheDocument();
    expect(fire).not.toHaveBeenCalled();
  });
});
