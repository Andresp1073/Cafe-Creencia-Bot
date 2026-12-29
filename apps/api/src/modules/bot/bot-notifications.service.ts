import { prisma } from "../../lib/prisma.js";
import { conflict, notFound } from "../../utils/app-error.js";

const MAX_ATTEMPTS = 5;
const RETRY_DELAY_MS = 30_000;
const STUCK_AFTER_MS = 120_000;

export const claimNotification = async () => {
  const now = Date.now();
  const retryBefore = new Date(now - RETRY_DELAY_MS);
  const stuckBefore = new Date(now - STUCK_AFTER_MS);

  return prisma.$transaction(async (tx) => {
    const candidate = await tx.notification.findFirst({
      where: {
        channel: "TELEGRAM",
        OR: [
          {
            status: "PENDING",
            OR: [{ attempts: 0 }, { updatedAt: { lt: retryBefore } }],
          },
          {
            status: "PROCESSING",
            updatedAt: { lt: stuckBefore },
          },
        ],
      },
      orderBy: { createdAt: "asc" },
      select: { id: true, status: true },
    });

    if (!candidate) {
      return null;
    }

    const claimed = await tx.notification.updateMany({
      where: { id: candidate.id, status: candidate.status },
      data: {
        status: "PROCESSING",
        attempts: { increment: 1 },
        errorMessage: null,
      },
    });

    if (claimed.count === 0) {
      return null;
    }

    return tx.notification.findUnique({ where: { id: candidate.id } });
  });
};

export const completeNotification = async (
  id: string,
  status: "SENT" | "FAILED",
  errorMessage?: string,
  telegramMessageId?: string,
) => {
  const notification = await prisma.notification.findUnique({ where: { id } });

  if (!notification) {
    throw notFound("Notificacion no encontrada");
  }

  if (notification.status === "SENT") {
    return notification;
  }

  if (notification.status !== "PROCESSING") {
    throw conflict("La notificacion no esta siendo procesada");
  }

  if (status === "SENT") {
    return prisma.notification.update({
      where: { id },
      data: {
        status: "SENT",
        sentAt: new Date(),
        errorMessage: null,
        ...(telegramMessageId ? { telegramMessageId } : {}),
      },
    });
  }

  const shouldRetry = notification.attempts < MAX_ATTEMPTS;

  return prisma.notification.update({
    where: { id },
    data: {
      status: shouldRetry ? "PENDING" : "FAILED",
      errorMessage: errorMessage ?? "Error desconocido al enviar la notificacion",
    },
  });
};
