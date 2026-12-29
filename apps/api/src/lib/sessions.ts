import { prisma } from "./prisma.js";

export const findActiveSession = (sessionId: string, userId: string) =>
  prisma.session.findFirst({
    where: {
      id: sessionId,
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { is: { isActive: true } },
    },
    select: {
      id: true,
      csrfToken: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });
