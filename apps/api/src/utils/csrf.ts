import { randomBytes, timingSafeEqual } from "node:crypto";

export const CSRF_TOKEN_HEADER = "x-csrf-token";

export const generateCsrfToken = (): string => randomBytes(32).toString("base64url");

export const csrfTokensMatch = (provided: string, expected: string): boolean => {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, expectedBuffer);
};
