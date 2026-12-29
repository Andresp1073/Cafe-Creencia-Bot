import type { TelegramIdentity } from "../../services/customers/customer-identity.js";
import type { HttpClient } from "./http-client.js";
import { customerResponseSchema, type TelegramCustomer } from "./schemas.js";

export interface CustomerApi {
  identify(identity: TelegramIdentity): Promise<TelegramCustomer>;
  get(telegramId: string): Promise<TelegramCustomer>;
  consent(telegramId: string, source?: string): Promise<TelegramCustomer>;
}

export const createCustomerApi = (http: HttpClient): CustomerApi => ({
  async identify(identity) {
    const response = await http.post(
      "/api/v1/bot/customers/identify",
      {
        telegramId: identity.telegramId,
        telegramUsername: identity.username,
        displayName: identity.displayName,
      },
      customerResponseSchema,
    );

    return response.data;
  },
  async get(telegramId) {
    const response = await http.get("/api/v1/bot/customers/me", customerResponseSchema, {
      telegramId,
    });
    return response.data;
  },
  async consent(telegramId, source = "telegram_bot") {
    const response = await http.post(
      "/api/v1/bot/customers/consent",
      { telegramId, accepted: true, source },
      customerResponseSchema,
    );
    return response.data;
  },
});
