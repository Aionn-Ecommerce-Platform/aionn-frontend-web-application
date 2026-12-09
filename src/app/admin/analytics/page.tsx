"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  DollarSign,
  Loader2,
  ShoppingBag,
  Store,
  TrendingUp,
  Users,
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";
import {
  AdminHeader,
  AdminPill,
  AdminTable,
  adminRow,
  adminTd,
} from "@/features/admin";
import { PeriodDropdown } from "@/shared/ui";
import { SimplePieChart, TrendLineChart } from "@/components/charts";
import { qk } from "@/lib/query-keys";
import { adminAnalyticsService, orderService } from "@/lib/services";
import { formatCurrency, formatNumber } from "@/shared/lib/utils";
import { getOrderStatus } from "@/lib/domain/status/order";
import { useTranslation } from "@/hooks";
import type { LucideIcon } from "lucide-react";

const PANEL =
  "rounded-2xl border border-gray-500 bg-white/[0.04] p-5 backdrop-blur";

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

const ALL_MONTHS = -1;

type PillTone = "neutral" | "info" | "success" | "warning" | "danger";

type AnalyticsRange = { from: string; to: string };

function useAnalyticsPeriod() {
  const { t, locale } = useTranslation();
  const [now] = useState(() => new Date());
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(ALL_MONTHS);

  const yearOptions = useMemo(() => {
    const options: Array<{ value: number; label: string }> = [];
    for (let y = currentYear - 1; y <= currentYear; y += 1) {
      options.push({ value: y, label: String(y) });
    }
    return options;
  }, [currentYear]);

  const monthFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { month: "long" }),
    [locale],
  );

  const monthOptions = useMemo(() => {
    const endMonth = year === currentYear ? currentMonth : 11;
    const options: Array<{ value: number; label: string }> = [
      { value: ALL_MONTHS, label: t("common.allMonths") },
    ];
    for (let m = 0; m <= endMonth; m += 1) {
      options.push({
        value: m,
        label: monthFormatter.format(new Date(year, m, 1)),
      });
    }
    return options;
  }, [year, currentYear, currentMonth, monthFormatter, t]);

  useEffect(() => {
    if (!monthOptions.some((option) => option.value === month)) {
      queueMicrotask(() =>
        setMonth(monthOptions[monthOptions.length - 1]?.value ?? 0),
      );
    }
  }, [monthOptions, month]);

  const range = useMemo<AnalyticsRange>(() => {
    if (month === ALL_MONTHS) {
      return {
        from: `${year}-01-01`,
        to: `${year}-12-31`,
      };
    }
    const lastDay = new Date(year, month + 1, 0).getDate();
    return {
      from: `${year}-${String(month + 1).padStart(2, "0")}-01`,
      to: `${year}-${String(month + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
    };
  }, [year, month]);

  return { year, month, setYear, setMonth, yearOptions, monthOptions, range };
}

type AnalyticsPeriodState = ReturnType<typeof useAnalyticsPeriod>;

function PeriodControls({ period }: { period: AnalyticsPeriodState }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <PeriodDropdown
        label={t("merchant.dashboard.month")}
        value={period.month}
        options={period.monthOptions}
        onChange={period.setMonth}
      />
      <PeriodDropdown
        label={t("merchant.dashboard.year")}
        value={period.year}
        options={period.yearOptions}
        onChange={period.setYear}
      />
    </div>
  );
}

function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  gradient,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  gradient: string;
}) {
  return (
    <div
      className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br p-4 shadow-lg transition-transform duration-300 hover:-translate-y-1 ${gradient}`}
    >
      <div className="pointer-events-none absolute inset-0 bg-white/5 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
      <Icon
        className="absolute right-3 top-3 text-white/85 group-hover:text-white"
        size={22}
        strokeWidth={2.2}
      />
      <div className="relative z-10">
        <p className="truncate text-[13px] font-medium text-white/80">
          {title}
        </p>
        <p className="mt-1 truncate text-lg font-extrabold tracking-tight text-white drop-shadow-sm sm:text-xl">
          {value}
        </p>
        {subtitle && (
          <p className="mt-1 truncate text-xs text-white/70">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

function OverviewMetrics() {
  const { t, locale } = useTranslation();
  const period = useAnalyticsPeriod();
  const { data: platform, isLoading: loadingPlatform } = useQuery({
    queryKey: qk.platformOrderAnalytics(period.range),
    queryFn: () => orderService.platformAnalytics(period.range),
  });
  const { data: users, isLoading: loadingUsers } = useQuery({
    queryKey: qk.userAnalytics(period.range),
    queryFn: () => adminAnalyticsService.users(period.range),
  });
  const { data: products, isLoading: loadingProducts } = useQuery({
    queryKey: qk.productAnalytics,
    queryFn: () => adminAnalyticsService.products(),
  });

  if (loadingPlatform || loadingUsers || loadingProducts) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-[96px] animate-pulse rounded-2xl bg-white/[0.06]"
          />
        ))}
      </div>
    );
  }

  const currency = platform?.currency ?? "VND";
  const metrics = [
    {
      title: t("adminAnalytics.totalGmv"),
      value: formatCurrency(platform?.totalGmv ?? 0, currency, locale),
      subtitle: t("adminAnalytics.completedOrders", {
        count: platform?.completedOrders ?? 0,
      }),
      icon: DollarSign,
      gradient: "from-emerald-600 via-teal-700 to-cyan-800",
    },
    {
      title: t("adminAnalytics.totalOrders"),
      value: formatNumber(platform?.totalOrders ?? 0, locale),
      subtitle: t("adminAnalytics.allStatuses"),
      icon: ShoppingBag,
      gradient: "from-violet-600 via-purple-700 to-indigo-800",
    },
    {
      title: t("adminAnalytics.users"),
      value: formatNumber(users?.totalUsers ?? 0, locale),
      subtitle: t("adminAnalytics.newUsers", {
        count: users?.newUsersInRange ?? 0,
      }),
      icon: Users,
      gradient: "from-sky-600 via-blue-700 to-indigo-800",
    },
    {
      title: t("adminAnalytics.publishedProducts"),
      value: formatNumber(products?.totalPublished ?? 0, locale),
      subtitle: t("adminAnalytics.pendingReview", {
        count: products?.totalPendingReview ?? 0,
      }),
      icon: TrendingUp,
      gradient: "from-amber-500 via-orange-600 to-rose-700",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {metrics.map((metric) => (
        <MetricCard key={metric.title} {...metric} />
      ))}
    </div>
  );
}

