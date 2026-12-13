"use client";

import { useState } from "react";
import {
  Banknote,
  Check,
  ChevronDown,
  CreditCard,
  Loader2,
  PlusCircle,
} from "lucide-react";
import { Button } from "@/shared/ui";
import { StripeCardSetupModal } from "@/components/payment/StripeCardSetupModal";
import type { StripeSetupIntent } from "@/lib/services";
import type { PaymentMethod } from "@/types";
import { paymentMethodLabel } from "./CheckoutOptions";

type T = (key: string, values?: Record<string, string | number>) => string;

interface Props {
  locale: "vi" | "en";
  loading: boolean;
  vnpay: boolean;
  method?: PaymentMethod | null;
  modalOpen: boolean;
  saving: boolean;
  option: string;
  methods: PaymentMethod[];
  stripeOpen: boolean;
  setup: StripeSetupIntent | null;
  preparing: boolean;
  completing: boolean;
  onModal: (open: boolean) => void;
  onSelect: (option: string) => void;
  onOpenStripe: () => void;
  onCloseStripe: () => void;
  onCompleteStripe: (id: string) => void;
  t: T;
}

function RadioDot({ checked }: { checked: boolean }) {
  return (
    <span
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
        checked ? "border-brand" : "border-gray-300"
      }`}
    >
      {checked && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
    </span>
  );
}

export default function CheckoutPaymentPanel(props: Props) {
  const {
    locale,
    loading: loadingPm,
    option: effectivePaymentOption,
    methods: usablePaymentMethods,
    saving: savingPaymentPreference,
    stripeOpen: stripeCardModalOpen,
    setup: stripeSetupIntent,
    preparing,
    completing,
    onSelect: handlePaymentSelection,
    onOpenStripe: openStripeCardModal,
    onCloseStripe,
    onCompleteStripe,
    t,
  } = props;

  const [stripeExpanded, setStripeExpanded] = useState(false);
  const stripeSelected =
    effectivePaymentOption !== "COD" && effectivePaymentOption !== "VNPAY";
  const showStripeOptions = stripeExpanded || stripeSelected;

  const selectStripe = () => {
    setStripeExpanded(true);
    if (
      !stripeSelected &&
      !savingPaymentPreference &&
      usablePaymentMethods.length > 0
    ) {
      const firstMethod = usablePaymentMethods[0];
      if (firstMethod) {
        handlePaymentSelection(firstMethod.methodId);
      }
    }
  };

  const chooseSimpleOption = (option: string) => {
    setStripeExpanded(false);
    handlePaymentSelection(option);
  };

  return (
    <>
      <div className="bg-white rounded-2xl border border-gray-400 shadow-sm p-6">
        <h2 className="flex items-center gap-2.5 text-base font-semibold text-gray-900">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-brand">
            <CreditCard size={16} />
          </span>
          {locale === "vi" ? t("checkout.paymentMethod") : "Payment method"}
        </h2>

        {loadingPm ? (
          <div className="flex justify-center py-5">
            <Loader2 className="animate-spin text-brand" size={20} />
          </div>
        ) : (
          <div
            role="radiogroup"
            aria-label={t("checkout.paymentMethod")}
            className="mt-4 space-y-3"
          >
            <button
              type="button"
              role="radio"
              aria-checked={effectivePaymentOption === "COD"}
              onClick={() => chooseSimpleOption("COD")}
              disabled={savingPaymentPreference}
              className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left text-sm transition-all disabled:opacity-50 ${
                effectivePaymentOption === "COD"
                  ? "border-brand bg-brand/5 font-semibold text-brand"
                  : "border-gray-300 bg-white text-gray-700 hover:border-brand/50 hover:bg-gray-50"
              }`}
            >
              <RadioDot checked={effectivePaymentOption === "COD"} />
              <Banknote size={18} className="shrink-0" />
              <span className="flex-1">
                {locale === "vi"
                  ? t("checkout.cod")
                  : "Cash on delivery"}
              </span>
              {effectivePaymentOption === "COD" && (
                <Check size={16} className="shrink-0 text-brand" />
              )}
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={effectivePaymentOption === "VNPAY"}
              onClick={() => chooseSimpleOption("VNPAY")}
              disabled={savingPaymentPreference}
              className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left text-sm transition-all disabled:opacity-50 ${
                effectivePaymentOption === "VNPAY"
                  ? "border-brand bg-brand/5 font-semibold text-brand"
                  : "border-gray-300 bg-white text-gray-700 hover:border-brand/50 hover:bg-gray-50"
              }`}
            >
              <RadioDot checked={effectivePaymentOption === "VNPAY"} />
              <CreditCard size={18} className="shrink-0" />
              <span className="flex-1">VNPay</span>
              {effectivePaymentOption === "VNPAY" && (
                <Check size={16} className="shrink-0 text-brand" />
              )}
            </button>

            <div
              className={`overflow-hidden rounded-xl border transition-all ${
                stripeSelected
                  ? "border-brand bg-brand/5"
                  : "border-gray-300 bg-white"
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={stripeSelected}
                onClick={selectStripe}
                disabled={savingPaymentPreference}
                className={`flex w-full items-center gap-3 p-4 text-left text-sm transition-colors disabled:opacity-50 ${
                  stripeSelected
                    ? "font-semibold text-brand"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                <RadioDot checked={stripeSelected} />
                <CreditCard size={18} className="shrink-0" />
                <span className="flex-1">
                  {t("checkout.stripeOption")}
                </span>
                <ChevronDown
                  size={16}
                  className={`shrink-0 text-gray-400 transition-transform ${
                    showStripeOptions ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showStripeOptions && (
                <div className="space-y-2 border-t border-gray-200 px-4 pb-4 pt-3">
                  {usablePaymentMethods.length === 0 ? (
                    <p className="text-xs text-gray-500">
                      {t("checkout.noSavedCards")}
                    </p>
                  ) : (
                    usablePaymentMethods.map((method) => {
                      const checked =
                        effectivePaymentOption === method.methodId;
                      return (
                        <button
                          key={method.methodId}
                          type="button"
                          role="radio"
                          aria-checked={checked}
                          onClick={() =>
                            handlePaymentSelection(method.methodId)
                          }
                          disabled={savingPaymentPreference}
                          className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors disabled:opacity-50 ${
                            checked
                              ? "border-brand bg-white font-semibold text-brand"
                              : "border-gray-200 bg-white text-gray-700 hover:border-brand/40"
                          }`}
                        >
                          <RadioDot checked={checked} />
                          <CreditCard
                            size={16}
                            className="shrink-0 text-gray-400"
                          />
                          <span className="flex-1 truncate">
                            {paymentMethodLabel(method)}
                          </span>
                          {checked && (
                            <Check size={15} className="shrink-0 text-brand" />
                          )}
                        </button>
                      );
                    })
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    onClick={openStripeCardModal}
                    loading={preparing}
                    className="mt-1 inline-flex h-10 rounded-lg border-dashed border-gray-400 px-3 text-xs font-semibold text-gray-700 hover:border-brand hover:text-brand"
                  >
                    <PlusCircle size={15} className="mr-1.5" />
                    {t("checkout.addStripeCard")}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <StripeCardSetupModal
        isOpen={stripeCardModalOpen}
        setupIntent={stripeSetupIntent}
        preparing={preparing}
        completing={completing}
        onClose={() => {
          if (!completing) onCloseStripe();
        }}
        onComplete={(setupIntentId) => onCompleteStripe(setupIntentId)}
      />
    </>
  );
}
