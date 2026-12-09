"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Send, Eye, Loader2, Percent, Trash2, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { Button, FilterDropdown } from "@/shared/ui";
import {
  AdminHeader,
  adminOutlineClass,
  adminPrimaryClass,
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import { campaignService } from "@/lib/services";
import { notificationService } from "@/lib/services/notification.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { useTranslation } from "@/hooks";

interface VarRow {
  key: string;
  value: string;
}

const EVENT_TYPES = [
  {
    value: "ordering.order-confirmed",
    labelKey: "adminNotificationDispatch.eventTypes.orderConfirmed",
  },
  {
    value: "ordering.order-shipped",
    labelKey: "adminNotificationDispatch.eventTypes.orderShipped",
  },
  {
    value: "ordering.order-delivered",
    labelKey: "adminNotificationDispatch.eventTypes.orderDelivered",
  },
  {
    value: "ordering.order-cancelled",
    labelKey: "adminNotificationDispatch.eventTypes.orderCancelled",
  },
  {
    value: "payment.payment-succeeded",
    labelKey: "adminNotificationDispatch.eventTypes.paymentSucceeded",
  },
  {
    value: "payment.payment-failed",
    labelKey: "adminNotificationDispatch.eventTypes.paymentFailed",
  },
  {
    value: "shipping.delivery-failed",
    labelKey: "adminNotificationDispatch.eventTypes.deliveryFailed",
  },
  {
    value: "shipping.returned",
    labelKey: "adminNotificationDispatch.eventTypes.shippingReturned",
  },
  {
    value: "inventory.safety-stock-breached",
    labelKey: "adminNotificationDispatch.eventTypes.safetyStockBreached",
  },
  {
    value: "catalog.product-back-in-stock",
    labelKey: "adminNotificationDispatch.eventTypes.productBackInStock",
  },
  {
    value: "catalog.merchant-follower-update",
    labelKey: "adminNotificationDispatch.eventTypes.merchantFollowerUpdate",
  },
  {
    value: "chat.message-received",
    labelKey: "adminNotificationDispatch.eventTypes.messageReceived",
  },
  {
    value: "identity.registration-otp",
    labelKey: "adminNotificationDispatch.eventTypes.registrationOtp",
  },
  {
    value: "identity.email-otp",
    labelKey: "adminNotificationDispatch.eventTypes.emailOtp",
  },
  {
    value: "identity.phone-otp",
    labelKey: "adminNotificationDispatch.eventTypes.phoneOtp",
  },
  {
    value: "identity.password-reset-requested",
    labelKey: "adminNotificationDispatch.eventTypes.passwordResetRequested",
  },
  {
    value: "identity.password-changed",
    labelKey: "adminNotificationDispatch.eventTypes.passwordChanged",
  },
  {
    value: "identity.email-changed",
    labelKey: "adminNotificationDispatch.eventTypes.emailChanged",
  },
  {
    value: "identity.phone-changed",
    labelKey: "adminNotificationDispatch.eventTypes.phoneChanged",
  },
  {
    value: "system.announcement",
    labelKey: "adminNotificationDispatch.eventTypes.systemAnnouncement",
  },
  {
    value: "system.maintenance",
    labelKey: "adminNotificationDispatch.eventTypes.systemMaintenance",
  },
];

function categoryForEvent(eventType: string) {
  if (eventType.startsWith("ordering.")) return "ORDER";
  if (eventType.startsWith("payment.")) return "TRANSACTION";
  if (eventType.startsWith("shipping.")) return "SHIPPING";
  if (eventType.startsWith("chat.")) return "CHAT";
  if (eventType.startsWith("identity.")) return "SECURITY";
  return "SYSTEM";
}

function DispatchMetricCard({
  title,
  value,
  icon: Icon,
  gradient,
}: {
  title: string;
  value: string | number;
  icon: typeof Send;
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
      </div>
    </div>
  );
}

function AdminNotificationDispatchInner() {
  const { t } = useTranslation();
  const [eventType, setEventType] = useState("");
  const [userId, setUserId] = useState("");
  const [vars, setVars] = useState<VarRow[]>([{ key: "", value: "" }]);
  const [mode, setMode] = useState<"event" | "custom">("event");
  const [customTitle, setCustomTitle] = useState("");
  const [customContent, setCustomContent] = useState("");
  const [sending, setSending] = useState(false);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");

  const { data: analyticsCampaigns = [], isLoading: loadingAnalytics } =
    useQuery({
      queryKey: ["notification-analytics-campaigns"],
      queryFn: () => notificationService.analyticsCampaigns(),
    });

  const campaignIds = analyticsCampaigns.map((row) => row.campaignId);
  const { data: campaignNames } = useQuery({
    queryKey: ["notification-analytics-campaign-names", campaignIds.join(",")],
    queryFn: async () => {
      const rows = await Promise.all(
        campaignIds.map((id) => campaignService.get(id).catch(() => null)),
      );
      return new Map(
        rows
          .filter((row): row is NonNullable<typeof row> => row !== null)
          .map((row) => [row.campaignId, row.name]),
      );
    },
    enabled: campaignIds.length > 0,
  });

  const selectedCampaign =
    analyticsCampaigns.find((row) => row.campaignId === selectedCampaignId) ??
    analyticsCampaigns[0];

  const delivered = selectedCampaign
    ? selectedCampaign.sentCount + selectedCampaign.readCount
    : 0;
  const readRate =
    selectedCampaign && selectedCampaign.totalCount > 0
      ? (
          (selectedCampaign.readCount / selectedCampaign.totalCount) *
          100
        ).toFixed(1)
      : "0.0";

  function addVar() {
    setVars([...vars, { key: "", value: "" }]);
  }
  function removeVar(idx: number) {
    setVars(vars.filter((_, i) => i !== idx));
  }
  function updateVar(idx: number, field: keyof VarRow, value: string) {
    setVars(vars.map((v, i) => (i === idx ? { ...v, [field]: value } : v)));
  }

  async function handleSend() {
    if (!eventType.trim() || !userId.trim()) {
      toast.error(t("adminNotificationDispatch.required"));
      return;
    }
    const variables = vars
      .filter((v) => v.key.trim())
      .reduce<Record<string, string>>((acc, v) => {
        acc[v.key.trim()] = v.value;
        return acc;
      }, {});

    setSending(true);
    try {
      await notificationService.dispatch({
        eventType: eventType.trim(),
        userId: userId.trim(),
        category: categoryForEvent(eventType),
        context: variables,
        channels: ["IN_APP"],
      });
      toast.success(t("adminNotificationDispatch.sentToast"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  async function handleSendCustom() {
    if (!userId.trim() || !customTitle.trim() || !customContent.trim()) {
      toast.error(t("adminNotificationDispatch.requiredCustom"));
      return;
    }
    setSending(true);
    try {
      await notificationService.dispatchCustom({
        userId: userId.trim(),
        title: customTitle.trim(),
        content: customContent.trim(),
        category: "SYSTEM",
        channels: ["IN_APP"],
      });
      toast.success(t("adminNotificationDispatch.customSentToast"));
      setCustomTitle("");
      setCustomContent("");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen">
      <AdminHeader icon={Send} title={t("adminNotificationDispatch.title")} />

      <div className="mb-5 flex flex-wrap items-end gap-2">
        {analyticsCampaigns.length > 0 && (
          <div className="min-w-64">
            <FilterDropdown
              label={t("adminNotificationDispatch.campaign")}
              value={selectedCampaign?.campaignId ?? ""}
              onChange={setSelectedCampaignId}
              options={analyticsCampaigns.map((row) => ({
                value: row.campaignId,
                label: campaignNames?.get(row.campaignId) ?? row.campaignId,
              }))}
            />
          </div>
        )}
        {loadingAnalytics && (
          <Loader2 className="animate-spin text-purple-300" size={20} />
        )}
        {!loadingAnalytics && analyticsCampaigns.length === 0 && (
          <p className="text-sm text-slate-400">
            {t("adminNotificationDispatch.noAnalytics")}
          </p>
        )}
      </div>

      {loadingAnalytics ? (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-[96px] animate-pulse rounded-2xl bg-white/[0.06]"
            />
          ))}
        </div>
      ) : (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <DispatchMetricCard
            title={t("adminNotificationDispatch.totalSent")}
            value={delivered}
            icon={Send}
            gradient="from-violet-600 via-purple-700 to-indigo-800"
          />
          <DispatchMetricCard
            title={t("adminNotificationDispatch.totalRead")}
            value={selectedCampaign?.readCount ?? 0}
            icon={Eye}
            gradient="from-emerald-600 via-teal-700 to-cyan-800"
          />
          <DispatchMetricCard
            title={t("adminNotificationDispatch.readRate")}
            value={`${readRate}%`}
            icon={Percent}
            gradient="from-sky-600 via-blue-700 to-indigo-800"
          />
          <DispatchMetricCard
            title={t("adminNotificationDispatch.totalFailed")}
            value={selectedCampaign?.failedCount ?? 0}
            icon={XCircle}
            gradient="from-amber-500 via-orange-600 to-rose-700"
          />
        </div>
      )}

      <div className="space-y-5">
        <section className="rounded-2xl border border-gray-500 bg-white/[0.04] p-5">
          <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold text-white">
            <Send size={18} className="text-purple-300" />
            {t("adminNotificationDispatch.dispatchTitle")}
          </h2>
          <div className="mb-4 inline-flex max-w-full flex-wrap rounded-xl border border-gray-400 bg-slate-800/80 p-1">
            {(
              [
                {
                  key: "event",
                  labelKey: "adminNotificationDispatch.modeEvent",
                },
                {
                  key: "custom",
                  labelKey: "adminNotificationDispatch.modeCustom",
                },
              ] as const
            ).map((entry) => (
              <button
                key={entry.key}
                type="button"
                onClick={() => setMode(entry.key)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  mode === entry.key
                    ? "bg-purple-500/40 text-white"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {t(entry.labelKey)}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {mode === "event" && (
                <FilterDropdown
                  label={t("adminNotificationDispatch.eventType")}
                  value={eventType}
                  onChange={setEventType}
                  options={[
                    {
                      value: "",
                      label: t("adminNotificationDispatch.selectEventType"),
                    },
                    ...EVENT_TYPES.map((type) => ({
                      value: type.value,
                      label: t(type.labelKey),
                    })),
                  ]}
                />
              )}
              <div>
                <label
                  htmlFor="dispatch-user-id"
                  className="mb-1 block text-sm font-medium text-slate-300"
                >
                  User ID *
                </label>
                <input
                  id="dispatch-user-id"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="USR_..."
                  className="w-full rounded-xl border border-gray-500 bg-white/5 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>

            {mode === "event" ? (
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  {t("adminNotificationDispatch.variables")}
                </label>
                <div className="space-y-2">
                  {vars.map((v, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        value={v.key}
                        onChange={(e) => updateVar(idx, "key", e.target.value)}
                        placeholder={t(
                          "adminNotificationDispatch.keyPlaceholder",
                        )}
                        className="w-full flex-1 rounded-xl border border-gray-500 bg-white/5 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                      />
                      <input
                        value={v.value}
                        onChange={(e) =>
                          updateVar(idx, "value", e.target.value)
                        }
                        placeholder={t(
                          "adminNotificationDispatch.valuePlaceholder",
                        )}
                        className="w-full flex-[2] rounded-xl border border-gray-500 bg-white/5 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeVar(idx)}
                        disabled={vars.length === 1}
                      >
                        <Trash2 size={14} className="text-rose-400" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    className={adminOutlineClass}
                    size="admin"
                    onClick={addVar}
                  >
                    {t("adminNotificationDispatch.addVariable")}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="custom-title"
                    className="mb-1 block text-sm font-medium text-slate-300"
                  >
                    {t("adminNotificationDispatch.customTitleLabel")}
                  </label>
                  <input
                    id="custom-title"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder={t(
                      "adminNotificationDispatch.customTitlePlaceholder",
                    )}
                    className="w-full rounded-xl border border-gray-500 bg-white/5 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="custom-content"
                    className="mb-1 block text-sm font-medium text-slate-300"
                  >
                    {t("adminNotificationDispatch.customContentLabel")}
                  </label>
                  <textarea
                    id="custom-content"
                    value={customContent}
                    onChange={(e) => setCustomContent(e.target.value)}
                    rows={5}
                    placeholder={t(
                      "adminNotificationDispatch.customContentPlaceholder",
                    )}
                    className="w-full rounded-xl border border-gray-500 bg-white/5 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
              </>
            )}

            <button
              type="button"
              onClick={mode === "event" ? handleSend : handleSendCustom}
              disabled={
                sending ||
                !userId.trim() ||
                (mode === "event"
                  ? !eventType.trim()
                  : !customTitle.trim() || !customContent.trim())
              }
              className={adminPrimaryClass}
            >
              {sending && <Loader2 size={14} className="animate-spin" />}
              {t("adminNotificationDispatch.send")}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function AdminNotificationDispatchPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN"]}>
      <AdminNotificationDispatchInner />
    </AuthGuard>
  );
}
