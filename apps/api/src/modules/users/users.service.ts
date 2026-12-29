import { prisma } from "../../lib/prisma.js";
import { paginationMeta, skipTake, type PaginationQuery } from "../../utils/pagination.js";

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const listUsers = async (query: PaginationQuery) => {
  const [total, users] = await prisma.$transaction([
    prisma.user.count(),
    prisma.user.findMany({
      ...skipTake(query),
      orderBy: { createdAt: "desc" },
      select: publicUserSelect,
    }),
  ]);

  return { data: users, meta: paginationMeta(total, query) };
};
