import { randomUUID } from "node:crypto";

import type { UserRole } from "@cafe-creencia/database";

import { prisma } from "../../src/lib/prisma.js";
import { generateCsrfToken } from "../../src/utils/csrf.js";
import { signAccessToken } from "../../src/utils/jwt.js";
import { hashPassword } from "../../src/utils/password.js";

export const TEST_ORIGIN = "http://localhost:5173";

export const resetDatabase = async () => {
  await prisma.$transaction([
    prisma.session.deleteMany(),
    prisma.stockMovement.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.order.deleteMany(),
    prisma.orderDailyCounter.deleteMany(),
    prisma.cartItem.deleteMany(),
    prisma.cart.deleteMany(),
    prisma.productVariant.deleteMany(),
    prisma.address.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.product.deleteMany(),
    prisma.flavor.deleteMany(),
    prisma.presentation.deleteMany(),
    prisma.user.deleteMany(),
  ]);
};

interface CreateUserOptions {
  email?: string;
  password?: string;
  role?: UserRole;
  isActive?: boolean;
}

export const createTestUser = async (options: CreateUserOptions = {}) => {
  const password = options.password ?? "Password123!";
  const email = options.email ?? `user-${randomUUID()}@test.local`;

  const user = await prisma.user.create({
    data: {
      name: "Usuario de prueba",
      email,
      passwordHash: await hashPassword(password),
      role: options.role ?? "STAFF",
      isActive: options.isActive ?? true,
    },
  });

  return { user, password };
};

interface CreateTestSessionOptions {
  csrfToken?: string;
  expiresAt?: Date;
  revokedAt?: Date | null;
}

export const createTestSession = async (userId: string, options: CreateTestSessionOptions = {}) => {
  const sessionId = randomUUID();
  const csrfToken = options.csrfToken ?? generateCsrfToken();
  const expiresAt = options.expiresAt ?? new Date(Date.now() + 60 * 60 * 1000);
  const { token } = signAccessToken({ sub: userId, sid: sessionId });

  await prisma.session.create({
    data: {
      id: sessionId,
      userId,
      csrfToken,
      expiresAt,
      revokedAt: options.revokedAt ?? null,
    },
  });

  return {
    sessionId,
    csrfToken,
    cookie: `cc_session=${token}`,
    token,
    expiresAt,
  };
};

export const authHeadersFor = async (
  user: { id: string },
  sessionOptions: CreateTestSessionOptions = {},
): Promise<Record<string, string>> => {
  const session = await createTestSession(user.id, sessionOptions);

  return {
    Cookie: session.cookie,
    Origin: TEST_ORIGIN,
    "X-CSRF-Token": session.csrfToken,
  };
};
