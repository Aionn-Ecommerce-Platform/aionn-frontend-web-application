import api from "@/shared/api";
import type { AttributeTemplate } from "@/types";

type AttributeTranslations = Record<string, Record<string, string>>;

interface CreateAttributeTemplateRequest {
  categoryId: string;
  attributeKeys: string[];
  translations?: AttributeTranslations;
}

interface ConfigureFilterableRequest {
  attributeKey: string;
  filterable: boolean;
}

export const attributeTemplateService = {
  create(body: CreateAttributeTemplateRequest) {
    return api.post<AttributeTemplate>("/catalog/attribute-templates", body);
  },
  addAttributeKeys(
    templateId: string,
    attributeKeys: string[],
    translations?: AttributeTranslations,
  ) {
    return api.post<AttributeTemplate>(
      `/catalog/attribute-templates/${templateId}/attributes`,
      { attributeKeys, translations },
    );
  },
  configureFilterable(templateId: string, body: ConfigureFilterableRequest) {
    return api.put<AttributeTemplate>(
      `/catalog/attribute-templates/${templateId}/filterable`,
      body,
    );
  },
  updateTranslations(templateId: string, translations: AttributeTranslations) {
    return api.put<AttributeTemplate>(
      `/catalog/attribute-templates/${templateId}/translations`,
      { translations },
    );
  },
  get(templateId: string) {
    return api.get<AttributeTemplate>(
      `/catalog/attribute-templates/${templateId}`,
    );
  },
  getByCategory(categoryId: string) {
    return api.get<AttributeTemplate>("/catalog/attribute-templates", {
      query: { categoryId },
    });
  },
};
