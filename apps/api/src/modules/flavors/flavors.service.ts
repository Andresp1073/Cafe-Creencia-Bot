import { prisma } from "../../lib/prisma.js";
import { notFound } from "../../utils/app-error.js";
import { paginationMeta, skipTake } from "../../utils/pagination.js";
import type { AdminFlavorQuery, FlavorCreateInput, FlavorUpdateInput } from "./flavors.schemas.js";

export const listPublicFlavors = async () =>
  prisma.flavor.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });

export const listAdminFlavors = async (query: AdminFlavorQuery) => {
  const where = query.isActive !== undefined ? { isActive: query.isActive } : {};

  const [total, flavors] = await prisma.$transaction([
    prisma.flavor.count({ where }),
    prisma.flavor.findMany({
      where,
      ...skipTake(query),
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return { data: flavors, meta: paginationMeta(total, query) };
};

export const getAdminFlavor = async (id: string) => {
  const flavor = await prisma.flavor.findUnique({ where: { id } });
  if (!flavor) {
    throw notFound("Sabor no encontrado");
  }
  return flavor;
};

export const createFlavor = (input: FlavorCreateInput) =>
  prisma.flavor.create({
    data: {
      name: input.name,
      description: input.description,
      isActive: input.isActive ?? true,
    },
  });

export const updateFlavor = async (id: string, input: FlavorUpdateInput) => {
  await getAdminFlavor(id);

  return prisma.flavor.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
};
