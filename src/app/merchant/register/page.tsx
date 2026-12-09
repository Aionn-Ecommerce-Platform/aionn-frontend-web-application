"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Store,
  CheckCircle,
  ArrowRight,
  Sparkles,
  MessageSquare,
  BarChart3,
  Ticket,
  Info,
  Rocket,
  ChevronLeft,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { Button, Input, Select, Textarea } from "@/shared/ui";
import AuthGuard from "@/components/auth/AuthGuard";
import {
  authService,
  geographyService,
  kycService,
  merchantService,
} from "@/lib/services";
import type {
  MerchantBusinessType,
  RegisterMerchantInput,
} from "@/lib/services";
import { getErrorMessage, getFieldErrors } from "@/shared/lib/errors";
import { cleanProvinceName } from "@/shared/lib/address-utils";
import { useAuthStore } from "@/stores/auth.store";
import { useTranslation } from "@/hooks";

const BENEFITS = [
  {
    icon: Sparkles,
    title: "merchant.register.benefitAiTitle",
    description: "merchant.register.benefitAiDesc",
  },
  {
    icon: MessageSquare,
    title: "merchant.register.benefitChatTitle",
    description: "merchant.register.benefitChatDesc",
  },
  {
    icon: BarChart3,
    title: "merchant.register.benefitAnalyticsTitle",
    description: "merchant.register.benefitAnalyticsDesc",
  },
  {
    icon: Ticket,
    title: "merchant.register.benefitMarketingTitle",
    description: "merchant.register.benefitMarketingDesc",
  },
];

const STEPS = [
  {
    title: "merchant.register.step1Title",
    description: "merchant.register.step1Desc",
  },
  {
    title: "merchant.register.step2Title",
    description: "merchant.register.step2Desc",
  },
  {
    title: "merchant.register.step3Title",
    description: "merchant.register.step3Desc",
  },
];

const BUSINESS_TYPES: MerchantBusinessType[] = [
  "INDIVIDUAL",
  "HOUSEHOLD",
  "COMPANY",
];

