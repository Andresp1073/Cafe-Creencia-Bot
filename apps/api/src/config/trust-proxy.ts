import { isIP } from "node:net";

const isExplicitProxyEntry = (entry: string): boolean => {
  const slashIndex = entry.indexOf("/");
  if (slashIndex === -1) {
    return isIP(entry) !== 0;
  }

  if (entry.indexOf("/", slashIndex + 1) !== -1) {
    return false;
  }

  const address = entry.slice(0, slashIndex);
  const prefixText = entry.slice(slashIndex + 1);
  const version = isIP(address);
  if (version === 0 || !/^\d+$/.test(prefixText)) {
    return false;
  }

  const prefix = Number(prefixText);
  const maxPrefix = version === 4 ? 32 : 128;
  return prefix >= 1 && prefix <= maxPrefix;
};

export const parseTrustProxy = (raw: string | undefined): string[] => {
  if (raw === undefined || raw.trim() === "") {
    return [];
  }

  const entries = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const entry of entries) {
    if (!isExplicitProxyEntry(entry)) {
      throw new Error(
        `TRUST_PROXY debe contener solo IPs o rangos CIDR explicitos distintos de /0; entrada invalida: "${entry}"`,
      );
    }
  }

  return entries;
};
