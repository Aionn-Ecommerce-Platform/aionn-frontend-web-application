"use client";

import Link from "next/link";
import { Clock, FileText, RotateCcw, Shield } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "@/hooks";

interface LegalSection {
  title: string;
  body: string;
}

interface LegalDocumentPageProps {
  kind: "terms" | "privacy" | "returns";
  title: string;
  intro: string;
  updated: string;
  version?: string;
  sections?: LegalSection[];
  otherHref: string;
  otherLabel: string;
  children?: ReactNode;
}

export default function LegalDocumentPage({
  kind,
  title,
  intro,
  updated,
  version,
  sections,
  otherHref,
  otherLabel,
  children,
}: LegalDocumentPageProps) {
  const { t } = useTranslation();
  const Icon =
    kind === "privacy" ? Shield : kind === "returns" ? RotateCcw : FileText;

  return (
    <div className="min-h-screen py-6 sm:py-10">
      <div className="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-gray-800 bg-linear-to-br from-gray-950 via-gray-900 to-gray-800 p-6 text-white shadow-xl sm:p-10">
          <div className="relative z-10 max-w-2xl space-y-4">
            <h1 className="text-2xl font-black leading-tight tracking-tight sm:text-4xl">
              {title}
            </h1>
            <p className="text-sm font-normal leading-relaxed text-gray-300 sm:text-base">
              {intro}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-gray-400">
              <Clock size={14} />
              <span>{updated}</span>
              {version && (
                <>
                  <span aria-hidden>•</span>
                  <span>{t("legal.version", { version })}</span>
                </>
              )}
            </div>
          </div>
          <Icon
            size={260}
            className="pointer-events-none absolute -right-10 -bottom-16 stroke-[1] text-white/5"
          />
        </div>

        <div className="space-y-6 rounded-3xl border border-gray-400 bg-white p-6 shadow-xs sm:p-8">
          {sections?.map((section, index) => (
            <section key={section.title} className="space-y-2">
              <h2 className="flex items-start gap-2.5 text-base font-bold text-gray-950 sm:text-lg">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[11px] font-bold text-brand">
                  {index + 1}
                </span>
                {section.title}
              </h2>
              <p className="whitespace-pre-line pl-8.5 text-sm leading-relaxed text-gray-600">
                {section.body}
              </p>
            </section>
          ))}
          {children}
        </div>

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <Link
            href={otherHref}
            className="text-sm font-semibold text-purple-600 underline underline-offset-4 transition-colors hover:text-purple-700"
          >
            {otherLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
