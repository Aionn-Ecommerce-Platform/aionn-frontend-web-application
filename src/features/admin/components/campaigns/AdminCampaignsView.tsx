"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Sparkles, Loader2, Calendar, DollarSign, Tag } from "lucide-react";
import toast from "react-hot-toast";
import { Button, FilterDropdown, Modal, Input, Select } from "@/shared/ui";
import { confirmWithSwal, promptWithSwal } from "@/shared/lib/swal";
import {
  AdminEmpty,
  AdminHeader,
  AdminPill,
  adminOutlineClass,
  adminPrimaryClass,
} from "../shared/AdminConsole";
import AuthGuard from "@/components/auth/AuthGuard";
import { formatCurrency, formatDate } from "@/shared/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { campaignService } from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import type { CampaignStatus, CampaignType } from "@/types";
import { useTranslation } from "@/hooks";
import {
  CAMPAIGN_TYPES,
  STATUS_CONFIG,
  createEmptyCampaignForm,
  type CampaignForm,
} from "./campaign-config";
import { AdminFlashSalesPanel } from "./AdminFlashSalesPanel";

type PromotionsTab = "campaigns" | "flash-sales";

const STATUS_TONE: Record<
  CampaignStatus,
  "neutral" | "info" | "success" | "danger"
> = {
  DRAFT: "neutral",
  SCHEDULED: "info",
  RUNNING: "success",
  ENDED: "neutral",
  CANCELLED: "danger",
};

