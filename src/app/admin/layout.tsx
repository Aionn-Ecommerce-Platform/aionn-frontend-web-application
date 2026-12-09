import AuthGuard from "@/components/auth/AuthGuard";
import ConsoleLayout from "@/components/layout/ConsoleLayout";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <ConsoleLayout kind="admin">{children}</ConsoleLayout>
    </AuthGuard>
  );
}
