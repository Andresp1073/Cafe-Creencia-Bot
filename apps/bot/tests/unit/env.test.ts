import { describe, expect, it } from "vitest";

import { parseEnv } from "../../src/config/env.js";

const TOKEN = "123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghi";

describe("parseEnv", () => {
  it("aplica valores por defecto y normaliza la URL de la API", () => {
    const env = parseEnv({
      TELEGRAM_BOT_TOKEN: TOKEN,
      BOT_API_SECRET: "test-bot-service-secret",
      API_BASE_URL: "https://api.example.com///",
      BOT_API_TIMEOUT_MS: "5000",
    });

    expect(env.NODE_ENV).toBe("development");
    expect(env.LOG_LEVEL).toBe("info");
    expect(env.TELEGRAM_BOT_TOKEN).toBe(TOKEN);
    expect(env.BOT_API_SECRET).toBe("test-bot-service-secret");
    expect(env.API_BASE_URL).toBe("https://api.example.com");
    expect(env.BOT_API_TIMEOUT_MS).toBe(5000);
  });

  it("rechaza la falta de token fuera del entorno de pruebas", () => {
    expect(() => parseEnv({})).toThrow(/TELEGRAM_BOT_TOKEN es obligatorio/);
    expect(() => parseEnv({ NODE_ENV: "production" })).toThrow(/TELEGRAM_BOT_TOKEN es obligatorio/);
  });

  it("permite ejecutar pruebas sin token", () => {
    const env = parseEnv({ NODE_ENV: "test" });

    expect(env.NODE_ENV).toBe("test");
    expect(env.TELEGRAM_BOT_TOKEN).toBe("");
  });

  it("valida URL y timeout", () => {
    expect(() =>
      parseEnv({
        TELEGRAM_BOT_TOKEN: TOKEN,
        BOT_API_SECRET: "test-bot-service-secret",
        API_BASE_URL: "no-es-url",
      }),
    ).toThrow(/API_BASE_URL debe ser una URL valida/);

    expect(() =>
      parseEnv({
        TELEGRAM_BOT_TOKEN: TOKEN,
        BOT_API_SECRET: "test-bot-service-secret",
        BOT_API_TIMEOUT_MS: "10",
      }),
    ).toThrow(/Configuracion de entorno invalida/);
  });

  it("exige el secreto del servicio fuera de pruebas", () => {
    expect(() => parseEnv({ TELEGRAM_BOT_TOKEN: TOKEN })).toThrow(/BOT_API_SECRET es obligatorio/);
    expect(() => parseEnv({ TELEGRAM_BOT_TOKEN: TOKEN, BOT_API_SECRET: "corto" })).toThrow(
      /BOT_API_SECRET/,
    );
  });

  it("acepta placeholders en desarrollo para no romper el flujo local", () => {
    const env = parseEnv({
      TELEGRAM_BOT_TOKEN: TOKEN,
      BOT_API_SECRET: "replace_with_a_shared_bot_secret",
    });

    expect(env.NODE_ENV).toBe("development");
    expect(env.BOT_API_SECRET).toBe("replace_with_a_shared_bot_secret");
  });

  it("acepta credenciales sinteticas robustas en produccion", () => {
    const env = parseEnv({
      NODE_ENV: "production",
      TELEGRAM_BOT_TOKEN: "987654321:AbCdEfGhIjKlMnOpQrStUvWxYz",
      BOT_API_SECRET: "Q2FmZUNyZWVuY2lhQm90U2VjcmV0U2ludGV0aWNvMDEyMzQ1",
    });

    expect(env.NODE_ENV).toBe("production");
  });

  it("rechaza placeholders conocidos en produccion sin exponer su valor", () => {
    const sentinel = "SINTETICO_NO_DEBE_APARECER";
    let message = "";

    try {
      parseEnv({
        NODE_ENV: "production",
        TELEGRAM_BOT_TOKEN: `123456789:replace_with_telegram_token_${sentinel}`,
        BOT_API_SECRET: `your_shared_bot_secret_${sentinel}`,
      });
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain("TELEGRAM_BOT_TOKEN no puede usar un valor de ejemplo en produccion");
    expect(message).toContain("BOT_API_SECRET no puede usar un valor de ejemplo en produccion");
    expect(message).not.toContain(sentinel);
  });
});