function AdminCampaignsInner() {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<PromotionsTab>(() =>
    searchParams.get("tab") === "campaigns" ? "campaigns" : "flash-sales",
  );

  function switchTab(next: PromotionsTab) {
    setTab(next);
    router.replace(
      `/admin/promotions/campaigns${next === "campaigns" ? "?tab=campaigns" : ""}`,
    );
  }

  const campaignTypeOptions = CAMPAIGN_TYPES.map(({ value, labelKey }) => ({
    value,
    label: t(labelKey),
  }));
  const [filter, setFilter] = useState<CampaignStatus>("RUNNING");
  const statusOptions = (
    ["RUNNING", "SCHEDULED", "DRAFT", "ENDED", "CANCELLED"] as const
  ).map((status) => ({
    value: status,
    label: t(STATUS_CONFIG[status].labelKey),
  }));
  const qc = useQueryClient();
  const { data, isLoading: loading } = useQuery({
    queryKey: qk.campaigns(filter),
    queryFn: () => campaignService.listByStatus(filter, 100),
  });
  const refetch = () =>
    qc.invalidateQueries({ queryKey: ["promotions", "campaigns"] });
  const [modalOpen, setModalOpen] = useState(false);
  const [formData, setFormData] = useState<CampaignForm>(
    createEmptyCampaignForm,
  );
  const [saving, setSaving] = useState(false);

  const campaigns = data || [];

  function handleCreate() {
    setFormData(createEmptyCampaignForm());
    setModalOpen(true);
  }

  async function handleSave() {
    if (!formData.name.trim()) {
      toast.error(t("adminCampaigns.nameRequired"));
      return;
    }
    setSaving(true);
    try {
      const formattedStartDate = new Date(formData.startDate).toISOString();
      const formattedEndDate = new Date(formData.endDate).toISOString();

      const campaign = await campaignService.create({
        name: formData.name,
        type: formData.type,
        budget: formData.budget,
        currency: formData.currency,
        startDate: formattedStartDate,
        endDate: formattedEndDate,
      });

      if (
        formData.minOrderValue !== null ||
        formData.maxClaimsPerUser !== null ||
        formData.maxUsesPerVoucher !== null
      ) {
        await campaignService.configureCondition(campaign.campaignId, {
          minOrderValue: formData.minOrderValue || undefined,
          maxClaimsPerUser: formData.maxClaimsPerUser || undefined,
          maxUsesPerVoucher: formData.maxUsesPerVoucher || undefined,
        });
      }

      toast.success(t("adminCampaigns.createSuccess"));
      setModalOpen(false);
      void refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function runLifecycleAction(
    campaignId: string,
    action: "activate" | "end" | "cancel",
  ) {
    let reason: string | null = null;
    if (action === "cancel") {
      reason = await promptWithSwal({
        title: t("adminCampaigns.cancelTitle"),
        text: t("adminCampaigns.cancelMessage"),
        input: "textarea",
        inputPlaceholder: t("adminCampaigns.cancelReasonPlaceholder"),
        confirmButtonText: t("adminCampaigns.cancel"),
        cancelButtonText: t("common.cancel"),
        variant: "danger",
        buttonSize: "admin",
      });
      if (reason === null) return;
    } else {
      const confirmed = await confirmWithSwal({
        title:
          action === "activate"
            ? t("adminCampaigns.activateTitle")
            : t("adminCampaigns.endTitle"),
        text:
          action === "activate"
            ? t("adminCampaigns.activateMessage")
            : t("adminCampaigns.endMessage"),
        confirmButtonText:
          action === "activate"
            ? t("adminCampaigns.activate")
            : t("adminCampaigns.end"),
        cancelButtonText: t("common.cancel"),
        variant: action === "end" ? "warning" : "success",
        buttonSize: "admin",
      });
      if (!confirmed) return;
    }

    setSaving(true);
    try {
      if (action === "activate") {
        await campaignService.activate(campaignId);
        toast.success(t("adminCampaigns.activateSuccess"));
      } else if (action === "end") {
        await campaignService.end(campaignId);
        toast.success(t("adminCampaigns.endSuccess"));
      } else {
        await campaignService.cancel(campaignId, {
          reason: reason?.trim() || t("adminCampaigns.defaultCancelReason"),
        });
        toast.success(t("adminCampaigns.cancelSuccess"));
      }
      void refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen">
      <AdminHeader
        icon={Sparkles}
        title={t("adminPromotions.title")}
        actions={
          tab === "campaigns" ? (
            <button
              type="button"
              onClick={handleCreate}
              className={adminPrimaryClass}
            >
              {t("adminCampaigns.create")}
            </button>
          ) : undefined
        }
      />

      <div className="mb-5 inline-flex rounded-xl border border-gray-400 bg-slate-800/80 p-1">
        {(
          [
            { key: "flash-sales", labelKey: "adminPromotions.tabFlashSales" },
            { key: "campaigns", labelKey: "adminPromotions.tabCampaigns" },
          ] as const
        ).map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => switchTab(entry.key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              tab === entry.key
                ? "bg-purple-500/40 text-white"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
            }`}
          >
            {t(entry.labelKey)}
          </button>
        ))}
      </div>

      {tab === "flash-sales" ? (
        <AdminFlashSalesPanel />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <FilterDropdown
              label={t("common.status")}
              value={filter}
              onChange={(value) => setFilter(value as CampaignStatus)}
              options={statusOptions}
            />
          </div>

          {loading ? (
            <div className="flex justify-center rounded-2xl border border-gray-500 bg-white/[0.03] p-12">
              <Loader2 className="animate-spin text-purple-300" size={28} />
            </div>
          ) : campaigns.length > 0 ? (
            <div className="grid grid-cols-1 gap-4">
              {campaigns.map((campaign) => {
                const budgetUsed =
                  ((campaign.budget - campaign.budgetRemaining) /
                    campaign.budget) *
                  100;

                return (
                  <div
                    key={campaign.campaignId}
                    className="rounded-2xl border border-gray-500 bg-white/[0.04] p-5 transition-colors hover:border-purple-400/40"
                  >
                    <div className="mb-4 flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2">
                          <Sparkles size={20} className="text-purple-300" />
                        </div>
                        <div>
                          <h3 className="text-lg font-semibold text-white">
                            {campaign.name}
                          </h3>
                          <p className="text-xs text-slate-400">
                            {campaign.type}
                          </p>
                        </div>
                      </div>
                      <AdminPill tone={STATUS_TONE[campaign.status]}>
                        {t(STATUS_CONFIG[campaign.status].labelKey)}
                      </AdminPill>
                    </div>

                    <div className="mb-4 space-y-3">
                      <div className="flex items-center gap-2 text-sm">
                        <DollarSign size={16} className="text-slate-500" />
                        <span className="text-slate-400">
                          {t("adminCampaigns.budget")}:
                        </span>
                        <span className="font-semibold text-white">
                          {formatCurrency(
                            campaign.budget,
                            campaign.currency,
                            locale,
                          )}
                        </span>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
                          <span>{t("adminCampaigns.used")}</span>
                          <span>{budgetUsed.toFixed(1)}%</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-white/10">
                          <div
                            className="h-2 rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-500"
                            style={{ width: `${Math.min(budgetUsed, 100)}%` }}
                          />
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          {t("adminCampaigns.remaining")}:{" "}
                          {formatCurrency(
                            campaign.budgetRemaining,
                            campaign.currency,
                            locale,
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-sm text-slate-400">
                        <Calendar size={16} className="text-slate-500" />
                        <span>
                          {formatDate(campaign.startDate, locale)} →{" "}
                          {formatDate(campaign.endDate, locale)}
                        </span>
                      </div>

                      {campaign.minOrderValue && (
                        <div className="flex items-center gap-2 text-sm text-slate-400">
                          <Tag size={16} className="text-slate-500" />
                          <span>
                            {t("adminCampaigns.minimumOrder")}:{" "}
                            {formatCurrency(
                              campaign.minOrderValue,
                              campaign.currency,
                              locale,
                            )}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-500/60 pt-4">
                      <Button
                        variant="outline"
                        className={adminOutlineClass}
                        size="admin"
                        onClick={() =>
                          router.push(
                            `/admin/promotions/campaigns/${campaign.campaignId}/vouchers`,
                          )
                        }
                      >
                        {t("adminCampaigns.viewVouchers")}
                      </Button>
                      {(campaign.status === "DRAFT" ||
                        campaign.status === "SCHEDULED") && (
                        <Button
                          variant="success"
                          size="admin"
                          onClick={() =>
                            void runLifecycleAction(
                              campaign.campaignId,
                              "activate",
                            )
                          }
                        >
                          {t("adminCampaigns.activate")}
                        </Button>
                      )}
                      {campaign.status === "RUNNING" && (
                        <Button
                          variant="warning"
                          size="admin"
                          onClick={() =>
                            void runLifecycleAction(campaign.campaignId, "end")
                          }
                        >
                          {t("adminCampaigns.end")}
                        </Button>
                      )}
                      {(campaign.status === "DRAFT" ||
                        campaign.status === "SCHEDULED" ||
                        campaign.status === "RUNNING") && (
                        <Button
                          variant="danger"
                          size="admin"
                          onClick={() =>
                            void runLifecycleAction(
                              campaign.campaignId,
                              "cancel",
                            )
                          }
                        >
                          {t("adminCampaigns.cancel")}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <AdminEmpty
              icon={Sparkles}
              title={t("adminCampaigns.emptyTitle")}
              description={t("adminCampaigns.emptyDescription")}
              action={
                <button
                  type="button"
                  onClick={handleCreate}
                  className={adminPrimaryClass}
                >
                  {t("adminCampaigns.create")}
                </button>
              }
            />
          )}
        </>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t("adminCampaigns.createTitle")}
        size="lg"
      >
        <div className="space-y-4">
          <Input
            label={t("adminCampaigns.name")}
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder={t("adminCampaigns.namePlaceholder")}
          />

          <Select
            label={t("adminCampaigns.type")}
            value={formData.type}
            onChange={(val) =>
              setFormData({ ...formData, type: val as CampaignType })
            }
            options={campaignTypeOptions}
          />

          <div className="grid grid-cols-2 gap-4">
            <Input
              type="number"
              label={t("adminCampaigns.budgetRequired")}
              value={formData.budget}
              onChange={(e) =>
                setFormData({ ...formData, budget: parseFloat(e.target.value) })
              }
              min={0}
            />
            <Select
              label={t("adminCampaigns.currency")}
              value={formData.currency}
              onChange={(val) => setFormData({ ...formData, currency: val })}
              options={[
                { value: "VND", label: "VND" },
                { value: "USD", label: "USD" },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              type="datetime-local"
              label={t("adminCampaigns.startDate")}
              value={formData.startDate}
              onChange={(e) =>
                setFormData({ ...formData, startDate: e.target.value })
              }
            />
            <Input
              type="datetime-local"
              label={t("adminCampaigns.endDate")}
              value={formData.endDate}
              onChange={(e) =>
                setFormData({ ...formData, endDate: e.target.value })
              }
            />
          </div>

          <Input
            type="number"
            label={t("adminCampaigns.minimumOrderOptional")}
            value={formData.minOrderValue || ""}
            onChange={(e) =>
              setFormData({
                ...formData,
                minOrderValue: e.target.value
                  ? parseFloat(e.target.value)
                  : null,
              })
            }
            min={0}
          />

          <div className="grid grid-cols-2 gap-4">
            <Input
              type="number"
              label={t("adminCampaigns.maxClaims")}
              value={formData.maxClaimsPerUser || ""}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  maxClaimsPerUser: e.target.value
                    ? parseInt(e.target.value)
                    : null,
                })
              }
              min={1}
            />
            <Input
              type="number"
              label={t("adminCampaigns.maxUses")}
              value={formData.maxUsesPerVoucher || ""}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  maxUsesPerVoucher: e.target.value
                    ? parseInt(e.target.value)
                    : null,
                })
              }
              min={1}
            />
          </div>

          <Button
            size="admin"
            onClick={handleSave}
            className={`${adminPrimaryClass} w-full`}
            loading={saving}
            disabled={!formData.name || formData.budget <= 0}
          >
            {t("adminCampaigns.create")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminCampaignsPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN"]}>
      <Suspense fallback={null}>
        <AdminCampaignsInner />
      </Suspense>
    </AuthGuard>
  );
}
