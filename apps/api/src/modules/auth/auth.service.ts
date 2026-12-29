import { randomUUID } from "node:crypto";

import bcrypt from "bcryptjs";

import { sessionEvents } from "../../lib/session-events.js";
import { prisma } from "../../lib/prisma.js";
import { badRequest, conflict, unauthorized } from "../../utils/app-error.js";
import { generateCsrfToken } from "../../utils/csrf.js";
import { signAccessToken } from "../../utils/jwt.js";
import { hashPassword, verifyPassword } from "../../utils/password.js";
import type { ChangePasswordInput, LoginInput, UpdateProfileInput } from "./auth.schemas.js";

// Hash de relleno para reducir diferencias de tiempo cuando el email no existe.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("dummy-password-not-used-anywhere", 12);

interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface PreparedSession {
  id: string;
  token: string;
  csrfToken: string;
  expiresAt: Date;
}

export const toPublicUser = (user: PublicUser) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const prepareSession = (userId: string): PreparedSession => {
  const id = randomUUID();
  const csrfToken = generateCsrfToken();
  const { token, expiresAt } = signAccessToken({ sub: userId, sid: id });

  return { id, token, csrfToken, expiresAt };
};

export const login = async ({ email, password }: LoginInput) => {
  const user = await prisma.user.findUnique({ where: { email } });

  const passwordMatches = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);

  if (!user || !user.isActive || !passwordMatches) {
    throw unauthorized("Credenciales inválidas");
  }

  const prepared = prepareSession(user.id);

  const updatedUser = await prisma.$transaction(async (tx) => {
    const currentUser = await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await tx.session.create({
      data: {
        id: prepared.id,
        userId: user.id,
        csrfToken: prepared.csrfToken,
        expiresAt: prepared.expiresAt,
      },
    });

    return currentUser;
  });

  return {
    token: prepared.token,
    expiresAt: prepared.expiresAt,
    csrfToken: prepared.csrfToken,
    user: toPublicUser(updatedUser),
  };
};

export const getProfile = async (userId: string) => {
  const user = await prisma.user.findFirst({
    where: { id: userId, isActive: true },
  });

  if (!user) {
    throw unauthorized("Usuario no autorizado");
  }

  return toPublicUser(user);
};

export const updateProfile = async (userId: string, input: UpdateProfileInput) => {
  const user = await prisma.user.findFirst({
    where: { id: userId, isActive: true },
  });

  if (!user) {
    throw unauthorized("Usuario no autorizado");
  }

  const emailChanged = input.email !== user.email;

  if (emailChanged) {
    if (!input.currentPassword) {
      throw badRequest("Ingresa tu contraseña actual para cambiar el correo electrónico");
    }

    const passwordMatches = await verifyPassword(input.currentPassword, user.passwordHash);

    if (!passwordMatches) {
      throw badRequest("La contraseña actual es incorrecta");
    }

    const existingUser = await prisma.user.findFirst({
      where: { email: input.email, id: { not: user.id } },
      select: { id: true },
    });

    if (existingUser) {
      throw conflict("Ya existe una cuenta con ese correo electrónico");
    }
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { name: input.name, email: input.email },
  });

  return toPublicUser(updatedUser);
};

export const changePassword = async (userId: string, input: ChangePasswordInput) => {
  const user = await prisma.user.findFirst({
    where: { id: userId, isActive: true },
  });

  if (!user) {
    throw unauthorized("Usuario no autorizado");
  }

  const passwordMatches = await verifyPassword(input.currentPassword, user.passwordHash);

  if (!passwordMatches) {
    throw badRequest("La contraseña actual es incorrecta");
  }

  if (input.currentPassword === input.newPassword) {
    throw badRequest("La nueva contraseña debe ser diferente a la actual");
  }

  const passwordHash = await hashPassword(input.newPassword);
  const prepared = prepareSession(user.id);
  const revokedAt = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: {
        id: user.id,
        isActive: true,
        passwordHash: user.passwordHash,
      },
      data: { passwordHash },
    });

    if (updated.count === 0) {
      throw unauthorized("Usuario no autorizado");
    }

    const activeSessions = await tx.session.findMany({
      where: {
        userId: user.id,
        revokedAt: null,
        expiresAt: { gt: revokedAt },
      },
      select: { id: true },
    });

    await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt },
    });

    await tx.session.create({
      data: {
        id: prepared.id,
        userId: user.id,
        csrfToken: prepared.csrfToken,
        expiresAt: prepared.expiresAt,
      },
    });

    const updatedUser = await tx.user.findUniqueOrThrow({ where: { id: user.id } });

    return {
      updatedUser,
      revokedSessionIds: activeSessions.map((session) => session.id),
    };
  });

  for (const sessionId of result.revokedSessionIds) {
    sessionEvents.revoke(sessionId);
  }

  return {
    changed: true,
    token: prepared.token,
    expiresAt: prepared.expiresAt,
    csrfToken: prepared.csrfToken,
    user: toPublicUser(result.updatedUser),
  };
};

export const logout = async (sessionId: string) => {
  const result = await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  if (result.count > 0) {
    sessionEvents.revoke(sessionId);
  }

  return { loggedOut: true };
};