function RevenuePanel() {
  const { t, locale } = useTranslation();
  const period = useAnalyticsPeriod();
  const { data: platform, isLoading } = useQuery({
    queryKey: qk.platformOrderAnalytics(period.range),
    queryFn: () => orderService.platformAnalytics(period.range),
  });
  const currency = platform?.currency ?? "VND";
  const allMonths = period.month === ALL_MONTHS;
  const year = Number(period.range.from.slice(0, 4));
  const monthFormatter = new Intl.DateTimeFormat(locale, { month: "short" });
  const revenueData = allMonths
    ? Array.from({ length: 12 }, (_, index) => {
        const month = index + 1;
        const total = (platform?.revenueTrend ?? [])
          .filter((point) => Number(point.date.slice(5, 7)) === month)
          .reduce((sum, point) => sum + point.revenue, 0);
        return {
          date: monthFormatter.format(new Date(year, index, 1)),
          revenue: total,
        };
      })
    : (platform?.revenueTrend.map((point) => ({
        date: point.date.slice(5),
        revenue: point.revenue,
      })) ?? []);

  return (
    <div className={PANEL}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <TrendingUp size={18} className="text-emerald-300" />
          <h3 className="text-base font-bold text-white">
            {t("adminAnalytics.platformRevenue")}
          </h3>
          <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-200">
            {formatCurrency(platform?.totalGmv ?? 0, currency, locale)}
          </span>
        </div>
        <PeriodControls period={period} />
      </div>
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-purple-300" size={24} />
        </div>
      ) : revenueData.length === 0 ? (
        <p className="py-16 text-center text-sm text-slate-400">
          {t("adminAnalytics.noRevenue")}
        </p>
      ) : (
        <TrendLineChart
          data={revenueData}
          xKey="date"
          yKey="revenue"
          color="#34d399"
          theme="dark"
          height={300}
          yFormatter={(value) => formatCurrency(value, currency, locale)}
        />
      )}
    </div>
  );
}

function NewUsersPanel() {
  const { t, locale } = useTranslation();
  const period = useAnalyticsPeriod();
  const { data: users, isLoading } = useQuery({
    queryKey: qk.userAnalytics(period.range),
    queryFn: () => adminAnalyticsService.users(period.range),
  });
  const allMonths = period.month === ALL_MONTHS;
  const year = Number(period.range.from.slice(0, 4));
  const monthFormatter = new Intl.DateTimeFormat(locale, { month: "short" });
  const signupData = allMonths
    ? Array.from({ length: 12 }, (_, index) => {
        const month = index + 1;
        const total = (users?.signupTrend ?? [])
          .filter((point) => Number(point.date.slice(5, 7)) === month)
          .reduce((sum, point) => sum + point.count, 0);
        return {
          date: monthFormatter.format(new Date(year, index, 1)),
          count: total,
        };
      })
    : (users?.signupTrend.map((point) => ({
        date: point.date.slice(5),
        count: point.count,
      })) ?? []);

  return (
    <div className={PANEL}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users size={18} className="text-violet-300" />
          <h3 className="text-base font-bold text-white">
            {t("adminAnalytics.newUsersTitle")}
          </h3>
        </div>
        <PeriodControls period={period} />
      </div>
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-purple-300" size={24} />
        </div>
      ) : (
        <TrendLineChart
          data={signupData}
          xKey="date"
          yKey="count"
          color="#c4b5fd"
          theme="dark"
          height={300}
        />
      )}
    </div>
  );
}

