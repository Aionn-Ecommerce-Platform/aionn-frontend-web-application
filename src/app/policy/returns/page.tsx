"use client";

import { useQuery } from "@tanstack/react-query";
import LegalDocumentPage from "@/components/legal/LegalDocumentPage";
import { legalDocumentService } from "@/lib/services";
import { formatDate } from "@/shared/lib/utils";
import { useTranslation } from "@/hooks";

export default function ReturnsPolicyPage() {
  const { t, locale } = useTranslation();

  const eligible = [
    t("returnPolicyPage.eligible1"),
    t("returnPolicyPage.eligible2"),
    t("returnPolicyPage.eligible3"),
    t("returnPolicyPage.eligible4"),
  ];
  const ineligible = [
    t("returnPolicyPage.ineligible1"),
    t("returnPolicyPage.ineligible2"),
    t("returnPolicyPage.ineligible3"),
    t("returnPolicyPage.ineligible4"),
  ];
  const faq = [
    {
      question: t("returnPolicyPage.faq1Question"),
      answer: t("returnPolicyPage.faq1Answer"),
    },
    {
      question: t("returnPolicyPage.faq2Question"),
      answer: t("returnPolicyPage.faq2Answer"),
    },
    {
      question: t("returnPolicyPage.faq3Question"),
      answer: t("returnPolicyPage.faq3Answer"),
    },
  ];

  const fallbackSections = [
    {
      title: t("returnPolicyPage.sectionCommitmentsTitle"),
      body: t("returnPolicyPage.heroDesc"),
    },
    {
      title: t("returnPolicyPage.sectionProcessTitle"),
      body: t("returnPolicyPage.processIntro"),
    },
    {
      title: t("returnPolicyPage.sectionConditionsTitle"),
      body: eligible.join("\n"),
    },
    {
      title: t("returnPolicyPage.sectionNonReturnableTitle"),
      body: ineligible.join("\n"),
    },
    {
      title: t("returnPolicyPage.refundTitle"),
      body: [
        t("returnPolicyPage.refundIntro"),
        t("returnPolicyPage.refundAmountNote"),
        t("returnPolicyPage.refundTimingNote"),
      ].join("\n\n"),
    },
    {
      title: t("returnPolicyPage.sectionFaqTitle"),
      body: faq
        .map((item) => `${item.question}\n${item.answer}`)
        .join("\n\n"),
    },
  ];

  const { data: document } = useQuery({
    queryKey: ["legal-document", "returns-policy", locale],
    queryFn: () => legalDocumentService.get("returns-policy", locale),
    staleTime: 5 * 60_000,
  });

  const sections =
    document?.sections && document.sections.length > 0
      ? document.sections
      : fallbackSections;

  return (
    <LegalDocumentPage
      kind="returns"
      title={document?.title || t("returnPolicyPage.heroTitle")}
      intro={document?.intro || t("returnPolicyPage.heroDesc")}
      updated={
        document?.updatedAt
          ? t("legal.lastUpdated", {
              date: formatDate(document.updatedAt, locale),
            })
          : t("returnPolicyPage.lastUpdated")
      }
      sections={sections}
      version={document?.version}
      otherHref="/policy/seller-terms"
      otherLabel={t("legal.readSellerTerms")}
    />
  );
}
