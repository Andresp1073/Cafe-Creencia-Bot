import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 10_000,
    hookTimeout: 10_000,
    env: {
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      API_BASE_URL: "http://127.0.0.1:3000",
    },
  },
});
