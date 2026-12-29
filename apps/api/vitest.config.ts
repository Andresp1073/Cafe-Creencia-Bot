import path from "node:path";

import { config as loadDotenv } from "dotenv";
import { defineConfig } from "vitest/config";

loadDotenv({ path: path.resolve(import.meta.dirname, "../../.env") });

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error(
    "TEST_DATABASE_URL no esta definida. Configurala en el .env de la raiz antes de ejecutar las pruebas.",
  );
}

export default defineConfig({
  test: {
    environment: "node",
    globalSetup: ["./tests/global-setup.ts"],
    setupFiles: ["./tests/setup.ts"],
    fileParallelism: false,
    hookTimeout: 30_000,
    testTimeout: 30_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl,
      LOG_LEVEL: "silent",
      BOT_SERVICE_SECRET: "test-bot-service-secret",
      DELIVERY_FEE_CENTS: "5000",
    },
  },
});
