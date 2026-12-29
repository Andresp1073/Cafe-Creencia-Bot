import { prisma } from "../../lib/prisma.js";
import { notFound } from "../../utils/app-error.js";
import { paginationMeta, skipTake } from "../../utils/pagination.js";
import type {
  AdminProductQuery,
  ProductCreateInput,
  ProductUpdateInput,
  PublicProductQuery,
} from "./products.schemas.js";

export const publicVariantInclude = {
  where: {
    isActive: true,
    isAvailable: true,
    flavor: { isActive: true },
    presentation: { isActive: true },
  },
  orderBy: { priceCents: "asc" as const },
  include: { flavor: true, presentation: true },
};

const publicProductWhere = (q?: string) => ({
  isActive: true,
  ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
  variants: {
    some: {
      isActive: true,
      isAvailable: true,
      flavor: { isActive: true },
      presentation: { isActive: true },
    },
  },
});

export const listPublicProducts = async (query: PublicProductQuery) => {
  const where = publicProductWhere(query.q);

  const [total, products] = await prisma.$transaction([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      ...skipTake(query),
      orderBy: { name: "asc" },
      include: { variants: publicVariantInclude },
    }),
  ]);

  return { data: products, meta: paginationMeta(total, query) };
};

export const getPublicProduct = async (id: string) => {
  const product = await prisma.product.findFirst({
    where: { id, isActive: true },
    include: { variants: publicVariantInclude },
  });

  if (!product) {
    throw notFound("Producto no encontrado");
  }

  return product;
};

export const listAdminProducts = async (query: AdminProductQuery) => {
  const where = {
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.q ? { name: { contains: query.q, mode: "insensitive" as const } } : {}),
  };

  const [total, products] = await prisma.$transaction([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      ...skipTake(query),
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { variants: true } },
      },
    }),
  ]);

  return { data: products, meta: paginationMeta(total, query) };
};

export const getAdminProduct = async (id: string) => {
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      variants: {
        orderBy: { createdAt: "desc" },
        include: { flavor: true, presentation: true },
      },
    },
  });

  if (!product) {
    throw notFound("Producto no encontrado");
  }

  return product;
};

export const createProduct = (input: ProductCreateInput) =>
  prisma.product.create({
    data: {
      name: input.name,
      description: input.description,
      imageUrl: input.imageUrl,
      isActive: input.isActive ?? true,
    },
  });

export const updateProduct = async (id: string, input: ProductUpdateInput) => {
  await getAdminProduct(id);

  return prisma.product.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
};

export const setProductStatus = async (id: string, isActive: boolean) => {
  await getAdminProduct(id);

  return prisma.product.update({ where: { id }, data: { isActive } });
};
