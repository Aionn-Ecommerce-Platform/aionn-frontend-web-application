"use client";

import { useMemo, useState } from "react";
import {
  Shield,
  Key,
  Smartphone,
  Clock,
  AlertTriangle,
  Trash2,
  Loader2,
  ChevronDown,
  LogOut,
  Check,
} from "lucide-react";
import toast from "react-hot-toast";
import { Button, Badge, Switch } from "@/shared/ui";
import MemberPageLayout from "@/components/layout/MemberPageLayout";
import AuthGuard from "@/components/auth/AuthGuard";
import { MfaModal, PasswordModal, DisableMfaModal } from "./SecurityModals";
import { SecurityConfirmations } from "./SecurityConfirmations";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "@/hooks";
import { qk } from "@/lib/query-keys";
import { authService, securityService, userService } from "@/lib/services";
import { agentIdentityService } from "@/lib/services/agent-identity.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { useAuthStore } from "@/stores/auth.store";
import { formatDateTime } from "@/shared/lib/utils";
import type { MfaSetup } from "@/types";
import {
  groupSessions,
  parseSessionUserAgent,
  type SessionGroup,
} from "@/lib/domain/security-sessions";

const AUDIT_EVENT_META: Record<string, { labelKey: string }> = {
  PASSWORD_CHANGED: {
    labelKey: "security.auditEvents.passwordChanged",
  },
  PASSWORD_RESET_REQUESTED: {
    labelKey: "security.auditEvents.passwordResetRequested",
  },
  PASSWORD_RESET_COMPLETED: {
    labelKey: "security.auditEvents.passwordResetCompleted",
  },
  MFA_SETUP_INITIATED: {
    labelKey: "security.auditEvents.mfaSetupInitiated",
  },
  MFA_ENABLED: {
    labelKey: "security.auditEvents.mfaEnabled",
  },
  MFA_DISABLED: {
    labelKey: "security.auditEvents.mfaDisabled",
  },
  MFA_BACKUP_CODES_REGENERATED: {
    labelKey: "security.auditEvents.mfaBackupCodesRegenerated",
  },
  AGENT_SUSPENDED: {
    labelKey: "security.auditEvents.agentSuspended",
  },
  AGENT_ACTIVATED: {
    labelKey: "security.auditEvents.agentActivated",
  },
};

const AUDIT_WINDOW_DAYS = 5;

