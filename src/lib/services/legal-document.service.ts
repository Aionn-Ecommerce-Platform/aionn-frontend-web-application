import api from "@/shared/api";

export type LegalDocumentType =
  | "terms"
  | "privacy"
  | "seller-terms"
  | "returns-policy";

export interface LegalDocumentSection {
  title: string;
  body: string;
}

export interface LegalDocument {
  documentId: string;
  documentType: LegalDocumentType;
  locale: "vi" | "en";
  title: string;
  intro: string;
  version: string;
  sections: LegalDocumentSection[];
  updatedAt: string;
}

export interface UpdateLegalDocumentInput {
  title: string;
  intro: string;
  sections: LegalDocumentSection[];
}

export const legalDocumentService = {
  get(type: LegalDocumentType, locale: string) {
    return api.get<LegalDocument>(`/legal-documents/${type}`, {
      anonymous: true,
      query: { locale },
    });
  },
  list(locale?: string) {
    return api.get<LegalDocument[]>("/legal-documents", {
      anonymous: true,
      query: locale ? { locale } : undefined,
    });
  },
  update(
    type: LegalDocumentType,
    locale: string,
    body: UpdateLegalDocumentInput,
  ) {
    return api.put<LegalDocument>(`/legal-documents/${type}/${locale}`, body);
  },
};
