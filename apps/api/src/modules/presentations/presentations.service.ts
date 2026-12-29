import { prisma } from "../../lib/prisma.js";
import { notFound } from "../../utils/app-error.js";
import { paginationMeta, skipTake } from "../../utils/pagination.js";
import type {
  AdminPresentationQuery,
  PresentationCreateInput,
  PresentationUpdateInput,
} from "./presentations.schemas.js";

export const listPublicPresentations = async () =>
  prisma.presentation.findMany({ where: { isActive: true }, orderBy: { weightGrams: "asc" } });

export const listAdminPresentations = async (query: AdminPresentationQuery) => {
  const where = query.isActive !== undefined ? { isActive: query.isActive } : {};

  const [total, presentations] = await prisma.$transaction([
    prisma.presentation.count({ where }),
    prisma.presentation.findMany({
      where,
      ...skipTake(query),
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return { data: presentations, meta: paginationMeta(total, query) };
};

export const getAdminPresentation = async (id: string) => {
  const presentation = await prisma.presentation.findUnique({ where: { id } });
  if (!presentation) {
    throw notFound("Presentacion no encontrada");
  }
  return presentation;
};

export const createPresentation = (input: PresentationCreateInput) =>
  prisma.presentation.create({
    data: {
      name: input.name,
      weightGrams: input.weightGrams,
      isActive: input.isActive ?? true,
    },
  });

export const updatePresentation = async (id: string, input: PresentationUpdateInput) => {
  await getAdminPresentation(id);

  return prisma.presentation.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.weightGrams !== undefined ? { weightGrams: input.weightGrams } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
};
