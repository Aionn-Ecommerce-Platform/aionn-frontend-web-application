"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth.store";
import AccessDenied from "@/components/auth/AccessDenied";
import PageLoading from "@/shared/ui/PageLoading";

interface AuthGuardProps {
  children: ReactNode;
  requiredRoles?: string[];
  deniedRoles?: string[];
  fallback?: ReactNode;
}

export default function AuthGuard({
  children,
  requiredRoles,
  deniedRoles,
  fallback,
}: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isInitializing, user } = useAuthStore();

  useEffect(() => {
    if (isInitializing) return;
    if (!isAuthenticated) {
      // Keep the full URL, including query string, so payment returns and
      // other deep links survive the login round-trip.
      const search =
        typeof window === "undefined" ? "" : window.location.search;
      const redirect = encodeURIComponent(`${pathname || "/"}${search}`);
      router.replace(`/auth/login?redirect=${redirect}`);
    }
  }, [isInitializing, isAuthenticated, router, pathname]);

  if (isInitializing || !isAuthenticated) {
    return fallback ?? <PageLoading />;
  }

  const userRoles = user?.roles ?? [];
  const isDenied = deniedRoles?.some(
    (r) => userRoles.includes(r) || userRoles.includes(`ROLE_${r}`),
  );
  if (isDenied) {
    return fallback ?? <AccessDenied />;
  }

  if (requiredRoles && requiredRoles.length > 0) {
    const ok = requiredRoles.some(
      (r) => userRoles.includes(r) || userRoles.includes(`ROLE_${r}`),
    );
    if (!ok) {
      return fallback ?? <AccessDenied />;
    }
  }

  return <>{children}</>;
}
