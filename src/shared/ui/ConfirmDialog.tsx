"use client";

import {
  Dialog,
  DialogPanel,
  DialogTitle,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import { Fragment, useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";
import Swal from "sweetalert2";
import Button from "./Button";
import { useTranslation } from "@/hooks";

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: "danger" | "primary" | "success";
  buttonSize?: "sm" | "admin";
  loading?: boolean;
  children?: React.ReactNode;
}

const SWAL_CUSTOM_CLASS = {
  popup: "aionn-swal-popup",
  title: "aionn-swal-title",
  htmlContainer: "aionn-swal-text",
  actions: "aionn-swal-actions",
  cancelButton: "aionn-swal-cancel",
};

/**
 * Confirmation dialog.
 *
 * Simple confirmations use SweetAlert2 (same approach as cinehub-frontend).
 * Dialogs that render extra form fields through `children` stay on Headless UI,
 * because SweetAlert2 cannot own React form state safely.
 */
export default function ConfirmDialog(props: ConfirmDialogProps) {
  if (props.children) {
    return <HeadlessConfirmDialog {...props} />;
  }
  return <SwalConfirmDialog {...props} />;
}

function SwalConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  variant = "danger",
  buttonSize = "sm",
  loading,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const loadingRef = useRef(loading);
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  // Call sites pass fresh inline callbacks on every render; keep them in refs so
  // the SweetAlert2 instance is not recreated on unrelated parent renders.
  const onCloseRef = useRef(onClose);
  const onConfirmRef = useRef(onConfirm);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onConfirmRef.current = onConfirm;
  }, [onConfirm]);

  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);

  const waitsForLoading = loading !== undefined;

  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    const danger = variant === "danger";
    const success = variant === "success";
    const sizeClass = buttonSize === "admin" ? " aionn-swal-admin" : "";

    void Swal.fire({
      title,
      text: message,
      icon: danger ? "warning" : success ? "success" : "question",
      showCancelButton: true,
      confirmButtonText: confirmLabel ?? t("common.confirm"),
      cancelButtonText: t("common.cancel"),
      reverseButtons: true,
      focusCancel: danger,
      buttonsStyling: false,
      showLoaderOnConfirm: waitsForLoading,
      allowOutsideClick: () => !loadingRef.current,
      allowEscapeKey: () => !loadingRef.current,
      customClass: {
        ...SWAL_CUSTOM_CLASS,
        cancelButton: `aionn-swal-cancel${sizeClass}`,
        confirmButton: danger
          ? `aionn-swal-confirm aionn-swal-danger${sizeClass}`
          : success
            ? `aionn-swal-confirm aionn-swal-success${sizeClass}`
            : `aionn-swal-confirm${sizeClass}`,
      },
      preConfirm: () => {
        onConfirmRef.current();
        if (!waitsForLoading) {
          return true;
        }
        // Resolved by the loading effect: true closes, false keeps it open so
        // the user can retry after a failed request.
        return new Promise<boolean>((resolve) => {
          resolverRef.current = resolve;
        });
      },
    })
      .then((result) => {
        if (!active) return;
        const dismissed =
          result.dismiss === Swal.DismissReason.cancel ||
          result.dismiss === Swal.DismissReason.esc ||
          result.dismiss === Swal.DismissReason.backdrop;
        if (dismissed && !loadingRef.current) {
          onCloseRef.current();
        }
      })
      .catch(() => {
        // SweetAlert2 rejects on programmatic close; nothing to report.
      });

    return () => {
      active = false;
      resolverRef.current?.(true);
      resolverRef.current = null;
      Swal.close();
    };
    // Callbacks live in refs; only the dialog content and visibility matter here.
  }, [
    isOpen,
    title,
    message,
    confirmLabel,
    variant,
    t,
    waitsForLoading,
    buttonSize,
  ]);

  // When the request finishes, close on success or keep the dialog open on failure.
  useEffect(() => {
    if (loading) return;
    const resolver = resolverRef.current;
    if (!resolver) return;
    resolverRef.current = null;
    resolver(false);
  }, [loading]);

  useEffect(() => {
    const cancelButton = Swal.getCancelButton();
    if (!cancelButton) return;
    cancelButton.toggleAttribute("disabled", Boolean(loading));
  }, [loading]);

  return null;
}

function HeadlessConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  variant = "danger",
  buttonSize = "sm",
  loading = false,
  children,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  return (
    <Transition appear show={isOpen} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
        <TransitionChild
          as={Fragment}
          enter="ease-out duration-200"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-150"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" />
        </TransitionChild>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <TransitionChild
              as={Fragment}
              enter="ease-out duration-200"
              enterFrom="opacity-0"
              enterTo="opacity-100"
              leave="ease-in duration-150"
              leaveFrom="opacity-100"
              leaveTo="opacity-0"
            >
              <DialogPanel className="w-full max-w-sm transform overflow-hidden rounded-sm bg-white p-6 shadow-xl transition-all">
                <div className="flex items-start gap-4">
                  <div
                    className={`p-2 rounded-xs flex-shrink-0 ${
                      variant === "danger"
                        ? "bg-red-50"
                        : variant === "success"
                          ? "bg-emerald-50"
                          : "bg-blue-50"
                    }`}
                  >
                    <AlertTriangle
                      size={20}
                      className={
                        variant === "danger"
                          ? "text-red-600"
                          : variant === "success"
                            ? "text-emerald-600"
                            : "text-blue-600"
                      }
                    />
                  </div>
                  <div className="flex-1">
                    <DialogTitle className="text-base font-semibold text-gray-900">
                      {title}
                    </DialogTitle>
                    <p className="mt-2 text-sm text-gray-500">{message}</p>
                    {children}
                  </div>
                </div>

                <div className="mt-6 flex gap-3 justify-end">
                  <Button
                    variant="outline"
                    size={buttonSize === "admin" ? "admin" : "sm"}
                    onClick={onClose}
                    disabled={loading}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    variant={
                      variant === "danger"
                        ? "danger"
                        : variant === "success"
                          ? "success"
                          : "primary"
                    }
                    size={buttonSize === "admin" ? "admin" : "sm"}
                    onClick={onConfirm}
                    loading={loading}
                  >
                    {confirmLabel ?? t("common.confirm")}
                  </Button>
                </div>
              </DialogPanel>
            </TransitionChild>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
}
