import { Router } from "express";

import {
  createVariantHandler,
  getAdminVariantHandler,
  listAdminVariantsHandler,
  listPublicVariantsHandler,
  updateVariantHandler,
} from "./variants.controller.js";

export const publicVariantsRouter = Router();
publicVariantsRouter.get("/", listPublicVariantsHandler);

export const adminVariantsRouter = Router();
adminVariantsRouter.get("/", listAdminVariantsHandler);
adminVariantsRouter.post("/", createVariantHandler);
adminVariantsRouter.get("/:id", getAdminVariantHandler);
adminVariantsRouter.patch("/:id", updateVariantHandler);
