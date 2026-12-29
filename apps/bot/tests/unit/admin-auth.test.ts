import type { Context } from "telegraf";
import { describe, expect, it } from "vitest";

import { isAdminCallbackAuthorized, parseAdminIdList } from "../../src/bot/admin-auth.js";

const context = (chatId: number, userId: number, isBot = false, type = "private") =>
  ({
    chat: { id: chatId, type },
    from: { id: userId, is_bot: isBot },
  }) as unknown as Pick<Context, "chat" | "from">;

describe("autorizacion administrativa de Telegram", () => {
  it("normaliza listas de IDs separadas por coma", () => {
    expect(parseAdminIdList(" 123, 456 ,,123 ")).toEqual(["123", "456"]);
    expect(parseAdminIdList("")).toEqual([]);
  });

  it("rechaza callbacks sin chats administradores configurados", () => {
    expect(isAdminCallbackAuthorized(context(123, 123), [], [])).toBe(false);
  });

  it("permite administradores privados usando el chat cuando no hay usuarios explicitos", () => {
    expect(isAdminCallbackAuthorized(context(123, 123), ["123"])).toBe(true);
    expect(isAdminCallbackAuthorized(context(123, 999), ["123"])).toBe(false);
    expect(isAdminCallbackAuthorized(context(123, 123), ["999"])).toBe(false);
  });

  it("exige usuario administrador explicito en grupos", () => {
    expect(isAdminCallbackAuthorized(context(-100123, 555, false, "supergroup"), ["-100123"])).toBe(
      false,
    );
    expect(
      isAdminCallbackAuthorized(context(-100123, 555, false, "supergroup"), ["-100123"], ["555"]),
    ).toBe(true);
    expect(
      isAdminCallbackAuthorized(context(-100123, 777, false, "supergroup"), ["-100123"], ["555"]),
    ).toBe(false);
  });

  it("rechaza cuentas de bot y callbacks ajenos al chat configurado", () => {
    expect(isAdminCallbackAuthorized(context(123, 123, true), ["123"])).toBe(false);
    expect(
      isAdminCallbackAuthorized(context(-100999, 555, false, "group"), ["-100123"], ["555"]),
    ).toBe(false);
  });
});
