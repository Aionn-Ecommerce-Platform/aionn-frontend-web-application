"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Mail, Lock, Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import Link from "next/link";
import { Button, Input } from "@/shared/ui";
import { useTranslation, useSocialAuth } from "@/hooks";
import { authService, userService } from "@/lib/services";
import { useAuthStore } from "@/stores/auth.store";
import { getErrorMessage } from "@/shared/lib/errors";

function isMfaRequiredError(errorCode: string | undefined) {
  return (
    errorCode === "AUTH_MFA_REQUIRED" ||
    errorCode === "MFA_REQUIRED" ||
    errorCode === "IDENTITY_211"
  );
}

export default function LoginForm({
  onSwitchToRegister,
}: {
  onSwitchToRegister?: () => void;
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedRedirect = searchParams?.get("redirect") || "/";
  // Only allow same-origin paths; never turn the login link into an open redirect.
  const safeRedirect =
    requestedRedirect.startsWith("/") && !requestedRedirect.startsWith("//")
      ? requestedRedirect
      : "/";
  // After signing in, land on the home page unless the user was sent here from
  // a buying flow (checkout/cart) or from the AI agent page (which includes linked
  // apps and needs a signed-in buyer to finish). Other account pages do not
  // become landing pages.
  const redirectTo =
    safeRedirect === "/account" ||
    (safeRedirect.startsWith("/account/") &&
      !safeRedirect.startsWith("/account/agent-identities") &&
      !safeRedirect.startsWith("/account/linked-apps"))
      ? "/"
      : safeRedirect;

  const [identity, setIdentity] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [needsMfa, setNeedsMfa] = useState(false);
  const [googleProviderToken, setGoogleProviderToken] = useState<string | null>(
    null,
  );
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const { t, locale } = useTranslation();
  const loginSuccess = useAuthStore((s) => s.loginSuccess);
  const { googleConfigured, googleReady, mountGoogleButton } = useSocialAuth();
  const [socialLoading, setSocialLoading] = useState<null | "google">(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!needsMfa) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById("mfaCode")?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [needsMfa]);

  useEffect(() => {
    if (!googleBtnRef.current || !googleReady) return;
    mountGoogleButton(
      googleBtnRef.current,
      async (idToken) => {
        if (socialLoading) return;
        setSocialLoading("google");
        try {
          const tokens = await authService.socialLogin({
            provider: "google",
            providerToken: idToken,
          });
          setGoogleProviderToken(null);
          setNeedsMfa(false);
          loginSuccess(tokens);
          try {
            const profile = await userService.getMyProfile();
            loginSuccess(tokens, profile);
          } catch {}
          toast.success(t("auth.loginSuccessToast"));
          router.replace(redirectTo);
        } catch (err) {
          const e = err as { errorCode?: string };
          if (isMfaRequiredError(e?.errorCode)) {
            setGoogleProviderToken(idToken);
            setNeedsMfa(true);
            setMfaCode("");
            setFieldErrors({});
            toast(t("auth.mfaRequiredToast"), { icon: "🔒" });
          } else {
            toast.error(getErrorMessage(err, t("auth.loginErrorToast")));
          }
        } finally {
          setSocialLoading(null);
        }
      },
      { text: "signin_with", locale },
    );
  }, [
    googleReady,
    mountGoogleButton,
    loginSuccess,
    redirectTo,
    router,
    t,
    socialLoading,
    locale,
  ]);

  function handleSwitchToPasswordLogin() {
    setGoogleProviderToken(null);
    setNeedsMfa(false);
    setMfaCode("");
    setFieldErrors((prev) => {
      if (!("mfaCode" in prev)) return prev;
      const next = { ...prev };
      delete next.mfaCode;
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setFieldErrors({});
    try {
      const tokens = googleProviderToken
        ? await authService.socialLogin({
            provider: "google",
            providerToken: googleProviderToken,
            mfaCode: mfaCode.trim(),
          })
        : await authService.login({
            identity: identity.trim(),
            password,
            mfaCode: needsMfa ? mfaCode.trim() : undefined,
          });
      setGoogleProviderToken(null);
      setNeedsMfa(false);
      loginSuccess(tokens);
      try {
        const profile = await userService.getMyProfile();
        loginSuccess(tokens, profile);
      } catch {}
      toast.success(t("auth.loginSuccessToast"));
      router.replace(redirectTo);
    } catch (err) {
      const e = err as {
        errorCode?: string;
        fieldErrors?: Record<string, string>;
      };
      if (isMfaRequiredError(e?.errorCode)) {
        setNeedsMfa(true);
        toast(t("auth.mfaRequiredToast"), { icon: "🔒" });
      } else if (
        needsMfa &&
        (e?.errorCode === "IDENTITY_101" || e?.errorCode === "OTP_INVALID")
      ) {
        setFieldErrors({ mfaCode: getErrorMessage(err) });
      } else {
        if (e?.fieldErrors) setFieldErrors(e.fieldErrors);
        toast.error(getErrorMessage(err, t("auth.loginErrorToast")));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="identity"
          label={t("auth.emailOrPhone")}
          type="text"
          placeholder={t("auth.emailOrPhonePlaceholder")}
          autoComplete="username"
          icon={<Mail size={18} />}
          value={identity}
          onChange={(e) => setIdentity(e.target.value)}
          error={fieldErrors.identity}
          required={!googleProviderToken}
        />
        <div className="relative">
          <Input
            id="password"
            label={t("auth.password")}
            type={showPassword ? "text" : "password"}
            className="hide-password-reveal pr-10"
            placeholder={t("auth.minPassword")}
            autoComplete="current-password"
            icon={<Lock size={18} />}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required={!googleProviderToken}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-9 text-gray-400 hover:text-gray-600"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>

        {needsMfa && (
          <Input
            id="mfaCode"
            label={t("auth.mfaLabel")}
            type="text"
            inputMode="numeric"
            maxLength={8}
            placeholder={t("auth.mfaPlaceholder")}
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value.replace(/\s/g, ""))}
            className="text-center tracking-[0.3em] font-mono"
            error={fieldErrors.mfaCode}
            required
          />
        )}

        {googleProviderToken && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSwitchToPasswordLogin}
              disabled={loading}
              className="text-sm font-medium text-brand hover:text-brand-strong transition-colors disabled:opacity-60"
            >
              {t("auth.usePasswordInstead")}
            </button>
          </div>
        )}

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              className="rounded border-gray-400 text-gray-900 focus:ring-gray-400"
            />
            {t("auth.rememberMe")}
          </label>
          <Link
            href="/auth/forgot-password"
            className="text-sm text-brand hover:text-brand-strong font-medium transition-colors"
          >
            {t("auth.forgotPassword")}
          </Link>
        </div>

        <Button
          type="submit"
          className="w-full bg-gradient-to-r from-purple-700 via-fuchsia-600 to-indigo-700 text-white font-bold hover:opacity-95 hover:shadow-lg hover:shadow-purple-500/30 focus:ring-purple-400 border-none"
          size="lg"
          loading={loading}
        >
          {t("common.login")}
        </Button>
      </form>

      {googleConfigured && (
        <>
          <div className="my-6 flex items-center gap-4">
            <div className="flex-1 h-px bg-gray-200" />
            <span className="text-xs text-gray-400 uppercase font-medium">
              {t("auth.or")}
            </span>
            <div className="flex-1 h-px bg-gray-200" />
          </div>

          <div className="relative">
            <div
              ref={googleBtnRef}
              className={`flex justify-center min-h-[44px] transition-opacity ${
                socialLoading === "google"
                  ? "opacity-30 pointer-events-none"
                  : ""
              }`}
            />
            {socialLoading === "google" && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="inline-block h-5 w-5 rounded-full border-2 border-gray-400 border-t-gray-900 animate-spin" />
              </div>
            )}
          </div>
        </>
      )}

      <p className="mt-6 text-center text-sm text-gray-500">
        {t("auth.noAccount")}{" "}
        {onSwitchToRegister ? (
          <button
            type="button"
            onClick={onSwitchToRegister}
            className="text-brand hover:text-brand-strong font-semibold transition-colors"
          >
            {t("auth.registerNow")}
          </button>
        ) : (
          <Link
            href="/auth/register"
            className="text-brand hover:text-brand-strong font-semibold transition-colors"
          >
            {t("auth.registerNow")}
          </Link>
        )}
      </p>
    </>
  );
}