function MerchantRegisterInner() {
  const router = useRouter();
  const { t, locale } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState<RegisterMerchantInput>(() => ({
    name: "",
    description: "",
    provinceCode: "",
    businessType: "INDIVIDUAL",
    taxCode: "",
    pickupAddress: "",
    contactPhone: user?.phone ?? "",
    acceptSellerTerms: false,
  }));

  const { data: provinces = [] } = useQuery({
    queryKey: ["geography", "provinces", "VN"],
    queryFn: () => geographyService.listProvinces("VN"),
    staleTime: 60 * 60_000,
  });
  const { data: kycProfiles = [] } = useQuery({
    queryKey: ["kyc", "mine", "merchant-register"],
    queryFn: () => kycService.list(),
    enabled: Boolean(user),
  });
  const kycStatus = kycProfiles[0]?.status ?? "NONE";

  const provinceOptions = provinces.map((province) => ({
    value: province.code,
    label: cleanProvinceName(
      locale === "en" && province.nameEn ? province.nameEn : province.name,
    ),
  }));

  const businessTypeOptions = BUSINESS_TYPES.map((value) => ({
    value,
    label: t(`merchant.register.businessTypeOptions.${value}`),
  }));

  useEffect(() => {
    if (success) {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }
  }, [success]);

  function validateStep(current: number) {
    const errors: Record<string, string> = {};
    if (current === 0) {
      if (form.name.trim().length < 3) {
        errors.name = t("merchant.register.shopNameRequired");
      }
      if (!form.provinceCode) {
        errors.provinceCode = t("merchant.register.provinceRequired");
      }
      if (!form.pickupAddress.trim()) {
        errors.pickupAddress = t("merchant.register.pickupAddressRequired");
      }
    }
    if (current === 1) {
      if (!/^\+?\d{8,15}$/.test(form.contactPhone.trim())) {
        errors.contactPhone = t("merchant.register.contactPhoneInvalid");
      }
      if (form.businessType !== "INDIVIDUAL" && !form.taxCode?.trim()) {
        errors.taxCode = t("merchant.register.taxCodeRequired");
      }
    }
    if (current === 2 && !form.acceptSellerTerms) {
      errors.acceptSellerTerms = t("merchant.register.termsRequired");
    }
    return errors;
  }

  function goNext() {
    const errors = validateStep(step);
    setFieldErrors(errors);
    if (Object.keys(errors).length === 0) {
      setStep((current) => Math.min(2, current + 1));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (step < 2) {
      goNext();
      return;
    }
    const errors = {
      ...validateStep(0),
      ...validateStep(1),
      ...validateStep(2),
    };
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setLoading(true);
    try {
      await merchantService.register({
        ...form,
        name: form.name.trim(),
        description: form.description?.trim() || undefined,
        pickupAddress: form.pickupAddress.trim(),
        contactPhone: form.contactPhone.trim(),
        taxCode: form.taxCode?.trim() || undefined,
      });
      // The backend grants MERCHANT during registration; rotate the access
      // token and refresh the profile so the console opens with the new role.
      try {
        const tokens = await authService.refresh();
        useAuthStore.getState().setTokens(tokens);
        await useAuthStore.getState().refreshProfile();
      } catch {
        // Registration succeeded; the role will still appear after the next
        // token refresh even if this optimistic refresh fails.
      }
      setSuccess(true);
      toast.success(t("common.success"));
    } catch (err) {
      setFieldErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err, t("common.error")));
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-gray-400 p-8 sm:p-12 shadow-xs text-center">
          <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle size={40} className="text-emerald-600" />
          </div>
          <h1 className="text-3xl font-extrabold text-gray-950 mb-3">
            {t("merchant.register.successTitle")}
          </h1>
          <p className="text-gray-600 mb-8 leading-relaxed">
            {t("merchant.register.successDesc").replace("{name}", form.name)}
          </p>
          <Button
            size="lg"
            className="w-full bg-brand hover:bg-brand-strong text-white font-bold py-3.5 rounded-xl shadow-xs"
            onClick={() => router.push("/merchant/dashboard")}
          >
            {t("merchant.register.successButton")}
            <ArrowRight size={18} className="ml-2" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-8 lg:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl border border-purple-800/60 bg-gradient-to-br from-purple-900 via-indigo-950 to-purple-950 p-6 sm:p-10 text-white shadow-xl shadow-purple-950/20">
          <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-purple-600/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 right-10 h-56 w-56 rounded-full bg-fuchsia-600/20 blur-3xl" />
          <Rocket className="pointer-events-none absolute -right-8 -top-8 h-56 w-56 text-white/5" />

          <div className="relative z-10 max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-white/10 px-3 py-1 text-xs font-bold text-amber-300">
              <Store size={14} />
              {t("merchant.register.heroBadge")}
            </span>
            <h1 className="mt-5 text-3xl sm:text-5xl font-black tracking-tight leading-tight">
              {t("merchant.register.title")}
            </h1>
            <p className="mt-4 text-sm sm:text-base text-purple-100/90 leading-relaxed">
              {t("merchant.register.subtitle")}
            </p>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-2xl font-black text-amber-300">
                  {t("merchant.register.statFee")}
                </p>
                <p className="mt-1 text-xs font-semibold text-purple-100/80">
                  {t("merchant.register.statFeeDesc")}
                </p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-2xl font-black text-amber-300">
                  {t("merchant.register.statCommission")}
                </p>
                <p className="mt-1 text-xs font-semibold text-purple-100/80">
                  {t("merchant.register.statCommissionDesc")}
                </p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-2xl font-black text-amber-300">
                  {t("merchant.register.statBuyers")}
                </p>
                <p className="mt-1 text-xs font-semibold text-purple-100/80">
                  {t("merchant.register.statBuyersDesc")}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-7">
            <div className="bg-white rounded-2xl border border-gray-400 p-6 sm:p-8 shadow-xs">
              <div className="flex items-center gap-3 border-b border-gray-200 pb-5">
                <div className="w-11 h-11 rounded-xl text-brand flex items-center justify-center shrink-0">
                  <Store size={22} />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-gray-950">
                    {t("merchant.register.submit")}
                  </h2>
                  <p className="mt-1 text-xs font-medium text-gray-500">
                    {t("merchant.register.stepOf", {
                      current: step + 1,
                      total: 3,
                    })}
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2">
                {[0, 1, 2].map((index) => (
                  <div
                    key={index}
                    className={`rounded-lg border px-3 py-2 text-center text-xs font-semibold ${
                      index === step
                        ? "border-brand bg-brand/5 text-brand"
                        : index < step
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-gray-300 bg-white text-gray-400"
                    }`}
                  >
                    {t(`merchant.register.stepLabels.${index}`)}
                  </div>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                {step === 0 && (
                  <>
                    <Input
                      id="shopName"
                      label={t("merchant.register.shopName")}
                      placeholder={t("merchant.register.shopNamePlaceholder")}
                      value={form.name}
                      onChange={(event) =>
                        setForm({ ...form, name: event.target.value })
                      }
                      error={fieldErrors.name}
                      required
                      maxLength={150}
                      className="rounded-xl border-gray-400 focus:border-brand focus:ring-4 focus:ring-brand/10 focus:outline-none transition-all py-3 font-medium"
                    />
                    <Textarea
                      label={t("merchant.register.description")}
                      placeholder={t("merchant.register.descriptionPlaceholder")}
                      value={form.description}
                      onChange={(event) =>
                        setForm({ ...form, description: event.target.value })
                      }
                      rows={3}
                    />
                    <Select
                      label={t("merchant.register.province")}
                      value={form.provinceCode}
                      onChange={(value) =>
                        setForm({ ...form, provinceCode: value })
                      }
                      options={provinceOptions}
                      placeholder={t("merchant.register.provincePlaceholder")}
                      error={fieldErrors.provinceCode}
                      required
                    />
                    <Textarea
                      label={t("merchant.register.pickupAddress")}
                      placeholder={t(
                        "merchant.register.pickupAddressPlaceholder",
                      )}
                      value={form.pickupAddress}
                      onChange={(event) =>
                        setForm({ ...form, pickupAddress: event.target.value })
                      }
                      error={fieldErrors.pickupAddress}
                      rows={3}
                      required
                    />
                  </>
                )}

                {step === 1 && (
                  <>
                    <Select
                      label={t("merchant.register.businessType")}
                      value={form.businessType}
                      onChange={(value) =>
                        setForm({
                          ...form,
                          businessType: value as MerchantBusinessType,
                        })
                      }
                      options={businessTypeOptions}
                      required
                    />
                    {form.businessType !== "INDIVIDUAL" && (
                      <Input
                        label={t("merchant.register.taxCode")}
                        placeholder={t("merchant.register.taxCodePlaceholder")}
                        value={form.taxCode}
                        onChange={(event) =>
                          setForm({ ...form, taxCode: event.target.value })
                        }
                        error={fieldErrors.taxCode}
                        maxLength={50}
                        required
                      />
                    )}
                    <Input
                      label={t("merchant.register.contactPhone")}
                      placeholder={t("merchant.register.contactPhonePlaceholder")}
                      value={form.contactPhone}
                      onChange={(event) =>
                        setForm({ ...form, contactPhone: event.target.value })
                      }
                      error={fieldErrors.contactPhone}
                      maxLength={30}
                      required
                    />
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                      <p className="flex items-center gap-2 font-bold">
                        <Info size={16} />
                        {t("merchant.register.businessNoteTitle")}
                      </p>
                      <p className="mt-1.5 leading-relaxed">
                        {t("merchant.register.businessNote")}
                      </p>
                    </div>
                  </>
                )}

                {step === 2 && (
                  <>
                    <div className="space-y-3 rounded-xl border border-gray-300 bg-gray-50/60 p-4 text-sm">
                      <div className="flex items-start justify-between gap-4">
                        <span className="text-gray-500">
                          {t("merchant.register.reviewShopName")}
                        </span>
                        <span className="text-right font-semibold text-gray-950">
                          {form.name}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-4">
                        <span className="text-gray-500">
                          {t("merchant.register.reviewProvince")}
                        </span>
                        <span className="text-right font-semibold text-gray-950">
                          {provinceOptions.find(
                            (option) => option.value === form.provinceCode,
                          )?.label ?? "—"}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-4">
                        <span className="text-gray-500">
                          {t("merchant.register.reviewBusinessType")}
                        </span>
                        <span className="text-right font-semibold text-gray-950">
                          {t(
                            `merchant.register.businessTypeOptions.${form.businessType}`,
                          )}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-4">
                        <span className="text-gray-500">
                          {t("merchant.register.reviewPhone")}
                        </span>
                        <span className="text-right font-semibold text-gray-950">
                          {form.contactPhone}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-4">
                        <span className="text-gray-500">
                          {t("merchant.register.reviewPickupAddress")}
                        </span>
                        <span className="max-w-[60%] text-right font-semibold text-gray-950">
                          {form.pickupAddress}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-gray-300 bg-white p-4">
                      <div className="flex items-start gap-3">
                        {kycStatus === "APPROVED" ? (
                          <ShieldCheck
                            size={22}
                            className="shrink-0 text-emerald-600"
                          />
                        ) : (
                          <AlertCircle
                            size={22}
                            className="shrink-0 text-amber-500"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-gray-950">
                            {t("merchant.register.kycTitle")}
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            {t("merchant.register.kycDescription")}
                          </p>
                          <p className="mt-2 text-xs font-semibold text-gray-700">
                            {t("merchant.register.kycCurrentStatus", {
                              status: t(
                                `merchant.register.kycStatus.${kycStatus}`,
                              ),
                            })}
                          </p>
                        </div>
                        <Link
                          href="/account/kyc"
                          className="shrink-0 text-xs font-semibold text-brand hover:underline"
                        >
                          {kycStatus === "APPROVED"
                            ? t("merchant.register.kycView")
                            : t("merchant.register.kycComplete")}
                        </Link>
                      </div>
                    </div>

                    <div className="rounded-xl border border-brand/20 bg-brand/5 p-4 text-xs text-gray-600">
                      <p className="flex items-center gap-2 font-bold text-brand">
                        <Info size={16} />
                        {t("merchant.register.payoutTitle")}
                      </p>
                      <p className="mt-1.5 leading-relaxed">
                        {t("merchant.register.payoutNote")}
                      </p>
                    </div>

                    <label className="flex items-start gap-2.5 text-xs text-gray-600">
                      <input
                        type="checkbox"
                        checked={form.acceptSellerTerms}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            acceptSellerTerms: event.target.checked,
                          })
                        }
                        className="mt-0.5 h-4 w-4 rounded border-gray-400 accent-brand"
                      />
                      <span>
                        {t("merchant.register.termsAgreePrefix")}{" "}
                        <Link
                          href="/terms"
                          className="font-semibold text-brand hover:underline"
                        >
                          {t("merchant.register.termsLink")}
                        </Link>
                      </span>
                    </label>
                    {fieldErrors.acceptSellerTerms && (
                      <p className="text-xs font-medium text-red-500">
                        {fieldErrors.acceptSellerTerms}
                      </p>
                    )}
                  </>
                )}

                <div className="flex gap-3 pt-1">
                  {step > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setStep((current) => current - 1)}
                    >
                      <ChevronLeft size={16} className="mr-1" />
                      {t("merchant.register.back")}
                    </Button>
                  )}
                  {step < 2 ? (
                    <Button
                      type="button"
                      onClick={goNext}
                      className="flex-1 bg-brand hover:bg-brand-strong text-white font-bold py-3.5 rounded-xl shadow-xs transition-all"
                      size="lg"
                    >
                      {t("merchant.register.next")}
                      <ArrowRight size={16} className="ml-2" />
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      className="flex-1 bg-brand hover:bg-brand-strong text-white font-bold py-3.5 rounded-xl shadow-xs transition-all"
                      size="lg"
                      loading={loading}
                    >
                      {t("merchant.register.submit")}
                    </Button>
                  )}
                </div>
              </form>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-2xl border border-gray-400 p-6 shadow-xs">
              <h2 className="text-lg font-bold text-gray-950">
                {t("merchant.register.benefitTitle")}
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {BENEFITS.map((benefit) => {
                  const Icon = benefit.icon;
                  return (
                    <div
                      key={benefit.title}
                      className="rounded-xl border border-gray-400 bg-white p-4"
                    >
                      <div className="w-9 h-9 rounded-lg text-brand flex items-center justify-center">
                        <Icon size={18} />
                      </div>
                      <h3 className="mt-3 text-sm font-bold text-gray-950">
                        {t(benefit.title)}
                      </h3>
                      <p className="mt-1 text-xs text-gray-500 leading-relaxed">
                        {t(benefit.description)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-400 p-6 shadow-xs">
              <h2 className="text-lg font-bold text-gray-950">
                {t("merchant.register.stepTitle")}
              </h2>
              <ol className="mt-5 space-y-4">
                {STEPS.map((step, index) => (
                  <li key={step.title} className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-gray-950">
                        {t(step.title)}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500 leading-relaxed">
                        {t(step.description)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MerchantRegisterPage() {
  return (
    <AuthGuard>
      <MerchantRegisterInner />
    </AuthGuard>
  );
}
