import { Telegram } from "telegraf";
import type { Update, UserFromGetMe } from "telegraf/types";
import { vi } from "vitest";

export const BOT_INFO: UserFromGetMe = {
  id: 999000111,
  is_bot: true,
  first_name: "Café Creencia",
  username: "cafe_creencia_test_bot",
  can_join_groups: true,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
};

export const TELEGRAM_USER = {
  id: 777000111,
  is_bot: false,
  first_name: "Ana",
  last_name: "Pérez",
  username: "ana_test",
  language_code: "es",
};

export interface TelegramCall {
  method: string;
  payload: Record<string, unknown>;
}

export const mockTelegramApi = (): { calls: TelegramCall[] } => {
  const calls: TelegramCall[] = [];

  vi.spyOn(Telegram.prototype, "callApi").mockImplementation((async (
    method: string,
    payload: Record<string, unknown>,
  ) => {
    calls.push({ method, payload });
    return { ok: true, result: true };
  }) as unknown as typeof Telegram.prototype.callApi);

  return { calls };
};

const baseChat = {
  id: TELEGRAM_USER.id,
  type: "private" as const,
  first_name: TELEGRAM_USER.first_name,
  last_name: TELEGRAM_USER.last_name,
  username: TELEGRAM_USER.username,
};

export const makeTextUpdate = (text: string, updateId = 1): Update => {
  const commandLength = text.startsWith("/") ? (text.split(/\s+/)[0] ?? text).length : undefined;

  return {
    update_id: updateId,
    message: {
      message_id: updateId,
      date: 1_767_000_000,
      chat: baseChat,
      from: TELEGRAM_USER,
      text,
      ...(commandLength !== undefined
        ? {
            entities: [{ type: "bot_command", offset: 0, length: commandLength }],
          }
        : {}),
    },
  } as Update;
};

export const makeCallbackUpdate = (
  data: string,
  updateId = 2,
  messageType: "text" | "photo" = "text",
  overrides?: {
    chat?: Partial<Omit<typeof baseChat, "type">> & {
      type?: "private" | "group" | "supergroup";
    };
    from?: Partial<typeof TELEGRAM_USER>;
  },
): Update => {
  const from = { ...TELEGRAM_USER, ...(overrides?.from ?? {}) };
  const chat = { ...baseChat, ...(overrides?.chat ?? {}) };

  return {
    update_id: updateId,
    callback_query: {
      id: `cb-${updateId}`,
      from,
      chat_instance: "123456789",
      data,
      message: {
        message_id: 50,
        date: 1_767_000_000,
        chat,
        from: BOT_INFO,
        ...(messageType === "photo"
          ? {
              photo: [
                {
                  file_id: "product-photo-id",
                  file_unique_id: "product-photo-unique-id",
                  width: 1,
                  height: 1,
                },
              ],
              caption: "Vista anterior",
            }
          : { text: "Vista anterior" }),
      },
    },
  } as Update;
};
