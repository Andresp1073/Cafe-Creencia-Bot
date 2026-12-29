import type { UserRole } from "@cafe-creencia/database";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        name: string;
        email: string;
        role: UserRole;
      };
      authSession?: {
        id: string;
        csrfToken: string;
        expiresAt: Date;
      };
    }
  }
}

export {};
