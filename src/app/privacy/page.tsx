"use client";

import { useQuery } from "@tanstack/react-query";
import LegalDocumentPage from "@/components/legal/LegalDocumentPage";
import { legalDocumentService } from "@/lib/services";
import { formatDate } from "@/shared/lib/utils";
import { useTranslation } from "@/hooks";

export default function PrivacyPolicyPage() {
  const { t, locale } = useTranslation();
  const fallbackSections = [1, 2, 3, 4, 5, 6].map((index) => ({
    title: t(`legal.privacy.s${index}Title`),
    body: t(`legal.privacy.s${index}Body`),
  }));

  const { data: document } = useQuery({
    queryKey: ["legal-document", "privacy", locale],
    queryFn: () => legalDocumentService.get("privacy", locale),
    staleTime: 5 * 60_000,
  });

  const sections =
    document?.sections && document.sections.length > 0
      ? document.sections
      : fallbackSections;

  return (
    <LegalDocumentPage
      kind="privacy"
      title={document?.title || t("legal.privacy.title")}
      intro={document?.intro || t("legal.privacy.intro")}
      updated={
        document?.updatedAt
          ? t("legal.lastUpdated", {
              date: formatDate(document.updatedAt, locale),
            })
          : t("legal.privacy.updated")
      }
      sections={sections}
      version={document?.version}
      otherHref="/terms"
      otherLabel={t("legal.readTerms")}
    />
  );
}
