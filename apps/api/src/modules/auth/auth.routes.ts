import { Router } from "express";

import { rateLimitByName } from "../../lib/rate-limit.js";
import { authenticate, optionalAuthenticate } from "../../middlewares/auth.js";
import {
  requireCsrfToken,
  requireCsrfTokenIfAuthenticated,
  requireTrustedOrigin,
} from "../../middlewares/csrf.js";
import {
  changePasswordHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  updateProfileHandler,
} from "./auth.controller.js";

export const authRouter = Router();

authRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
authRouter.use(rateLimitByName("authIp"));

authRouter.post(
  "/login",
  requireTrustedOrigin,
  rateLimitByName("loginIp"),
  rateLimitByName("loginIpAccount"),
  loginHandler,
);
authRouter.post(
  "/logout",
  requireTrustedOrigin,
  optionalAuthenticate,
  requireCsrfTokenIfAuthenticated,
  logoutHandler,
);
authRouter.get("/me", authenticate, rateLimitByName("authMeUser"), meHandler);
authRouter.patch(
  "/me",
  requireTrustedOrigin,
  authenticate,
  requireCsrfToken,
  rateLimitByName("authWriteUser"),
  updateProfileHandler,
);
authRouter.patch(
  "/password",
  requireTrustedOrigin,
  authenticate,
  requireCsrfToken,
  rateLimitByName("passwordUser"),
  changePasswordHandler,
);
