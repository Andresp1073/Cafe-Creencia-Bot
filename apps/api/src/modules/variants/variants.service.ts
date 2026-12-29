import { prisma } from "../../lib/prisma.js";
import { badRequest, notFound } from "../../utils/app-error.js";
import { paginationMeta, skipTake } from "../../utils/pagination.js";
import { lockVariantStock, type InventoryActor } from "../inventory/inventory.helpers.js";
import type {
  AdminVariantQuery,
  PublicVariantQuery,
  VariantCreateInput,
  VariantUpdateInput,
} from "./variants.schemas.js";

const variantInclude = {
  product: true,
  flavor: true,
  presentation: true,
} as const;

interface VariantRefs {
  productId?: string;
  flavorId?: string;
  presentationId?: string;
}

const assertVariantRefs = async ({ productId, flavorId, presentationId }: VariantRefs) => {
  const [product, flavor, presentation] = await Promise.all([
    productId ? prisma.product.findUnique({ where: { id: productId } }) : null,
    flavorId ? prisma.flavor.findUnique({ where: { id: flavorId } }) : null,
    presentationId ? prisma.presentation.findUnique({ where: { id: presentationId } }) : null,
  ]);

  if (productId && !product) {
    throw badRequest("El producto indicado no existe");
  }
  if (flavorId && !flavor) {
    throw badRequest("El sabor indicado no existe");
  }
  if (presentationId && !presentation) {
    throw badRequest("La presentacion indicada no existe");
  }
};

export const listPublicVariants = async (query: PublicVariantQuery) => {
  const where = {
    isActive: true,
    isAvailable: true,
    product: { isActive: true },
    flavor: { isActive: true },
    presentation: { isActive: true },
    ...(query.productId ? { productId: query.productId } : {}),
    ...(query.flavorId ? { flavorId: query.flavorId } : {}),
    ...(query.presentationId ? { presentationId: query.presentationId } : {}),
  };

  const [total, variants] = await prisma.$transaction([
    prisma.productVariant.count({ where }),
    prisma.productVariant.findMany({
      where,
      ...skipTake(query),
      orderBy: { priceCents: "asc" },
      include: variantInclude,
    }),
  ]);

  return { data: variants, meta: paginationMeta(total, query) };
};

export const listAdminVariants = async (query: AdminVariantQuery) => {
  const where = {
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.isAvailable !== undefined ? { isAvailable: query.isAvailable } : {}),
    ...(query.productId ? { productId: query.productId } : {}),
    ...(query.flavorId ? { flavorId: query.flavorId } : {}),
    ...(query.presentationId ? { presentationId: query.presentationId } : {}),
  };

  const [total, variants] = await prisma.$transaction([
    prisma.productVariant.count({ where }),
    prisma.productVariant.findMany({
      where,
      ...skipTake(query),
      orderBy: { createdAt: "desc" },
      include: variantInclude,
    }),
  ]);

  return { data: variants, meta: paginationMeta(total, query) };
};

export const getAdminVariant = async (id: string) => {
  const variant = await prisma.productVariant.findUnique({
    where: { id },
    include: variantInclude,
  });

  if (!variant) {
    throw notFound("Variante no encontrada");
  }

  return variant;
};

type VariantStockMovement = {
  type: "INITIAL" | "ADJUSTMENT";
  quantity: number;
  previousStock: number | null;
  newStock: number | null;
  reason: string;
};

export const createVariant = async (input: VariantCreateInput, actor: InventoryActor = {}) => {
  await assertVariantRefs(input);

  return prisma.$transaction(async (tx) => {
    const variant = await tx.productVariant.create({
      data: {
        productId: input.productId,
        flavorId: input.flavorId,
        presentationId: input.presentationId,
        sku: input.sku,
        priceCents: input.priceCents,
        stock: input.stock ?? null,
        isAvailable: input.isAvailable ?? true,
        isActive: input.isActive ?? true,
      },
      include: variantInclude,
    });

    if (variant.stock !== null) {
      await tx.stockMovement.create({
        data: {
          variantId: variant.id,
          type: "INITIAL",
          quantity: variant.stock,
          previousStock: null,
          newStock: variant.stock,
          reason: "Stock inicial",
          createdByUserId: actor.userId ?? null,
          createdByName: actor.name ?? "Sistema",
        },
      });
    }

    return variant;
  });
};

export const updateVariant = async (
  id: string,
  input: VariantUpdateInput,
  actor: InventoryActor = {},
) => {
  await assertVariantRefs(input);

  return prisma.$transaction(async (tx) => {
    const current = await lockVariantStock(tx, id);
    if (!current) {
      throw notFound("Variante no encontrada");
    }

    const nextStock = input.stock;
    let movement: VariantStockMovement | null = null;

    if (nextStock !== undefined && nextStock !== current.stock) {
      if (current.stock === null && nextStock !== null) {
        movement = {
          type: "INITIAL",
          quantity: nextStock,
          previousStock: null,
          newStock: nextStock,
          reason: "Activacion de control de stock",
        };
      } else if (current.stock !== null && nextStock === null) {
        movement = {
          type: "ADJUSTMENT",
          quantity: -current.stock,
          previousStock: current.stock,
          newStock: null,
          reason: "Desactivacion de control de stock",
        };
      } else if (current.stock !== null && nextStock !== null) {
        movement = {
          type: "ADJUSTMENT",
          quantity: nextStock - current.stock,
          previousStock: current.stock,
          newStock: nextStock,
          reason: "Ajuste desde edicion de variante",
        };
      }
    }

    const variant = await tx.productVariant.update({
      where: { id },
      data: {
        ...(input.productId !== undefined ? { productId: input.productId } : {}),
        ...(input.flavorId !== undefined ? { flavorId: input.flavorId } : {}),
        ...(input.presentationId !== undefined ? { presentationId: input.presentationId } : {}),
        ...(input.sku !== undefined ? { sku: input.sku } : {}),
        ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
        ...(input.stock !== undefined ? { stock: input.stock } : {}),
        ...(input.isAvailable !== undefined ? { isAvailable: input.isAvailable } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: variantInclude,
    });

    if (movement) {
      await tx.stockMovement.create({
        data: {
          variantId: id,
          ...movement,
          createdByUserId: actor.userId ?? null,
          createdByName: actor.name ?? "Sistema",
        },
      });
    }

    return variant;
  });
};