function TopMerchantsPanel() {
  const { t, locale } = useTranslation();
  const period = useAnalyticsPeriod();
  const { data: platform, isLoading } = useQuery({
    queryKey: qk.platformOrderAnalytics(period.range),
    queryFn: () => orderService.platformAnalytics(period.range),
  });
  const topMerchantIds =
    platform?.topMerchants.slice(0, 8).map((m) => m.merchantId) ?? [];
  const { data: merchantNames } = useQuery({
    queryKey: ["analytics-merchant-names", topMerchantIds.join(",")],
    queryFn: async () => {
      const { merchantService } = await import("@/lib/services");
      const rows = await Promise.all(
        topMerchantIds.map((id) => merchantService.get(id).catch(() => null)),
      );
      return new Map(
        rows
          .filter((row): row is NonNullable<typeof row> => row !== null)
          .map((row) => [row.merchantId, row.name]),
      );
    },
    enabled: topMerchantIds.length > 0,
  });
  const currency = platform?.currency ?? "VND";
  const rows =
    platform?.topMerchants.slice(0, 8).map((merchant, index) => ({
      ...merchant,
      rank: index + 1,
      name: merchantNames?.get(merchant.merchantId) ?? merchant.merchantId,
    })) ?? [];

  return (
    <div className={PANEL}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Store size={18} className="text-cyan-300" />
          <h3 className="text-base font-bold text-white">
            {t("adminAnalytics.topMerchants")}
          </h3>
          <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-200">
            {formatNumber(rows.length, locale)}
          </span>
        </div>
        <PeriodControls period={period} />
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="animate-spin text-purple-300" size={24} />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-400">
          {t("adminAnalytics.noRevenue")}
        </p>
      ) : (
        <AdminTable className="[&_table]:table-fixed">
          <thead>
            <tr className="border-b border-slate-500/60 bg-white/[0.03]">
              <th className={`${centerTh} w-[10%]`}>#</th>
              <th className={centerTh}>{t("adminAnalytics.merchant")}</th>
              <th className={`${centerTh} w-[20%]`}>
                {t("adminAnalytics.orders")}
              </th>
              <th className={`${centerTh} w-[28%]`}>
                {t("adminAnalytics.revenue")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.merchantId} className={adminRow}>
                <td className={`${adminTd} text-center`}>
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-slate-500/40 bg-white/5 px-1.5 text-xs font-bold text-slate-300">
                    {row.rank}
                  </span>
                </td>
                <td className={`${adminTd} text-center`}>
                  <p className="mx-auto max-w-[180px] truncate text-sm font-medium text-white">
                    {row.name}
                  </p>
                </td>
                <td className={`${adminTd} text-center text-sm text-slate-200`}>
                  {formatNumber(row.orders, locale)}
                </td>
                <td className={`${adminTd} text-center`}>
                  <p className="whitespace-nowrap text-sm font-semibold text-white">
                    {formatCurrency(row.revenue, currency, locale)}
                  </p>
                </td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
      )}
    </div>
  );
}

function OrderStatusPanel() {
  const { t, locale } = useTranslation();
  const period = useAnalyticsPeriod();
  const { data: platform, isLoading } = useQuery({
    queryKey: qk.platformOrderAnalytics(period.range),
    queryFn: () => orderService.platformAnalytics(period.range),
  });
  const statusRows: Array<{
    status: string;
    label: string;
    count: number;
    tone: PillTone;
  }> =
    platform?.statusBreakdown.map((status) => {
      const cfg = getOrderStatus(status.status);
      const variant = cfg?.variant ?? "default";
      return {
        status: status.status,
        label: cfg ? t(cfg.labelKey) : status.status,
        count: status.count,
        tone: (variant === "default" ? "neutral" : variant) as PillTone,
      };
    }) ?? [];
  const statusData = statusRows.map((row) => ({
    name: row.label,
    value: row.count,
  }));
  const statusTotal = statusRows.reduce((sum, row) => sum + row.count, 0);

  return (
    <div className={PANEL}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <BarChart3 size={18} className="text-amber-300" />
          <h3 className="text-base font-bold text-white">
            {t("adminAnalytics.orderStatusBreakdown")}
          </h3>
          <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200">
            {formatNumber(statusTotal, locale)}
          </span>
        </div>
        <PeriodControls period={period} />
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="animate-spin text-purple-300" size={24} />
        </div>
      ) : statusData.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-400">
          {t("adminAnalytics.noData")}
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <SimplePieChart data={statusData} theme="dark" height={280} />
          <div className="space-y-2">
            {statusRows.map((row) => (
              <div
                key={row.status}
                className="flex items-center justify-between gap-3 rounded-xl border border-gray-600/60 bg-white/[0.03] px-3 py-2"
              >
                <AdminPill tone={row.tone}>{row.label}</AdminPill>
                <span className="text-sm font-semibold text-white">
                  {formatNumber(row.count, locale)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function AdminAnalyticsInner() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen">
      <AdminHeader icon={BarChart3} title={t("adminAnalytics.title")} />
      <div className="space-y-5">
        <OverviewMetrics />
        <RevenuePanel />
        <NewUsersPanel />
        <TopMerchantsPanel />
        <OrderStatusPanel />
      </div>
    </div>
  );
}

export default function AdminAnalyticsPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN"]}>
      <AdminAnalyticsInner />
    </AuthGuard>
  );
}
