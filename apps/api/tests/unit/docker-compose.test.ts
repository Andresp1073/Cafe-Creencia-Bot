import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

describe("docker-compose", () => {
  it("publica PostgreSQL solo en loopback", () => {
    const compose = readFileSync(
      path.resolve(import.meta.dirname, "../../../../docker-compose.yml"),
      "utf8",
    );

    const portMapping = compose.match(
      /^\s*ports:\s*\r?\n\s*-\s*["']?([^"'\r\n]+)["']?\s*$/m,
    );

    expect(portMapping?.[1]?.trim()).toBe("127.0.0.1:${POSTGRES_PORT:-5432}:5432");
    expect(compose).not.toMatch(/^\s*-\s*["']?0\.0\.0\.0:/m);
  });
});
