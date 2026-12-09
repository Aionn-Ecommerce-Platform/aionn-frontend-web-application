"use client";

import { useState } from "react";
import { Filter, Loader2, Plus, Tags, X } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Button, Input, Modal, Switch as Toggle } from "@/shared/ui";
import { adminPrimaryClass } from "@/features/admin";
import { attributeTemplateService } from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import { useTranslation } from "@/hooks";
import type { CategoryTreeNode } from "@/types";

type LabelDraft = { vi: string; en: string };

interface NewAttributeRow {
  id: string;
  key: string;
  vi: string;
  en: string;
  filterable: boolean;
}

export function CategoryAttributesModal({
  category,
  onClose,
}: {
  category: CategoryTreeNode["category"] | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const categoryId = category?.categoryId;
  const queryKey = ["admin-category-attributes", categoryId];
  const { data: template, isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      try {
        return await attributeTemplateService.getByCategory(categoryId!);
      } catch {
        return null;
      }
    },
    enabled: categoryId != null,
  });
  const [newRows, setNewRows] = useState<NewAttributeRow[]>([]);
  const [labelDrafts, setLabelDrafts] = useState<{
    templateId: string;
    values: Record<string, LabelDraft>;
  }>({ templateId: "", values: {} });
  const [saving, setSaving] = useState(false);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);

  const baseLabelDrafts =
    template != null
      ? Object.fromEntries(
          Object.keys(template.attributes).map((key) => [
            key,
            {
              vi: template.translations?.[key]?.vi ?? key,
              en: template.translations?.[key]?.en ?? key,
            },
          ]),
        )
      : {};
  const labels = {
    ...baseLabelDrafts,
    ...(labelDrafts.templateId === template?.templateId
      ? labelDrafts.values
      : {}),
  };

  function updateLabel(key: string, part: "vi" | "en", value: string) {
    setLabelDrafts((current) => {
      const values =
        current.templateId === template?.templateId
          ? { ...baseLabelDrafts, ...current.values }
          : baseLabelDrafts;
      return {
        templateId: template?.templateId ?? "",
        values: {
          ...values,
          [key]: {
            vi: part === "vi" ? value : (values[key]?.vi ?? ""),
            en: part === "en" ? value : (values[key]?.en ?? ""),
          },
        },
      };
    });
  }

  function addRow() {
    setNewRows((current) => [
      ...current,
      {
        id: `new-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        key: "",
        vi: "",
        en: "",
        filterable: true,
      },
    ]);
  }

  function updateRow(id: string, patch: Partial<NewAttributeRow>) {
    setNewRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  }

  function removeRow(id: string) {
    setNewRows((current) => current.filter((row) => row.id !== id));
  }

  function buildTranslations(
    entries: Array<{ key: string; vi: string; en: string }>,
  ) {
    const translations: Record<string, Record<string, string>> = {};
    for (const entry of entries) {
      const labels: Record<string, string> = {};
      if (entry.vi.trim()) labels.vi = entry.vi.trim();
      if (entry.en.trim()) labels.en = entry.en.trim();
      if (Object.keys(labels).length > 0) {
        translations[entry.key] = labels;
      }
    }
    return translations;
  }

  async function handleSave() {
    if (!categoryId) return;
    const existingKeys = new Set(
      template ? Object.keys(template.attributes) : [],
    );
    const seen = new Set<string>();
    const prepared = newRows.map((row) => ({
      ...row,
      key: row.key.trim(),
    }));
    for (const row of prepared) {
      if (!row.key) {
        toast.error(t("adminAttributeTemplates.attributeRequired"));
        return;
      }
      if (existingKeys.has(row.key) || seen.has(row.key)) {
        toast.error(t("adminAttributeTemplates.attributeExists"));
        return;
      }
      seen.add(row.key);
    }
    if (!template && prepared.length === 0) {
      toast.error(t("adminAttributeTemplates.attributeRequired"));
      return;
    }

    setSaving(true);
    try {
      let current = template;
      if (!current) {
        current = await attributeTemplateService.create({
          categoryId,
          attributeKeys: prepared.map((row) => row.key),
          translations: buildTranslations(prepared),
        });
      } else if (prepared.length > 0) {
        current = await attributeTemplateService.addAttributeKeys(
          current.templateId,
          prepared.map((row) => row.key),
          buildTranslations(prepared),
        );
      }

      const translationEntries = [
        ...Object.entries(labels).map(([key, value]) => ({
          key,
          vi: value.vi,
          en: value.en,
        })),
        ...prepared,
      ];
      current = await attributeTemplateService.updateTranslations(
        current.templateId,
        buildTranslations(translationEntries),
      );

      for (const row of prepared) {
        if (!row.filterable) {
          current = await attributeTemplateService.configureFilterable(
            current.templateId,
            { attributeKey: row.key, filterable: false },
          );
        }
      }

      qc.setQueryData(queryKey, current);
      setNewRows([]);
      setLabelDrafts({ templateId: "", values: {} });
      toast.success(t("adminAttributeTemplates.saveSuccess"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleFilterable(key: string, filterable: boolean) {
    if (!template) return;
    setUpdatingKey(key);
    try {
      const updated = await attributeTemplateService.configureFilterable(
        template.templateId,
        { attributeKey: key, filterable },
      );
      qc.setQueryData(queryKey, updated);
      toast.success(t("adminAttributeTemplates.filterableSuccess"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUpdatingKey(null);
    }
  }

  const attributeEntries: [string, boolean][] = template
    ? Object.entries(template.attributes)
    : [];

  return (
    <Modal
      isOpen={category != null}
      onClose={onClose}
      title={t("adminAttributeTemplates.title")}
      size="2xl"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-gray-400 bg-gray-50 p-3">
          <Tags size={18} className="mt-0.5 shrink-0 text-purple-600" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-gray-900">
              {category?.name}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="animate-spin text-purple-600" size={22} />
          </div>
        ) : (
          <>
            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <Filter size={14} />
                  {t("adminAttributeTemplates.attributes")}
                  <span className="text-xs font-normal text-gray-500">
                    ({attributeEntries.length})
                  </span>
                </h3>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={addRow}
                  aria-label={t("adminAttributeTemplates.addAttribute")}
                  title={t("adminAttributeTemplates.addAttribute")}
                >
                  <Plus size={14} />
                </Button>
              </div>

              {!template &&
                attributeEntries.length === 0 &&
                newRows.length === 0 && (
                  <div className="rounded-xl border border-dashed border-gray-300 p-4 text-center">
                    <p className="text-sm font-medium text-gray-900">
                      {t("adminAttributeTemplates.emptyTitle")}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {t("adminAttributeTemplates.emptyDescription")}
                    </p>
                  </div>
                )}

              <div className="space-y-2">
                {attributeEntries.map(([key, filterable]) => (
                  <div
                    key={key}
                    className="space-y-2 rounded-xl border border-gray-400 p-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <code className="truncate rounded-md border border-gray-400 bg-gray-50 px-2 py-1 text-sm text-purple-700">
                        {key}
                      </code>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs text-gray-500">
                          {t("adminAttributeTemplates.filterable")}
                        </span>
                        <Toggle
                          checked={filterable}
                          onChange={(value) =>
                            void handleToggleFilterable(key, value)
                          }
                          disabled={updatingKey === key}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        value={labels[key]?.vi ?? ""}
                        onChange={(e) => updateLabel(key, "vi", e.target.value)}
                        label={t("adminAttributeTemplates.labelVi")}
                        placeholder={t(
                          "adminAttributeTemplates.labelViPlaceholder",
                        )}
                      />
                      <Input
                        value={labels[key]?.en ?? ""}
                        onChange={(e) => updateLabel(key, "en", e.target.value)}
                        label={t("adminAttributeTemplates.labelEn")}
                        placeholder={t(
                          "adminAttributeTemplates.labelEnPlaceholder",
                        )}
                      />
                    </div>
                  </div>
                ))}

                {newRows.map((row) => (
                  <div
                    key={row.id}
                    className="relative space-y-2 rounded-xl border border-purple-200 bg-purple-50/30 p-3"
                  >
                    <button
                      type="button"
                      aria-label={t("common.remove")}
                      onClick={() => removeRow(row.id)}
                      className="absolute right-2.5 top-2.5 rounded-lg p-1 text-gray-400 hover:bg-rose-50 hover:text-rose-500"
                    >
                      <X size={14} />
                    </button>
                    <div className="flex items-center justify-end gap-2 pt-6">
                      <span className="text-xs text-gray-500">
                        {t("adminAttributeTemplates.filterable")}
                      </span>
                      <Toggle
                        checked={row.filterable}
                        onChange={(value) =>
                          updateRow(row.id, { filterable: value })
                        }
                      />
                    </div>
                    <Input
                      value={row.key}
                      onChange={(e) =>
                        updateRow(row.id, { key: e.target.value })
                      }
                      label={t("adminAttributeTemplates.keyLabel")}
                      placeholder={t(
                        "adminAttributeTemplates.attributePlaceholder",
                      )}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        value={row.vi}
                        onChange={(e) =>
                          updateRow(row.id, { vi: e.target.value })
                        }
                        label={t("adminAttributeTemplates.labelVi")}
                        placeholder={t(
                          "adminAttributeTemplates.labelViPlaceholder",
                        )}
                      />
                      <Input
                        value={row.en}
                        onChange={(e) =>
                          updateRow(row.id, { en: e.target.value })
                        }
                        label={t("adminAttributeTemplates.labelEn")}
                        placeholder={t(
                          "adminAttributeTemplates.labelEnPlaceholder",
                        )}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-400 pt-4">
          <Button
            size="admin"
            onClick={() => void handleSave()}
            loading={saving}
            disabled={isLoading || (!template && newRows.length === 0)}
            className={adminPrimaryClass}
          >
            {t("common.save")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
