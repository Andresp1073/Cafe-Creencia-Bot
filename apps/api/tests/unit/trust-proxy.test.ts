import { describe, expect, it } from "vitest";

import { parseTrustProxy } from "../../src/config/trust-proxy.js";

describe("parseTrustProxy", () => {
  it("desactiva la confianza cuando esta vacio o ausente", () => {
    expect(parseTrustProxy(undefined)).toEqual([]);
    expect(parseTrustProxy("")).toEqual([]);
    expect(parseTrustProxy("   ")).toEqual([]);
  });

  it("acepta IPs y rangos CIDR explicitos", () => {
    expect(parseTrustProxy("127.0.0.1, ::1, 10.0.0.0/8, fd00::/8")).toEqual([
      "127.0.0.1",
      "::1",
      "10.0.0.0/8",
      "fd00::/8",
    ]);
  });

  it.each([
    "true",
    "false",
    "loopback",
    "linklocal",
    "uniquelocal",
    "*",
    "0.0.0.0/0",
    "::/0",
    "10.0.0.0/33",
    "fd00::/129",
    "10.0.0.0/-1",
    "127.0.0.1/",
    "proxies",
  ])("rechaza la entrada no explicita o demasiado amplia %s", (value) => {
    expect(() => parseTrustProxy(value)).toThrow(/TRUST_PROXY/);
  });
});
