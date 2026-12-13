"use client";

import { useQuery } from "@tanstack/react-query";
import LegalDocumentPage from "@/components/legal/LegalDocumentPage";
import { legalDocumentService } from "@/lib/services";
import { formatDate } from "@/shared/lib/utils";
import { useTranslation } from "@/hooks";

export default function SellerTermsPage() {
  const { t, locale } = useTranslation();
  const { data: document } = useQuery({
    queryKey: ["legal-document", "seller-terms", locale],
    queryFn: () => legalDocumentService.get("seller-terms", locale),
    staleTime: 5 * 60_000,
  });

  return (
    <LegalDocumentPage
      kind="terms"
      title={document?.title || t("legal.sellerTerms.title")}
      intro={document?.intro || t("legal.sellerTerms.intro")}
      updated={
        document?.updatedAt
          ? t("legal.lastUpdated", {
              date: formatDate(document.updatedAt, locale),
            })
          : t("legal.sellerTerms.updated")
      }
      sections={document?.sections ?? []}
      version={document?.version}
      otherHref="/policy/returns"
      otherLabel={t("legal.readReturns")}
    />
  );
}
