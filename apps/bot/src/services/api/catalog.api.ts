import type { HttpClient } from "./http-client.js";
import {
  flavorListResponseSchema,
  presentationListResponseSchema,
  productListResponseSchema,
  productResponseSchema,
  variantListResponseSchema,
  type Flavor,
  type Presentation,
  type Product,
  type VariantWithProduct,
  type PaginationMeta,
} from "./schemas.js";

export interface ProductsResponse {
  data: Product[];
  meta: PaginationMeta;
}

export interface VariantsResponse {
  data: VariantWithProduct[];
  meta: PaginationMeta;
}

export interface ListProductsParams {
  page?: number;
  limit?: number;
}

export interface ListVariantsParams {
  page?: number;
  limit?: number;
  productId?: string;
  flavorId?: string;
  presentationId?: string;
}

export interface CatalogApi {
  listProducts(params: ListProductsParams): Promise<ProductsResponse>;
  getProduct(id: string): Promise<Product>;
  listFlavors(): Promise<Flavor[]>;
  listPresentations(): Promise<Presentation[]>;
  listVariants(params: ListVariantsParams): Promise<VariantsResponse>;
}

export const createCatalogApi = (http: HttpClient): CatalogApi => ({
  listProducts(params) {
    return http.get("/api/v1/catalog/products", productListResponseSchema, {
      page: params.page,
      limit: params.limit,
    });
  },
  async getProduct(id) {
    const response = await http.get(
      `/api/v1/catalog/products/${encodeURIComponent(id)}`,
      productResponseSchema,
    );
    return response.data;
  },
  async listFlavors() {
    const response = await http.get("/api/v1/catalog/flavors", flavorListResponseSchema);
    return response.data;
  },
  async listPresentations() {
    const response = await http.get(
      "/api/v1/catalog/presentations",
      presentationListResponseSchema,
    );
    return response.data;
  },
  listVariants(params) {
    return http.get("/api/v1/catalog/variants", variantListResponseSchema, {
      page: params.page,
      limit: params.limit,
      productId: params.productId,
      flavorId: params.flavorId,
      presentationId: params.presentationId,
    });
  },
});
