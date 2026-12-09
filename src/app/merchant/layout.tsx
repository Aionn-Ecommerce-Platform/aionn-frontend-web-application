"use client";

import { usePathname } from "next/navigation";
import AuthGuard from "@/components/auth/AuthGuard";
import ConsoleLayout from "@/components/layout/ConsoleLayout";

export default function MerchantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  // Merchant registration is open to buyers, but staff accounts cannot register.
  if (pathname.startsWith("/merchant/register")) {
    return (
      <AuthGuard deniedRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
        {children}
      </AuthGuard>
    );
  }

  return (
    <AuthGuard requiredRoles={["MERCHANT"]}>
      <ConsoleLayout kind="merchant">{children}</ConsoleLayout>
    </AuthGuard>
  );
}
