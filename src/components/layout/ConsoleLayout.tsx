"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  BarChart3,
  Bell,
  Boxes,
  Coins,
  CreditCard,
  FileText,
  Folder,
  Home,
  Image,
  ListChecks,
  Menu,
  MessageCircle,
  MessageSquare,
  Package,
  PackageX,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Ticket,
  Users,
  Wallet,
  Warehouse,
  X,
} from "lucide-react";
import { Avatar } from "@/shared/ui";
import StateView from "@/shared/ui/StateView";
import PageLoading from "@/shared/ui/PageLoading";
import { cn } from "@/shared/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { merchantService, conversationService } from "@/lib/services";
import { qk } from "@/lib/query-keys";
import { useTranslation } from "@/hooks";

const EMPTY_ROLES: string[] = [];

type ConsoleKind = "merchant" | "admin";

interface ConsoleMenuItem {
  labelKey: string;
  href: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  exact?: boolean;
  aliases?: string[];
  roles?: string[];
  groupKey?: string;
}

const merchantItems: ConsoleMenuItem[] = [
  {
    labelKey: "console.merchant.dashboard",
    href: "/merchant/dashboard",
    icon: Home,
    exact: true,
  },
  {
    labelKey: "console.merchant.products",
    href: "/merchant/products",
    icon: Package,
  },
  {
    labelKey: "console.merchant.orders",
    href: "/merchant/orders",
    icon: ShoppingBag,
    exact: true,
  },
  {
    labelKey: "console.merchant.returns",
    href: "/merchant/orders/returns",
    icon: PackageX,
  },
  {
    labelKey: "console.merchant.warehouses",
    href: "/merchant/warehouses",
    icon: Warehouse,
  },
  {
    labelKey: "console.merchant.inventory",
    href: "/merchant/inventory",
    icon: Boxes,
  },
  {
    labelKey: "console.merchant.payouts",
    href: "/merchant/payouts",
    icon: Wallet,
  },
  {
    labelKey: "console.merchant.reviews",
    href: "/merchant/reviews",
    icon: MessageSquare,
    aliases: ["/merchant/questions"],
  },
  {
    labelKey: "console.merchant.vouchers",
    href: "/merchant/promotions/vouchers",
    icon: Ticket,
  },
  {
    labelKey: "console.merchant.flashSale",
    href: "/merchant/promotions/flash-sales",
    icon: Sparkles,
  },
  {
    labelKey: "console.merchant.chat",
    href: "/merchant/chat",
    icon: MessageCircle,
    exact: true,
  },
  {
    labelKey: "console.merchant.settings",
    href: "/merchant/settings",
    icon: Settings,
  },
];

const adminItems: ConsoleMenuItem[] = [
  {
    labelKey: "console.admin.dashboard",
    href: "/admin",
    icon: Home,
    exact: true,
    groupKey: "console.admin.groups.overview",
  },
  {
    labelKey: "console.admin.analytics",
    href: "/admin/analytics",
    icon: BarChart3,
    roles: ["SYSTEM_ADMIN"],
    groupKey: "console.admin.groups.overview",
  },
  {
    labelKey: "console.admin.users",
    href: "/admin/users",
    icon: Users,
    groupKey: "console.admin.groups.people",
  },
  {
    labelKey: "console.admin.kyc",
    href: "/admin/kyc",
    icon: ShieldCheck,
    groupKey: "console.admin.groups.people",
  },
  {
    labelKey: "console.admin.merchants",
    href: "/admin/merchants",
    icon: Store,
    groupKey: "console.admin.groups.people",
  },
  {
    labelKey: "console.admin.feedbacks",
    href: "/admin/feedbacks",
    icon: MessageSquare,
    groupKey: "console.admin.groups.people",
  },
  {
    labelKey: "console.admin.reviews",
    href: "/admin/reviews",
    icon: MessageCircle,
    groupKey: "console.admin.groups.people",
  },
  {
    labelKey: "console.admin.orders",
    href: "/admin/orders",
    icon: ShoppingBag,
    groupKey: "console.admin.groups.sales",
  },
  {
    labelKey: "console.admin.returns",
    href: "/admin/orders/returns",
    icon: PackageX,
    groupKey: "console.admin.groups.sales",
  },
  {
    labelKey: "console.admin.productApproval",
    href: "/admin/products/pending",
    icon: ListChecks,
    groupKey: "console.admin.groups.catalog",
  },
  {
    labelKey: "console.admin.brands",
    href: "/admin/brands",
    icon: Tag,
    roles: ["SYSTEM_ADMIN", "CS_ADMIN"],
    groupKey: "console.admin.groups.catalog",
  },
  {
    labelKey: "console.admin.categories",
    href: "/admin/categories",
    icon: Folder,
    roles: ["SYSTEM_ADMIN", "CS_ADMIN"],
    groupKey: "console.admin.groups.catalog",
  },
  {
    labelKey: "console.admin.inventory",
    href: "/admin/inventory",
    icon: Boxes,
    groupKey: "console.admin.groups.inventory",
  },
  {
    labelKey: "console.admin.warehouses",
    href: "/admin/warehouses",
    icon: Warehouse,
    groupKey: "console.admin.groups.inventory",
  },
  {
    labelKey: "console.admin.payments",
    href: "/admin/payments",
    icon: CreditCard,
    groupKey: "console.admin.groups.finance",
  },
  {
    labelKey: "console.admin.payouts",
    href: "/admin/payouts",
    icon: Wallet,
    roles: ["SYSTEM_ADMIN"],
    groupKey: "console.admin.groups.finance",
  },
  {
    labelKey: "console.admin.codReconciliation",
    href: "/admin/cod-reconciliation",
    icon: Coins,
    roles: ["SYSTEM_ADMIN"],
    groupKey: "console.admin.groups.finance",
  },
  {
    labelKey: "console.admin.banners",
    href: "/admin/promotions/banners",
    icon: Image,
    groupKey: "console.admin.groups.marketing",
  },
  {
    labelKey: "console.admin.campaigns",
    href: "/admin/promotions/campaigns",
    icon: Sparkles,
    roles: ["SYSTEM_ADMIN"],
    groupKey: "console.admin.groups.marketing",
  },
  {
    labelKey: "console.admin.notificationDispatch",
    href: "/admin/notifications/dispatch",
    icon: Bell,
    roles: ["SYSTEM_ADMIN"],
    groupKey: "console.admin.groups.system",
  },
  {
    labelKey: "console.admin.legalDocuments",
    href: "/admin/legal-documents",
    icon: FileText,
    roles: ["SYSTEM_ADMIN"],
    groupKey: "console.admin.groups.system",
  },
];

