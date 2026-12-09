import Swal from "sweetalert2";

const CUSTOM_CLASS = {
  popup: "aionn-swal-popup",
  title: "aionn-swal-title",
  htmlContainer: "aionn-swal-text",
  actions: "aionn-swal-actions",
  cancelButton: "aionn-swal-cancel",
};

export interface ConfirmActionOptions {
  title: string;
  text?: string;
  confirmButtonText: string;
  cancelButtonText: string;
  variant?: "danger" | "primary" | "success" | "warning";
  buttonSize?: "sm" | "admin";
}

function confirmButtonClass(
  variant: ConfirmActionOptions["variant"],
  buttonSize: ConfirmActionOptions["buttonSize"],
) {
  const size = buttonSize === "admin" ? " aionn-swal-admin" : "";
  if (variant === "danger")
    return `aionn-swal-confirm aionn-swal-danger${size}`;
  if (variant === "success")
    return `aionn-swal-confirm aionn-swal-success${size}`;
  if (variant === "warning")
    return `aionn-swal-confirm aionn-swal-warning${size}`;
  return `aionn-swal-confirm${size}`;
}

function cancelButtonClass(buttonSize: ConfirmActionOptions["buttonSize"]) {
  return buttonSize === "admin"
    ? "aionn-swal-cancel aionn-swal-admin"
    : "aionn-swal-cancel";
}

/**
 * Imperative confirmation for code paths that cannot render a React dialog
 * (event handlers, non-component modules). Mirrors shared/ConfirmDialog's
 * SweetAlert2 theme.
 */
export async function confirmWithSwal({
  title,
  text,
  confirmButtonText,
  cancelButtonText,
  variant = "danger",
  buttonSize = "sm",
}: ConfirmActionOptions): Promise<boolean> {
  const danger = variant === "danger";
  const result = await Swal.fire({
    title,
    text,
    icon: danger
      ? "warning"
      : variant === "success"
        ? "success"
        : variant === "warning"
          ? "warning"
          : "question",
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText,
    reverseButtons: true,
    focusCancel: danger,
    buttonsStyling: false,
    customClass: {
      ...CUSTOM_CLASS,
      cancelButton: cancelButtonClass(buttonSize),
      confirmButton: confirmButtonClass(variant, buttonSize),
    },
  });
  return result.isConfirmed;
}

export interface PromptActionOptions extends ConfirmActionOptions {
  input?: "text" | "textarea";
  inputPlaceholder?: string;
  /** Validation message shown while the input is empty. */
  requiredMessage?: string;
}

/**
 * Confirmation with a single text/textarea input. Returns the trimmed value, or
 * null when the user cancels.
 */
export async function promptWithSwal({
  title,
  text,
  confirmButtonText,
  cancelButtonText,
  variant = "primary",
  buttonSize = "sm",
  input = "textarea",
  inputPlaceholder,
  requiredMessage,
}: PromptActionOptions): Promise<string | null> {
  const danger = variant === "danger";
  const result = await Swal.fire({
    title,
    text,
    input,
    inputPlaceholder,
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText,
    reverseButtons: true,
    focusCancel: danger,
    buttonsStyling: false,
    inputValidator: (value) => {
      if (requiredMessage && (!value || !value.trim())) {
        return requiredMessage;
      }
      return null;
    },
    customClass: {
      ...CUSTOM_CLASS,
      cancelButton: cancelButtonClass(buttonSize),
      confirmButton: confirmButtonClass(variant, buttonSize),
    },
  });
  if (!result.isConfirmed) {
    return null;
  }
  return typeof result.value === "string" ? result.value.trim() : "";
}

export type AlertVariant = "success" | "error" | "warning" | "info";

/** Simple acknowledgement popup (no cancel button). */
export async function alertWithSwal({
  title,
  text,
  variant = "info",
  confirmButtonText = "OK",
}: {
  title: string;
  text?: string;
  variant?: AlertVariant;
  confirmButtonText?: string;
}): Promise<void> {
  const danger = variant === "error";
  await Swal.fire({
    title,
    text,
    icon: variant,
    confirmButtonText,
    buttonsStyling: false,
    customClass: {
      ...CUSTOM_CLASS,
      confirmButton: danger
        ? "aionn-swal-confirm aionn-swal-danger"
        : "aionn-swal-confirm",
    },
  });
}
