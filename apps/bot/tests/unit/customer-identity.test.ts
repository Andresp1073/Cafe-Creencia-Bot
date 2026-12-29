import { describe, expect, it } from "vitest";

import { extractTelegramIdentity } from "../../src/services/customers/customer-identity.js";

describe("extractTelegramIdentity", () => {
  it("extrae la identidad basica sin persistir datos", () => {
    expect(
      extractTelegramIdentity({
        id: 777000111,
        is_bot: false,
        first_name: "Ana",
        last_name: "Pérez",
        username: "@ana_test",
      }),
    ).toEqual({
      telegramId: "777000111",
      username: "ana_test",
      displayName: "Ana Pérez",
    });
  });

  it("usa el usuario cuando no hay nombre", () => {
    expect(
      extractTelegramIdentity({
        id: 42,
        is_bot: false,
        first_name: " ",
        username: "cafe_lover",
      }),
    ).toEqual({
      telegramId: "42",
      username: "cafe_lover",
      displayName: "@cafe_lover",
    });
  });

  it("ignora usuarios invalidos o bots", () => {
    expect(extractTelegramIdentity(undefined)).toBeNull();
    expect(
      extractTelegramIdentity({
        id: 1,
        is_bot: true,
        first_name: "Bot",
      }),
    ).toBeNull();
    expect(
      extractTelegramIdentity({
        id: 0,
        is_bot: false,
        first_name: "Ana",
      }),
    ).toBeNull();
  });
});
