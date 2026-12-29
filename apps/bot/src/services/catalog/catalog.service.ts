import {
  PRESENTATION_VARIANTS_PAGE_SIZE,
  PRICES_PAGE_SIZE,
  PRODUCTS_PAGE_SIZE,
} from "../../config/constants.js";
import type { CatalogService } from "../../types/bot.js";
import { createCatalogApi } from "../api/catalog.api.js";
import type { HttpClient } from "../api/http-client.js";

const normalizePage = (page?: number): number =>
  page !== undefined && Number.isInteger(page) && page >= 1 ? page : 1;

export const createCatalogService = (http: HttpClient): CatalogService => {
  const api = createCatalogApi(http);

  return {
    async listProducts(page) {
      const response = await api.listProducts({
        page: normalizePage(page),
        limit: PRODUCTS_PAGE_SIZE,
      });

      return { data: response.data, meta: response.meta };
    },
    getProduct(id) {
      return api.getProduct(id);
    },
    listFlavors() {
      return api.listFlavors();
    },
    listPresentations() {
      return api.listPresentations();
    },
    async listPricedVariants(page) {
      const response = await api.listVariants({
        page: normalizePage(page),
        limit: PRICES_PAGE_SIZE,
      });

      return { data: response.data, meta: response.meta };
    },
    async listVariantsByPresentation(presentationId, page) {
      const response = await api.listVariants({
        presentationId,
        page: normalizePage(page),
        limit: PRESENTATION_VARIANTS_PAGE_SIZE,
      });

      return { data: response.data, meta: response.meta };
    },
  };
};
