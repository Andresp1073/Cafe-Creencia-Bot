import { Router } from "express";

import {
  createFlavorHandler,
  getAdminFlavorHandler,
  listAdminFlavorsHandler,
  listPublicFlavorsHandler,
  updateFlavorHandler,
} from "./flavors.controller.js";

export const publicFlavorsRouter = Router();
publicFlavorsRouter.get("/", listPublicFlavorsHandler);

export const adminFlavorsRouter = Router();
adminFlavorsRouter.get("/", listAdminFlavorsHandler);
adminFlavorsRouter.post("/", createFlavorHandler);
adminFlavorsRouter.get("/:id", getAdminFlavorHandler);
adminFlavorsRouter.patch("/:id", updateFlavorHandler);
