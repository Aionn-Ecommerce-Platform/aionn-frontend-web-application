"use client";

import { useQuery } from "@tanstack/react-query";
import LegalDocumentPage from "@/components/legal/LegalDocumentPage";
import { legalDocumentService } from "@/lib/services";
import { formatDate } from "@/shared/lib/utils";
import { useTranslation } from "@/hooks";

export default function TermsPage() {
  const { t, locale } = useTranslation();
  const fallbackSections = [1, 2, 3, 4, 5, 6].map((index) => ({
    title: t(`legal.terms.s${index}Title`),
    body: t(`legal.terms.s${index}Body`),
  }));

  const { data: document } = useQuery({
    queryKey: ["legal-document", "terms", locale],
    queryFn: () => legalDocumentService.get("terms", locale),
    staleTime: 5 * 60_000,
  });

  const sections =
    document?.sections && document.sections.length > 0
      ? document.sections
      : fallbackSections;

  return (
    <LegalDocumentPage
      kind="terms"
      title={document?.title || t("legal.terms.title")}
      intro={document?.intro || t("legal.terms.intro")}
      updated={
        document?.updatedAt
          ? t("legal.lastUpdated", {
              date: formatDate(document.updatedAt, locale),
            })
          : t("legal.terms.updated")
      }
      sections={sections}
      version={document?.version}
      otherHref="/privacy"
      otherLabel={t("legal.readPrivacy")}
    />
  );
}
