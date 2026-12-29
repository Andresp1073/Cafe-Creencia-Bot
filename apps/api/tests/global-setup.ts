import { execSync } from "node:child_process";
import path from "node:path";

import { config as loadDotenv } from "dotenv";

export default function globalSetup() {
  loadDotenv({ path: path.resolve(import.meta.dirname, "../../../.env") });

  const testDatabaseUrl = process.env.TEST_DATABASE_URL;

  if (!testDatabaseUrl) {
    throw new Error("TEST_DATABASE_URL no esta definida para las pruebas.");
  }

  execSync("pnpm --filter @cafe-creencia/database exec prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
  });
}
