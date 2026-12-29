import type { Telegraf } from "telegraf";
import { describe, expect, it, vi } from "vitest";

import { startNotificationWorker } from "../../src/services/notifications/worker.js";
import type { BotApiService, Notification } from "../../src/types/bot.js";
import { createLogger } from "../../src/utils/logger.js";

const makePayload = (status: string) => ({
  orderId: "ord_001",
  orderNumber: "PED-0001",
  dailyNumber: 1,
  status,
  customerName: "Ana Perez",
  customerPhone: "+57 300 123 4567",
  telegramUsername: "ana_test",
  deliveryMethod: "PICKUP",
  subtotalCents: 185000,
  deliveryFeeCents: 0,
  totalCents: 185000,
  items: [
    {
      productName: "Cafe Clasico",
      flavorName: "Chocolate",
      presentationName: "250 g",
      quantity: 1,
      unitPriceCents: 185000,
      lineTotalCents: 185000,
    },
  ],
});

const makeNotification = (
  id: string,
  recipientTelegramId: string | null,
  status: string,
): Notification => ({
  id,
  orderId: "ord_001",
  channel: "TELEGRAM",
  type: "ORDER_STATUS_CHANGED",
  status: "PENDING",
  recipientTelegramId,
  attempts: 1,
  payload: makePayload(status),
  createdAt: "2026-12-09T15:00:00.000Z",
  updatedAt: "2026-12-09T15:00:00.000Z",
});

describe("notification worker routing", () => {
  it("envia estados al cliente y pedidos/admin al chat del equipo", async () => {
    const notifications = [
      makeNotification("ntf_customer", "777000111", "CONFIRMED"),
      makeNotification("ntf_admin", null, "PENDING"),
    ];
    let index = 0;

    const sendMessage = vi.fn(async () => ({ message_id: 123 }));
    const bot = { telegram: { sendMessage } } as unknown as Telegraf;
    const completeNotification = vi.fn(async () => notifications[0]);
    const api = {
      claimNotification: vi.fn(async () => notifications[index++] ?? null),
      completeNotification,
    } as unknown as BotApiService;

    const stop = startNotificationWorker({
      bot,
      api,
      logger: createLogger("silent"),
      adminChatIds: ["-100123"],
      intervalMs: 60_000,
    });

    try {
      await vi.waitFor(() => expect(completeNotification).toHaveBeenCalledTimes(2));
    } finally {
      stop();
    }

    expect(sendMessage).toHaveBeenCalledTimes(2);
    const [customerCall, adminCall] = sendMessage.mock.calls as unknown as Array<
      [string, string, Record<string, unknown>]
    >;

    expect(customerCall[0]).toBe("777000111");
    expect(customerCall[1]).toContain("Aceptado");
    expect(customerCall[1]).toContain("Tu pedido ya está confirmado");
    expect(customerCall[1]).toContain("Espera el aviso para recogerlo");
    expect(customerCall[1]).not.toContain("listo para recoger");
    expect(JSON.stringify(customerCall[2])).not.toContain("as:ord_001");

    expect(adminCall[0]).toBe("-100123");
    expect(adminCall[1]).toContain("Nuevo pedido");
    expect(JSON.stringify(adminCall[2])).toContain("as:ord_001:c");
    expect(completeNotification).toHaveBeenNthCalledWith(
      1,
      "ntf_customer",
      "SENT",
      undefined,
      "123",
    );
  });
});
