import bcrypt from "bcryptjs";

import { env } from "../config/env.js";

export const hashPassword = (plainPassword: string): Promise<string> =>
  bcrypt.hash(plainPassword, env.BCRYPT_SALT_ROUNDS);

export const verifyPassword = (plainPassword: string, passwordHash: string): Promise<boolean> =>
  bcrypt.compare(plainPassword, passwordHash);