export default function ConsoleLayout({
  children,
  kind,
}: {
  children: React.ReactNode;
  kind: ConsoleKind;
}) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const userRoles = useAuthStore((s) => s.user?.roles ?? EMPTY_ROLES);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { t } = useTranslation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const chatScope = kind === "merchant" ? "MERCHANT" : "ALL";
  const { data: unreadCounts } = useQuery({
    queryKey: qk.unreadCounts(chatScope),
    queryFn: () => conversationService.unreadCounts(chatScope),
    enabled: isAuthenticated,
    refetchInterval: 10000,
  });
  const unreadChatTotal = Object.values(unreadCounts ?? {}).reduce(
    (sum, count) => sum + (count ?? 0),
    0,
  );

  const isMerchantConsole =
    kind === "merchant" && !pathname.startsWith("/merchant/register");
  const isConsoleBoardPage =
    ["/merchant/dashboard", "/merchant/products", "/merchant/orders"].some(
      (base) => pathname === base || pathname.startsWith(`${base}/`),
    ) ||
    pathname === "/merchant/warehouses" ||
    pathname.startsWith("/merchant/inventory") ||
    pathname === "/merchant/payouts" ||
    pathname === "/merchant/reviews" ||
    pathname === "/merchant/questions" ||
    pathname === "/merchant/chat" ||
    pathname.startsWith("/merchant/promotions/") ||
    pathname.startsWith("/merchant/settings");
  const isLegacyMerchantPage = isMerchantConsole && !isConsoleBoardPage;
  const {
    data: merchantContext,
    isError: merchantContextFailed,
    refetch: retryMerchantContext,
  } = useQuery({
    queryKey: ["merchant", "me"],
    queryFn: () => merchantService.getMine(),
    enabled: isMerchantConsole && isAuthenticated,
    staleTime: 60_000,
  });
  const awaitingMerchantContext =
    isMerchantConsole &&
    isAuthenticated &&
    !merchantContext &&
    !merchantContextFailed;

  if (kind === "merchant" && pathname.startsWith("/merchant/register")) {
    return <>{children}</>;
  }

  const items =
    kind === "merchant"
      ? merchantItems
      : adminItems.filter((item) => canSeeItem(item, userRoles));
  const isItemActive = (item: ConsoleMenuItem) => {
    if (item.exact) {
      return (
        pathname === item.href || (item.aliases?.includes(pathname) ?? false)
      );
    }
    return (
      pathname === item.href ||
      pathname.startsWith(`${item.href}/`) ||
      (item.aliases?.some(
        (alias) => pathname === alias || pathname.startsWith(`${alias}/`),
      ) ??
        false)
    );
  };
  // Only the most specific matching route is highlighted, so /admin/orders/returns
  // does not also light up /admin/orders.
  const activeHref =
    items.filter(isItemActive).sort((a, b) => b.href.length - a.href.length)[0]
      ?.href ?? null;
  const title =
    kind === "merchant"
      ? t("console.merchant.title")
      : t("console.admin.title");
  const Icon = kind === "merchant" ? Store : ShieldCheck;
  const displayName =
    user?.displayName || user?.username || t("common.account");

  const navLinks = (
    <nav className="relative z-10 mt-4 space-y-1">
      {items.map((item, index) => {
        const ItemIcon = item.icon;
        const isActive = item.href === activeHref;
        const showGroup =
          !!item.groupKey && item.groupKey !== items[index - 1]?.groupKey;
        return (
          <Fragment key={item.href}>
            {showGroup && (
              <p className="px-3.5 pb-1 pt-3 text-[10px] font-bold uppercase tracking-wider text-amber-300/90">
                {t(item.groupKey!)}
              </p>
            )}
            <Link
              href={item.href}
              onClick={() => setMobileNavOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer group",
                isActive
                  ? "bg-purple-600 font-bold text-white shadow-md shadow-purple-600/40"
                  : "text-purple-100/80 hover:bg-white/10 hover:text-white",
              )}
            >
              <ItemIcon
                size={18}
                className={cn(
                  "shrink-0 transition-colors",
                  isActive
                    ? "text-white"
                    : "text-purple-200/70 group-hover:text-white",
                )}
              />
              <span className="truncate">{t(item.labelKey)}</span>
              {item.href.endsWith("/chat") && unreadChatTotal > 0 && (
                <span className="ml-auto rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {unreadChatTotal}
                </span>
              )}
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );

  const consoleMain =
    isMerchantConsole && isAuthenticated && merchantContextFailed ? (
      <StateView
        tone="dark"
        icon={AlertCircle}
        iconClassName="text-rose-300"
        title={t("common.error")}
        description={t("common.tryAgain")}
        className="min-h-[40vh] rounded-2xl border border-rose-400/20 bg-rose-500/10"
        action={
          <button
            type="button"
            onClick={() => void retryMerchantContext()}
            className="rounded-xl border border-gray-500 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10"
          >
            {t("common.retry")}
          </button>
        }
      />
    ) : awaitingMerchantContext ? (
      <PageLoading />
    ) : (
      children
    );

  return (
    <div className="console-page member-page min-h-screen bg-transparent">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-purple-800/60 bg-gradient-to-r from-purple-900 via-indigo-950 to-purple-950 px-4 py-3 text-white shadow-lg lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <Icon size={18} className="shrink-0 text-amber-300" />
            <span className="truncate text-sm font-semibold">{title}</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label={t("common.menu")}
            className="rounded-lg border border-white/20 bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
          >
            <Menu size={18} />
          </button>
        </div>
        <div className="flex items-start gap-8">
          <aside className="w-64 flex-shrink-0 hidden lg:block">
            <div className="relative overflow-hidden rounded-2xl border border-purple-800/60 bg-gradient-to-br from-purple-900 via-indigo-950 to-purple-950 p-5 text-white shadow-xl shadow-purple-950/20">
              <div className="pointer-events-none absolute -left-12 -top-12 h-36 w-36 rounded-full bg-purple-600/25 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-12 -right-12 h-36 w-36 rounded-full bg-fuchsia-600/20 blur-2xl" />
              <div className="relative z-10 flex items-center gap-3 border-b border-amber-400/70 pb-4">
                <Avatar
                  src={user?.avatarUrl}
                  alt={displayName}
                  size="md"
                  className="ring-2 ring-white/20 shadow-sm shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate">
                    {displayName}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                    <Icon size={12} className="shrink-0" />
                    <span className="truncate">{title}</span>
                  </p>
                </div>
              </div>
              {navLinks}
            </div>
          </aside>
          <section
            className={cn(
              "console-content flex-1 min-w-0",
              kind === "admin" && "console-dark",
              pathname === "/admin/chat" && "console-chat",
            )}
          >
            {isLegacyMerchantPage ? (
              <div className="console-dark console-legacy-board relative rounded-2xl bg-console-panel p-4 text-white shadow-2xl shadow-purple-950/30 sm:p-6">
                <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                  <div className="absolute -left-28 -top-28 h-80 w-80 rounded-full bg-purple-600/20 blur-3xl" />
                  <div className="absolute -right-24 top-1/4 h-72 w-72 rounded-full bg-fuchsia-600/10 blur-3xl" />
                  <div
                    className="absolute inset-0 opacity-[0.06]"
                    style={{
                      backgroundImage:
                        "linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)",
                      backgroundSize: "36px 36px",
                    }}
                  />
                </div>
                <div className="relative">{consoleMain}</div>
              </div>
            ) : (
              consoleMain
            )}
          </section>
        </div>
      </div>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label={t("common.close")}
            className="absolute inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto bg-gradient-to-b from-purple-900 via-indigo-950 to-purple-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3 border-b border-amber-400/70 pb-3">
              <div className="flex min-w-0 items-center gap-2">
                <Icon size={16} className="shrink-0 text-amber-300" />
                <span className="truncate text-sm font-semibold">{title}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label={t("common.close")}
                className="rounded-lg border border-white/20 bg-white/10 p-1.5 text-white transition-colors hover:bg-white/20"
              >
                <X size={16} />
              </button>
            </div>
            {navLinks}
          </div>
        </div>
      )}
    </div>
  );
}

function canSeeItem(item: ConsoleMenuItem, userRoles: string[]) {
  if (!item.roles || userRoles.length === 0) {
    return true;
  }
  return item.roles.some(
    (role) => userRoles.includes(role) || userRoles.includes(`ROLE_${role}`),
  );
}