function SecurityInner() {
  const { t, locale } = useTranslation();
  const currentSessionId = useAuthStore((s) => s.tokens?.sessionId);
  const userStatus = useAuthStore((s) => s.user?.status);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const pendingDeletion = userStatus === "PENDING_DELETION";

  const qc = useQueryClient();
  const sessionQuery = useQuery({
    queryKey: qk.sessions,
    queryFn: () => authService.listSessions(),
  });
  const sessions = {
    data: sessionQuery.data,
    loading: sessionQuery.isLoading,
    refetch: () => qc.invalidateQueries({ queryKey: qk.sessions }),
  };
  const auditLogQuery = useQuery({
    queryKey: qk.auditLogs,
    queryFn: () => securityService.auditLogs(),
  });
  const auditLogs = {
    data: auditLogQuery.data,
    loading: auditLogQuery.isLoading,
  };
  const mfaQuery = useQuery({
    queryKey: qk.mfaState,
    queryFn: () => securityService.mfaState(),
  });
  const [auditCutoff] = useState(
    () => Date.now() - AUDIT_WINDOW_DAYS * 24 * 60 * 60 * 1000,
  );
  const recentAuditLogs = useMemo(
    () =>
      (auditLogs.data ?? [])
        .filter((log) => new Date(log.timestamp).getTime() >= auditCutoff)
        .slice(0, 10),
    [auditLogs.data, auditCutoff],
  );

  const hasAgentAuditEvents = recentAuditLogs.some(
    (log) =>
      log.eventType === "AGENT_SUSPENDED" ||
      log.eventType === "AGENT_ACTIVATED",
  );
  const agentQuery = useQuery({
    queryKey: qk.agentIdentities,
    queryFn: () => agentIdentityService.list(),
    enabled: hasAgentAuditEvents,
  });
  const agentNames = useMemo(
    () =>
      new Map(
        (agentQuery.data ?? []).map((agent) => [agent.agentId, agent.name]),
      ),
    [agentQuery.data],
  );

  const [sessionsOpen, setSessionsOpen] = useState(true);
  const [auditOpen, setAuditOpen] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdLoading, setPwdLoading] = useState(false);

  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [mfaStep, setMfaStep] = useState<"password" | "scan">("password");
  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaSetup, setMfaSetup] = useState<MfaSetup | null>(null);
  const [mfaLoading, setMfaLoading] = useState(false);

  const [disableMfaOpen, setDisableMfaOpen] = useState(false);
  const [disableMfaPassword, setDisableMfaPassword] = useState("");
  const [disableMfaCode, setDisableMfaCode] = useState("");
  const [disableMfaLoading, setDisableMfaLoading] = useState(false);

  const [revokeGroupKey, setRevokeGroupKey] = useState<string | null>(null);
  const [revokeAllOpen, setRevokeAllOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [cancelDeletionOpen, setCancelDeletionOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  async function handleChangePassword() {
    if (newPwd !== confirmPwd) {
      toast.error(t("security.passwordMismatch"));
      return;
    }
    setPwdLoading(true);
    try {
      await securityService.changePassword(currentPwd, newPwd);
      toast.success(t("security.passwordChanged"));
      setPwdModalOpen(false);
      setCurrentPwd("");
      setNewPwd("");
      setConfirmPwd("");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPwdLoading(false);
    }
  }

  async function handleMfaSetup() {
    setMfaLoading(true);
    try {
      const setup = await securityService.setupMfa(mfaPassword);
      setMfaSetup(setup);
      setMfaStep("scan");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setMfaLoading(false);
    }
  }

  async function handleMfaEnable() {
    setMfaLoading(true);
    try {
      await securityService.enableMfa(mfaPassword, mfaCode.trim());
      toast.success(t("security.mfaEnabled"));
      void qc.invalidateQueries({ queryKey: qk.mfaState });
      setMfaModalOpen(false);
      setMfaSetup(null);
      setMfaPassword("");
      setMfaCode("");
      setMfaStep("password");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setMfaLoading(false);
    }
  }

  async function handleMfaDisable() {
    setDisableMfaLoading(true);
    try {
      await securityService.disableMfa(
        disableMfaPassword,
        disableMfaCode.trim(),
      );
      toast.success(t("security.mfaDisabled"));
      void qc.invalidateQueries({ queryKey: qk.mfaState });
      setDisableMfaOpen(false);
      setDisableMfaPassword("");
      setDisableMfaCode("");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDisableMfaLoading(false);
    }
  }

  async function handleRevokeGroup(group: SessionGroup) {
    setActionLoading(true);
    try {
      const targets = group.all.filter((s) => s.sessionId !== currentSessionId);
      await Promise.all(
        targets.map((s) => authService.revokeSession(s.sessionId)),
      );
      toast.success(t("security.sessionRevoked"));
      void sessions.refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setActionLoading(false);
      setRevokeGroupKey(null);
    }
  }

  async function handleLogoutAll() {
    setActionLoading(true);
    try {
      const result = await authService.logoutAll();
      toast.success(
        t("security.logoutAllSuccess").replace(
          "{count}",
          String(result.revokedSessions),
        ),
      );
      void sessions.refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setActionLoading(false);
      setRevokeAllOpen(false);
    }
  }

  async function handleRequestDeletion(payload?: {
    password: string;
    mfaCode?: string;
  }) {
    setActionLoading(true);
    try {
      await userService.requestAccountDeletion(payload);

      toast.success(t("security.deleteRequested"));

      await refreshProfile();
      setDeleteAccountOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCancelDeletion() {
    setActionLoading(true);
    try {
      await userService.cancelAccountDeletion();
      toast.success(t("security.deleteCancelled"));
      await refreshProfile();
      setDeleteAccountOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setActionLoading(false);
      setCancelDeletionOpen(false);
    }
  }

  const sessionGroups = groupSessions(sessions.data ?? [], currentSessionId);
  const visibleSessionGroups = sessionGroups.slice(0, 5);

  return (
    <MemberPageLayout>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-950 tracking-tight">
          {t("security.title")}
        </h1>
      </div>

      <div className="space-y-6">
        <div className="overflow-hidden rounded-2xl border border-gray-400 bg-white shadow-xs">
          <div className="divide-y divide-gray-300">
            <div className="p-6 sm:p-7">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl text-brand flex items-center justify-center shrink-0">
                    <Key size={20} />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-gray-950">
                      {t("security.passwordTitle")}
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                      {t("security.passwordDesc")}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPwdModalOpen(true)}
                  className="rounded-xl border-gray-400 hover:border-brand hover:text-brand font-semibold shrink-0"
                >
                  {t("security.changePassword")}
                </Button>
              </div>
            </div>

            <div className="p-6 sm:p-7">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl text-brand flex items-center justify-center shrink-0">
                    <Smartphone size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm sm:text-base font-bold text-gray-950">
                        {t("security.mfaTitle")}
                      </h3>
                      {mfaQuery.data?.mfaEnabled && (
                        <Badge variant="success">
                          {t("security.mfaEnabled")}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                      {t("security.mfaDesc")}
                    </p>
                  </div>
                </div>
                {mfaQuery.isLoading ? (
                  <Loader2
                    className="animate-spin text-brand shrink-0"
                    size={20}
                  />
                ) : (
                  <Switch
                    ariaLabel={t("security.mfaTitle")}
                    checked={Boolean(mfaQuery.data?.mfaEnabled)}
                    disabled={mfaLoading || disableMfaLoading}
                    onChange={(checked) => {
                      if (checked) {
                        setMfaPassword("");
                        setMfaCode("");
                        setMfaStep("password");
                        setMfaSetup(null);
                        setMfaModalOpen(true);
                      } else {
                        setDisableMfaPassword("");
                        setDisableMfaCode("");
                        setDisableMfaOpen(true);
                      }
                    }}
                  />
                )}
              </div>
            </div>

            <div className="overflow-hidden">
              <button
                type="button"
                onClick={() => setSessionsOpen((value) => !value)}
                aria-expanded={sessionsOpen}
                className="flex w-full cursor-pointer items-center gap-3.5 p-6 text-left sm:p-7"
              >
                <ChevronDown
                  size={18}
                  className={`shrink-0 text-gray-400 transition-transform ${
                    sessionsOpen ? "rotate-180" : ""
                  }`}
                />
                <div className="w-10 h-10 rounded-xl text-brand flex items-center justify-center shrink-0">
                  <Shield size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-bold text-gray-950">
                    {t("security.sessionsTitle")}
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                    {t("security.sessionsDesc")}
                  </p>
                </div>
              </button>
              {sessionsOpen && (
                <div className="border-t border-gray-300 px-6 pb-6 pt-5 sm:px-7 sm:pb-7">
                  {sessions.loading ? (
                    <div className="py-8 flex justify-center">
                      <Loader2 className="animate-spin text-brand" size={24} />
                    </div>
                  ) : sessions.data && sessions.data.length > 0 ? (
                    <div>
                      <div className="mb-3 flex justify-end">
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setRevokeAllOpen(true)}
                        >
                          {t("security.logoutAll")}
                        </Button>
                      </div>
                      <div className="divide-y divide-gray-300">
                        {visibleSessionGroups.map((g) => {
                          const device = parseSessionUserAgent(
                            g.latest.userAgent,
                          );
                          const deviceLabel =
                            device.browser && device.os
                              ? t("security.deviceOnOs", {
                                  browser: device.browser,
                                  os: device.os,
                                })
                              : (device.browser ??
                                device.os ??
                                t("security.unknownDevice"));
                          const lastTs =
                            g.latest.lastActiveAt ?? g.latest.createdAt;
                          return (
                            <div
                              key={g.key}
                              className="flex flex-col gap-4 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-gray-900">
                                  {deviceLabel}
                                </p>
                                <p className="mt-0.5 text-xs text-gray-500">
                                  {t("security.lastActive", {
                                    date: formatDateTime(
                                      lastTs,
                                      locale === "vi" ? "vi-VN" : "en-US",
                                    ),
                                  })}
                                </p>
                              </div>
                              {g.containsCurrent ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                                  <Check size={12} />
                                  {t("security.currentSession")}
                                </span>
                              ) : (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setRevokeGroupKey(g.key)}
                                  className="shrink-0 px-0 py-0 text-xs font-semibold text-red-600 hover:bg-transparent hover:text-red-700 hover:underline"
                                >
                                  <LogOut size={12} className="mr-1" />
                                  {t("security.revoke")}
                                </Button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 py-2">
                      {t("security.noSessions")}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="overflow-hidden">
              <button
                type="button"
                onClick={() => setAuditOpen((value) => !value)}
                aria-expanded={auditOpen}
                className="flex w-full cursor-pointer items-center gap-3.5 p-6 text-left sm:p-7"
              >
                <ChevronDown
                  size={18}
                  className={`shrink-0 text-gray-400 transition-transform ${
                    auditOpen ? "rotate-180" : ""
                  }`}
                />
                <div className="w-10 h-10 rounded-xl text-brand flex items-center justify-center shrink-0">
                  <Clock size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-bold text-gray-950">
                    {t("security.auditTitle")}
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                    {t("security.auditDesc")}
                  </p>
                </div>
              </button>
              {auditOpen && (
                <div className="border-t border-gray-300 px-6 pb-6 pt-5 sm:px-7 sm:pb-7">
                  {auditLogs.loading ? (
                    <div className="py-8 flex justify-center">
                      <Loader2 className="animate-spin text-brand" size={24} />
                    </div>
                  ) : recentAuditLogs.length > 0 ? (
                    <div className="divide-y divide-gray-300">
                      {recentAuditLogs.map((log) => {
                        const meta = AUDIT_EVENT_META[log.eventType];
                        const isAgentEvent =
                          log.eventType === "AGENT_SUSPENDED" ||
                          log.eventType === "AGENT_ACTIVATED";
                        const agentId = isAgentEvent
                          ? (log.deviceId ??
                            log.description?.match(
                              /Agent (?:suspended|resumed):\s*(\S+)/i,
                            )?.[1] ??
                            null)
                          : null;
                        const label =
                          isAgentEvent && agentId
                            ? t(
                                log.eventType === "AGENT_SUSPENDED"
                                  ? "security.auditEvents.agentSuspendedNamed"
                                  : "security.auditEvents.agentActivatedNamed",
                                {
                                  name:
                                    agentNames.get(agentId) ??
                                    t("security.auditAgentFallback", {
                                      id: agentId.slice(-6),
                                    }),
                                },
                              )
                            : t(
                                meta?.labelKey ??
                                  "security.auditEvents.unknown",
                              );
                        return (
                          <div
                            key={log.auditId}
                            className="flex flex-col gap-1.5 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                          >
                            <p className="min-w-0 text-sm font-semibold text-gray-900">
                              {label}
                            </p>
                            <span className="shrink-0 text-xs text-gray-500">
                              {formatDateTime(
                                log.timestamp,
                                locale === "vi" ? "vi-VN" : "en-US",
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 py-2">
                      {t("security.noRecentActivity")}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-400 bg-white shadow-xs p-6 sm:p-7">
          <div className="flex items-center gap-3.5 mb-5 border-b border-gray-100 pb-4">
            <div className="w-10 h-10 rounded-xl text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle size={20} className="stroke-[2.2]" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-gray-950">
                {t("security.dangerTitle")}
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                {t("security.dangerDesc")}
              </p>
            </div>
          </div>
          {pendingDeletion ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm font-semibold text-amber-900">
                {t("security.pendingDeletionTitle")}
              </p>
              <p className="text-xs text-amber-700 mt-1 mb-3">
                {t("security.pendingDeletionDesc")}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCancelDeletionOpen(true)}
                className="rounded-xl"
              >
                {t("security.cancelDeletion")}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  {t("security.deleteAccount")}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {t("security.deleteAccountDesc")}
                </p>
              </div>
              <Button
                variant="danger"
                size="sm"
                onClick={() => setDeleteAccountOpen(true)}
                className="rounded-xl shrink-0 flex items-center gap-1.5 font-semibold shadow-xs"
              >
                <Trash2 size={15} />
                {t("security.requestDeletion")}
              </Button>
            </div>
          )}
        </div>
      </div>

      <PasswordModal
        open={pwdModalOpen}
        current={currentPwd}
        password={newPwd}
        confirmation={confirmPwd}
        loading={pwdLoading}
        onClose={() => setPwdModalOpen(false)}
        onCurrent={setCurrentPwd}
        onPassword={setNewPwd}
        onConfirmation={setConfirmPwd}
        onSubmit={handleChangePassword}
      />
      <MfaModal
        open={mfaModalOpen}
        step={mfaStep}
        password={mfaPassword}
        code={mfaCode}
        secret={mfaSetup?.secret}
        otpauthUri={mfaSetup?.otpauthUri}
        loading={mfaLoading}
        onClose={() => {
          setMfaModalOpen(false);
          setMfaStep("password");
          setMfaSetup(null);
          setMfaPassword("");
          setMfaCode("");
        }}
        onPassword={setMfaPassword}
        onCode={setMfaCode}
        onSetup={handleMfaSetup}
        onEnable={handleMfaEnable}
      />
      <DisableMfaModal
        open={disableMfaOpen}
        password={disableMfaPassword}
        code={disableMfaCode}
        loading={disableMfaLoading}
        onClose={() => {
          setDisableMfaOpen(false);
          setDisableMfaPassword("");
          setDisableMfaCode("");
        }}
        onPassword={setDisableMfaPassword}
        onCode={setDisableMfaCode}
        onConfirm={handleMfaDisable}
      />
      <SecurityConfirmations
        revokeOpen={revokeGroupKey !== null}
        revokeAllOpen={revokeAllOpen}
        deleteOpen={deleteAccountOpen}
        cancelDeleteOpen={cancelDeletionOpen}
        loading={actionLoading}
        mfaEnabled={Boolean(mfaQuery.data?.mfaEnabled)}
        closeRevoke={() => setRevokeGroupKey(null)}
        confirmRevoke={() => {
          if (!revokeGroupKey || !sessions.data) return;
          const group = groupSessions(sessions.data, currentSessionId).find(
            (item) => item.key === revokeGroupKey,
          );
          if (group) void handleRevokeGroup(group);
        }}
        closeRevokeAll={() => setRevokeAllOpen(false)}
        confirmRevokeAll={handleLogoutAll}
        closeDelete={() => setDeleteAccountOpen(false)}
        confirmDelete={handleRequestDeletion}
        closeCancelDelete={() => setCancelDeletionOpen(false)}
        confirmCancelDelete={handleCancelDeletion}
      />
    </MemberPageLayout>
  );
}

export default function SecurityPage() {
  return (
    <AuthGuard>
      <SecurityInner />
    </AuthGuard>
  );
}
