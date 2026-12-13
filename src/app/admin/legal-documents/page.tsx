"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Loader2, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import AuthGuard from "@/components/auth/AuthGuard";
import { AdminHeader, adminOutlineClass } from "@/features/admin";
import { adminPrimaryClass } from "@/features/admin";
import { Button, Input, Textarea } from "@/shared/ui";
import { legalDocumentService } from "@/lib/services";
import type {
  LegalDocument,
  LegalDocumentSection,
  LegalDocumentType,
  UpdateLegalDocumentInput,
} from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import { formatDateTime } from "@/shared/lib/utils";
import { useTranslation } from "@/hooks";

const DOCUMENT_TYPES: LegalDocumentType[] = [
  "terms",
  "privacy",
  "seller-terms",
  "returns-policy",
];
const LOCALES = ["vi", "en"] as const;

const EMPTY_FORM: UpdateLegalDocumentInput = {
  title: "",
  intro: "",
  sections: [{ title: "", body: "" }],
};

function formFromDocument(
  document: LegalDocument | undefined,
): UpdateLegalDocumentInput {
  if (!document) return EMPTY_FORM;
  return {
    title: document.title,
    intro: document.intro,
    sections:
      document.sections.length > 0
        ? document.sections
        : [{ title: "", body: "" }],
  };
}

function LegalDocumentEditor({
  document,
  documentType,
  contentLocale,
}: {
  document: LegalDocument | undefined;
  documentType: LegalDocumentType;
  contentLocale: (typeof LOCALES)[number];
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [form, setForm] = useState<UpdateLegalDocumentInput>(() =>
    formFromDocument(document),
  );
  const [baseline, setBaseline] = useState<UpdateLegalDocumentInput>(() =>
    formFromDocument(document),
  );
  const [saving, setSaving] = useState(false);
  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(baseline),
    [form, baseline],
  );

  function updateSection(
    index: number,
    field: keyof LegalDocumentSection,
    value: string,
  ) {
    setForm((current) => ({
      ...current,
      sections: current.sections.map((section, sectionIndex) =>
        sectionIndex === index ? { ...section, [field]: value } : section,
      ),
    }));
  }

  function addSection() {
    setForm((current) => ({
      ...current,
      sections: [...current.sections, { title: "", body: "" }],
    }));
  }

  function removeSection(index: number) {
    setForm((current) => ({
      ...current,
      sections: current.sections.filter(
        (_, sectionIndex) => sectionIndex !== index,
      ),
    }));
  }

  async function handleSave() {
    setSaving(true);
    try {
      await legalDocumentService.update(documentType, contentLocale, form);
      setBaseline(form);
      toast.success(t("adminLegal.saved"));
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["legal-documents"] }),
        qc.invalidateQueries({ queryKey: ["legal-document"] }),
      ]);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 rounded-2xl border border-gray-500 bg-white/[0.04] p-5 backdrop-blur sm:p-7">
      <Input
        label={t("adminLegal.titleLabel")}
        value={form.title}
        onChange={(event) => setForm({ ...form, title: event.target.value })}
      />

      <Textarea
        label={t("adminLegal.introLabel")}
        value={form.intro}
        onChange={(event) => setForm({ ...form, intro: event.target.value })}
        rows={3}
      />

      <div className="space-y-4">
        {form.sections.map((section, index) => (
          <div
            key={index}
            className="space-y-3 rounded-xl border border-slate-400/50 bg-slate-800/80 p-4 shadow-md shadow-black/30"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-white">
                {t("adminLegal.section", { index: index + 1 })}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => removeSection(index)}
                disabled={form.sections.length <= 1}
              >
                <Trash2 size={14} className="text-rose-300" />
              </Button>
            </div>
            <Input
              label={t("adminLegal.sectionTitle")}
              value={section.title}
              onChange={(event) =>
                updateSection(index, "title", event.target.value)
              }
            />
            <Textarea
              label={t("adminLegal.sectionBody")}
              value={section.body}
              onChange={(event) =>
                updateSection(index, "body", event.target.value)
              }
              rows={4}
            />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="admin"
          variant="outline"
          className={adminOutlineClass}
          onClick={addSection}
        >
          {t("adminLegal.addSection")}
        </Button>
        <Button
          size="admin"
          className={adminPrimaryClass}
          onClick={handleSave}
          loading={saving}
          disabled={!isDirty}
        >
          {t("adminLegal.save")}
        </Button>
      </div>
    </div>
  );
}

function AdminLegalDocumentsInner() {
  const { t, locale: uiLocale } = useTranslation();
  const [documentType, setDocumentType] = useState<LegalDocumentType>("terms");
  const [contentLocale, setContentLocale] =
    useState<(typeof LOCALES)[number]>("vi");

  const { data: documents = [], isLoading } = useQuery({
    queryKey: ["legal-documents", "admin"],
    queryFn: () => legalDocumentService.list(),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const document = documents.find(
    (item) =>
      item.documentType === documentType && item.locale === contentLocale,
  );

  return (
    <div className="min-h-screen">
      <AdminHeader icon={FileText} title={t("adminLegal.title")} />

      <div className="mb-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-xl border border-gray-400 bg-slate-800/80 p-1">
            {DOCUMENT_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setDocumentType(type)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  documentType === type
                    ? "bg-purple-500/40 text-white"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {t(`adminLegal.types.${type}`)}
              </button>
            ))}
          </div>

          <div className="flex rounded-xl border border-gray-400 bg-slate-800/80 p-1">
            {LOCALES.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setContentLocale(value)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  contentLocale === value
                    ? "bg-purple-500/40 text-white"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {t(`adminLegal.locales.${value}`)}
              </button>
            ))}
          </div>
        </div>

        {document && (
          <p className="text-xs text-slate-300">
            {t("adminLegal.versionAndUpdated", {
              version: document.version,
              date: formatDateTime(document.updatedAt, uiLocale),
            })}
          </p>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center rounded-2xl border border-gray-500 bg-white/[0.04] p-12 backdrop-blur">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : (
        <LegalDocumentEditor
          key={`${documentType}-${contentLocale}-${document?.updatedAt ?? "new"}`}
          document={document}
          documentType={documentType}
          contentLocale={contentLocale}
        />
      )}
    </div>
  );
}

export default function AdminLegalDocumentsPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN"]}>
      <AdminLegalDocumentsInner />
    </AuthGuard>
  );
}
