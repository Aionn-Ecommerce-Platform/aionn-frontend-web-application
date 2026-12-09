"use client";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  Loader2,
  Copy,
  Pause,
  Play,
  Pencil,
  Trash2,
  Check,
  CheckCircle2,
  AlertTriangle,
  Eye,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { Button, Modal } from "@/shared/ui";
import {
  agentIdentityService,
  type AgentIdentityResponse,
} from "@/lib/services/agent-identity.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatDateTime } from "@/shared/lib/utils";
import { useTranslation } from "@/hooks";
const statusConfig: Record<
  AgentIdentityResponse["status"],
  { labelKey: string; badgeClass: string }
> = {
  ACTIVE: {
    labelKey: "statuses.agent.ACTIVE",
    badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-700",
  },
  SUSPENDED: {
    labelKey: "statuses.agent.SUSPENDED",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-700",
  },
  REVOKED: {
    labelKey: "statuses.agent.REVOKED",
    badgeClass: "border-rose-300 bg-rose-50 text-rose-700",
  },
};

/**
 * User-facing permission list. Values are the legacy names the backend
 * understands; labels never expose internal scope names.
 */
const PERMISSION_OPTIONS: {
  key: string;
  labelKey: string;
  descriptionKey: string;
}[] = [
  {
    key: "scope:basic",
    labelKey: "agentIdentities.permissionLabels.BASIC",
    descriptionKey: "agentIdentities.permissionDescriptions.BASIC",
  },
  {
    key: "READ_CART",
    labelKey: "agentIdentities.permissionLabels.READ_CART",
    descriptionKey: "agentIdentities.permissionDescriptions.READ_CART",
  },
  {
    key: "WRITE_CART",
    labelKey: "agentIdentities.permissionLabels.WRITE_CART",
    descriptionKey: "agentIdentities.permissionDescriptions.WRITE_CART",
  },
  {
    key: "PLACE_ORDERS",
    labelKey: "agentIdentities.permissionLabels.PLACE_ORDERS",
    descriptionKey: "agentIdentities.permissionDescriptions.PLACE_ORDERS",
  },
  {
    key: "READ_ORDERS",
    labelKey: "agentIdentities.permissionLabels.READ_ORDERS",
    descriptionKey: "agentIdentities.permissionDescriptions.READ_ORDERS",
  },
  {
    key: "READ_PROFILE",
    labelKey: "agentIdentities.permissionLabels.READ_PROFILE",
    descriptionKey: "agentIdentities.permissionDescriptions.READ_PROFILE",
  },
  {
    key: "scope:full",
    labelKey: "agentIdentities.permissionLabels.FULL",
    descriptionKey: "agentIdentities.permissionDescriptions.FULL",
  },
];

const PERMISSION_ALIASES: Record<string, string> = {
  "ucp.cart.read": "READ_CART",
  "ucp.checkout.read": "READ_CART",
  "ucp.cart.write": "WRITE_CART",
  "ucp.checkout.write": "WRITE_CART",
  "ucp.checkout.complete": "PLACE_ORDERS",
  "ucp.order.read": "READ_ORDERS",
  "ucp.identity.link": "READ_PROFILE",
  "ucp.full": "scope:full",
  "*": "scope:full",
};

const PERMISSION_KEYS = new Set(PERMISSION_OPTIONS.map((option) => option.key));

function normalizePermissionList(permissions: string[]): string[] {
  const result = new Set<string>();
  for (const permission of permissions) {
    const key = PERMISSION_ALIASES[permission] ?? permission;
    if (PERMISSION_KEYS.has(key)) result.add(key);
  }
  return [...result];
}

function permissionLabel(
  permission: string,
  t: (key: string) => string,
): string {
  const canonical = PERMISSION_ALIASES[permission] ?? permission;
  const option = PERMISSION_OPTIONS.find((item) => item.key === canonical);
  return option
    ? t(option.labelKey)
    : t("agentIdentities.permissionLabels.OTHER");
}

const AGENT_AUDIT_LABELS: Record<string, string> = {
  AGENT_SUSPENDED: "agentIdentities.auditEvents.suspended",
  AGENT_ACTIVATED: "agentIdentities.auditEvents.resumed",
};

