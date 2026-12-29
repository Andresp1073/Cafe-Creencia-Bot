import type {
  Flavor,
  PaginationMeta,
  Presentation,
  Product,
  ProductsPage,
  ProductVariant,
  VariantWithProduct,
  VariantsPage,
} from "../../src/types/bot.js";

const CREATED_AT = "2026-01-15T12:00:00.000Z";
const UPDATED_AT = "2026-02-01T08:30:00.000Z";

export const chocolateFlavor: Flavor = {
  id: "flv_chocolate",
  name: "Chocolate",
  description: "Notas de cacao colombiano.",
  isActive: true,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};

export const vanillaFlavor: Flavor = {
  id: "flv_vainilla",
  name: "Vainilla",
  description: null,
  isActive: true,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};

export const caramelFlavor: Flavor = {
  id: "flv_caramelo",
  name: "Caramelo",
  description: "Dulzor suave y tostado.",
  isActive: true,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};

export const smallPresentation: Presentation = {
  id: "prs_250",
  name: "Bolsa pequeña",
  weightGrams: 250,
  isActive: true,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};

export const largePresentation: Presentation = {
  id: "prs_500",
  name: "Bolsa grande",
  weightGrams: 500,
  isActive: true,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};

const classicBase = {
  id: "prod_clasico",
  name: "Café Creencia Clásico",
  description: "Mezcla de la casa tostada a fuego medio.",
  imageUrl: "https://cdn.example.com/products/clasico.jpg",
  isActive: true,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};

export const classicSmallVariant: ProductVariant = {
  id: "var_clasico_250",
  productId: classicBase.id,
  flavorId: chocolateFlavor.id,
  presentationId: smallPresentation.id,
  sku: "CC-CLA-250",
  priceCents: 185000,
  stock: null,
  isAvailable: true,
  isActive: true,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
  flavor: chocolateFlavor,
  presentation: smallPresentation,
};

export const classicLargeVariant: ProductVariant = {
  id: "var_clasico_500",
  productId: classicBase.id,
  flavorId: vanillaFlavor.id,
  presentationId: largePresentation.id,
  sku: "CC-CLA-500",
  priceCents: 320000,
  stock: 3,
  isAvailable: true,
  isActive: true,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
  flavor: vanillaFlavor,
  presentation: largePresentation,
};

export const classicProduct: Product = {
  ...classicBase,
  variants: [classicSmallVariant, classicLargeVariant],
};

export const specialProduct: Product = {
  id: "prod_especial",
  name: "Café Creencia Especial",
  description: null,
  imageUrl: null,
  isActive: true,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
  variants: [
    {
      id: "var_especial_250",
      productId: "prod_especial",
      flavorId: caramelFlavor.id,
      presentationId: smallPresentation.id,
      sku: null,
      priceCents: 250000,
      stock: 0,
      isAvailable: true,
      isActive: true,
      createdAt: CREATED_AT,
      updatedAt: UPDATED_AT,
      flavor: caramelFlavor,
      presentation: smallPresentation,
    },
  ],
};

export const pricedVariant: VariantWithProduct = {
  ...classicSmallVariant,
  product: classicBase,
};

export const makeMeta = (overrides: Partial<PaginationMeta> = {}): PaginationMeta => ({
  page: 1,
  limit: 5,
  total: 2,
  totalPages: 1,
  ...overrides,
});

export const makeProductsPage = (
  data: Product[] = [classicProduct, specialProduct],
  meta: Partial<PaginationMeta> = {},
): ProductsPage => ({
  data,
  meta: makeMeta({ limit: 5, total: data.length, ...meta }),
});

export const makeVariantsPage = (
  data: VariantWithProduct[] = [pricedVariant],
  meta: Partial<PaginationMeta> = {},
): VariantsPage => ({
  data,
  meta: makeMeta({ limit: 5, total: data.length, ...meta }),
});
