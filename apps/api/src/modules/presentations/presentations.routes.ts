import { Router } from "express";

import {
  createPresentationHandler,
  getAdminPresentationHandler,
  listAdminPresentationsHandler,
  listPublicPresentationsHandler,
  updatePresentationHandler,
} from "./presentations.controller.js";

export const publicPresentationsRouter = Router();
publicPresentationsRouter.get("/", listPublicPresentationsHandler);

export const adminPresentationsRouter = Router();
adminPresentationsRouter.get("/", listAdminPresentationsHandler);
adminPresentationsRouter.post("/", createPresentationHandler);
adminPresentationsRouter.get("/:id", getAdminPresentationHandler);
adminPresentationsRouter.patch("/:id", updatePresentationHandler);