export function AgentRow({
  agent,
  onEditPermissions,
  onSuspend,
  onResume,
  onRevoke,
  onDetail,
  suspendPending,
  resumePending,
}: {
  agent: AgentIdentityResponse;
  onEditPermissions: () => void;
  onSuspend: () => void;
  onResume: () => void;
  onRevoke: () => void;
  onDetail: () => void;
  suspendPending: boolean;
  resumePending: boolean;
}) {
  const { t, locale } = useTranslation();
  const cfg = statusConfig[agent.status];
  const isLive = agent.status === "ACTIVE";
  const canEdit = agent.status !== "REVOKED";

  return (
    <tr className="border-b border-gray-200 transition-colors last:border-0 hover:bg-gray-50/70">
      <td className="px-5 py-4 text-center">
        <p className="text-sm font-bold text-gray-950">{agent.name}</p>
      </td>
      <td className="whitespace-nowrap px-5 py-4 text-center">
        <span
          className={`inline-flex items-center whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${cfg.badgeClass}`}
        >
          {t(cfg.labelKey)}
        </span>
      </td>
      <td className="whitespace-nowrap px-5 py-4 text-center">
        <p className="text-sm text-gray-600">
          {formatDateTime(agent.createdAt, locale)}
        </p>
        {agent.suspendedAt && (
          <p className="mt-0.5 text-xs text-gray-400">
            {t("agentIdentities.suspendedAt", {
              date: formatDateTime(agent.suspendedAt, locale),
            })}
          </p>
        )}
      </td>
      <td className="whitespace-nowrap px-5 py-4">
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={onDetail}
            title={t("agentIdentities.viewDetail")}
            aria-label={t("agentIdentities.viewDetail")}
            className="rounded-lg p-2 text-sky-600 transition-colors cursor-pointer hover:text-sky-700"
          >
            <Eye size={16} />
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={onEditPermissions}
              title={t("agentIdentities.editPermissions")}
              aria-label={t("agentIdentities.editPermissions")}
              className="rounded-lg p-2 text-brand transition-colors cursor-pointer hover:text-brand-strong"
            >
              <Pencil size={16} />
            </button>
          )}
          {isLive && (
            <button
              type="button"
              onClick={onSuspend}
              disabled={suspendPending}
              title={t("agentIdentities.suspend")}
              aria-label={t("agentIdentities.suspend")}
              className="rounded-lg p-2 text-amber-600 transition-colors cursor-pointer hover:text-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {suspendPending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Pause size={16} />
              )}
            </button>
          )}
          {agent.status === "SUSPENDED" && (
            <button
              type="button"
              onClick={onResume}
              disabled={resumePending}
              title={t("agentIdentities.resume")}
              aria-label={t("agentIdentities.resume")}
              className="rounded-lg p-2 text-emerald-600 transition-colors cursor-pointer hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {resumePending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Play size={16} />
              )}
            </button>
          )}
          {agent.status !== "REVOKED" && (
            <button
              type="button"
              onClick={onRevoke}
              title={t("agentIdentities.revoke")}
              aria-label={t("agentIdentities.revoke")}
              className="rounded-lg p-2 text-red-600 transition-colors cursor-pointer hover:text-red-700"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

export function AgentDetailModal({
  agent,
  onClose,
}: {
  agent: AgentIdentityResponse;
  onClose: () => void;
}) {
  const { t, locale } = useTranslation();
  const cfg = statusConfig[agent.status];
  const { data: auditLogs, isLoading: auditLoading } = useQuery({
    queryKey: ["agent-audit", agent.agentId],
    queryFn: () => agentIdentityService.auditLogs(agent.agentId),
  });
  const logs = auditLogs ?? [];

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("agentIdentities.detailTitle", { name: agent.name })}
      size="full"
    >
      <div className="flex min-h-[70vh] flex-col gap-6">
        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <p className="text-xs font-medium text-gray-500">
              {t("agentIdentities.tableStatus")}
            </p>
            <span
              className={`mt-1.5 inline-flex items-center whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${cfg.badgeClass}`}
            >
              {t(cfg.labelKey)}
            </span>
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500">
              {t("agentIdentities.tableCreated")}
            </p>
            <p className="mt-1 text-sm font-medium text-gray-900">
              {formatDateTime(agent.createdAt, locale)}
            </p>
          </div>
          {agent.suspendedAt && (
            <div>
              <p className="text-xs font-medium text-gray-500">
                {t("agentIdentities.suspendedAtLabel")}
              </p>
              <p className="mt-1 text-sm font-medium text-gray-900">
                {formatDateTime(agent.suspendedAt, locale)}
              </p>
            </div>
          )}
        </div>

        <div>
          <p className="text-xs font-medium text-gray-500">
            {t("agentIdentities.tablePermissions")}
          </p>
          {agent.permissions.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {agent.permissions.map((p) => (
                <span
                  key={p}
                  title={p}
                  className="rounded-md border border-gray-300 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-700"
                >
                  {permissionLabel(p, t)}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-sm text-gray-400">
              {t("agentIdentities.noPermissions")}
            </p>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <p className="text-xs font-medium text-gray-500">
            {t("agentIdentities.audit")}
          </p>
          {auditLoading ? (
            <div className="flex justify-center py-3">
              <Loader2 size={18} className="animate-spin text-brand" />
            </div>
          ) : logs.length === 0 ? (
            <p className="mt-1 text-sm text-gray-400">
              {t("agentIdentities.noActivity")}
            </p>
          ) : (
            <div className="mt-2 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {logs.map((log) => {
                const labelKey = AGENT_AUDIT_LABELS[log.action];
                return (
                  <div
                    key={log.logId}
                    className="rounded-lg bg-gray-50 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-gray-900">
                        {labelKey ? t(labelKey) : log.action}
                      </span>
                      <span className="shrink-0 text-gray-400">
                        {formatDateTime(log.timestamp, locale)}
                      </span>
                    </div>
                    {!labelKey && log.details && (
                      <p className="mt-1 text-gray-500">{log.details}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>
            {t("common.close")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function CreateModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (agent: AgentIdentityResponse) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const mutation = useMutation({
    mutationFn: () => agentIdentityService.create({ name: name.trim() }),
    onSuccess: (agent) => {
      toast.success(t("agentIdentities.createSuccess"));
      onCreated(agent);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Modal isOpen onClose={onClose} title={t("agentIdentities.createTitle")}>
      <div className="space-y-4">
        <div>
          <label
            htmlFor="agent-name"
            className="block text-xs font-medium text-gray-700 mb-1"
          >
            {t("agentIdentities.name")}
          </label>
          <input
            id="agent-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("agentIdentities.namePlaceholder")}
            className="w-full px-3 py-2 border border-gray-400 rounded-lg text-sm focus:border-brand focus:outline-none"
          />
          <p className="text-xs text-gray-400 mt-1">
            {t("agentIdentities.nameHelp")}
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {t("common.cancel")}
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={!name.trim()}
          >
            {t("common.create")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function ApiKeyModal({
  agent,
  onClose,
}: {
  agent: AgentIdentityResponse;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  function copyKey() {
    navigator.clipboard.writeText(agent.apiKey).then(() => {
      setCopied(true);
      toast.success(t("agentIdentities.copySuccess"));
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <Modal isOpen onClose={onClose} title={t("agentIdentities.apiKeyTitle")}>
      <div className="space-y-4">
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 flex items-start gap-2">
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
          <p>{t("agentIdentities.apiKeyWarning")}</p>
        </div>
        <div>
          <label
            htmlFor="agent-api-key"
            className="block text-xs font-medium text-gray-700 mb-1"
          >
            API Key
          </label>
          <div className="flex gap-2">
            <input
              id="agent-api-key"
              type="text"
              readOnly
              value={agent.apiKey}
              className="flex-1 px-3 py-2 border border-gray-400 rounded-lg text-xs font-mono bg-gray-50"
            />
            <Button onClick={copyKey} variant="outline">
              {copied ? (
                <CheckCircle2 size={14} className="text-green-600" />
              ) : (
                <Copy size={14} />
              )}
            </Button>
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={onClose}>{t("agentIdentities.savedClose")}</Button>
        </div>
      </div>
    </Modal>
  );
}

export function PermissionsModal({
  agent,
  onClose,
  onSuccess,
}: {
  agent: AgentIdentityResponse;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const [permissions, setPermissions] = useState<string[]>(() =>
    normalizePermissionList(agent.permissions),
  );

  const mutation = useMutation({
    mutationFn: () =>
      agentIdentityService.updatePermissions(agent.agentId, { permissions }),
    onSuccess: () => {
      toast.success(t("agentIdentities.permissionsSuccess"));
      onSuccess();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  function toggle(p: string) {
    setPermissions((prev) =>
      prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p],
    );
  }

  const selectedOptions = PERMISSION_OPTIONS.filter((option) =>
    permissions.includes(option.key),
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("agentIdentities.permissionsTitle")}
      size="full"
    >
      <div className="flex min-h-[60vh] flex-col gap-4">
        <div>
          <p className="text-xs font-medium text-gray-700 mb-2">
            {t("agentIdentities.permissionListLabel")}
          </p>
          {selectedOptions.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {selectedOptions.map((option) => (
                <span
                  key={option.key}
                  className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700"
                >
                  {t(option.labelKey)}
                  <button
                    type="button"
                    onClick={() => toggle(option.key)}
                    aria-label={t("agentIdentities.removePermission", {
                      name: t(option.labelKey),
                    })}
                    className="cursor-pointer rounded-full p-0.5 text-gray-400 transition-colors hover:bg-gray-200 hover:text-gray-700"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="grid auto-rows-fr gap-2 sm:grid-cols-2">
            {PERMISSION_OPTIONS.map((option) => {
              const active = permissions.includes(option.key);
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggle(option.key)}
                  className={`flex h-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? "cursor-pointer border-brand/40 bg-brand/5"
                      : "cursor-pointer border-gray-200 bg-white hover:border-gray-300"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      active
                        ? "border-brand bg-brand text-white"
                        : "border-gray-300 bg-white"
                    }`}
                  >
                    {active && <Check size={11} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-sm font-semibold text-gray-900">
                      {t(option.labelKey)}
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-gray-500">
                      {t(option.descriptionKey)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <p
            className={`mt-2 text-xs font-medium ${
              selectedOptions.length === 0 ? "text-red-600" : "text-gray-500"
            }`}
          >
            {t("agentIdentities.permissionRequired")}
          </p>
        </div>

        <div className="mt-auto flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            {t("common.cancel")}
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={permissions.length === 0}
          >
            {t("common.save")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
