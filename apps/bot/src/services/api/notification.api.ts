import type { HttpClient } from "./http-client.js";
import { notificationResponseSchema, type Notification } from "./schemas.js";

export interface NotificationApi {
  claim(): Promise<Notification | null>;
  complete(
    id: string,
    status: "SENT" | "FAILED",
    errorMessage?: string,
    telegramMessageId?: string,
  ): Promise<Notification>;
}

export const createNotificationApi = (http: HttpClient): NotificationApi => ({
  async claim() {
    const response = await http.post(
      "/api/v1/bot/notifications/claim",
      {},
      notificationResponseSchema,
    );
    return response.data;
  },
  async complete(id, status, errorMessage, telegramMessageId) {
    const response = await http.post(
      `/api/v1/bot/notifications/${encodeURIComponent(id)}`,
      { status, errorMessage, telegramMessageId },
      notificationResponseSchema,
    );

    if (!response.data) {
      throw new Error("La API no devolvio la notificacion actualizada");
    }

    return response.data;
  },
});
