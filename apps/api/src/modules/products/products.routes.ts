import { Router } from "express";

import {
  createProductHandler,
  getAdminProductHandler,
  getPublicProductHandler,
  listAdminProductsHandler,
  listPublicProductsHandler,
  setProductStatusHandler,
  updateProductHandler,
} from "./products.controller.js";

export const publicProductsRouter = Router();
publicProductsRouter.get("/", listPublicProductsHandler);
publicProductsRouter.get("/:id", getPublicProductHandler);

export const adminProductsRouter = Router();
adminProductsRouter.get("/", listAdminProductsHandler);
adminProductsRouter.post("/", createProductHandler);
adminProductsRouter.get("/:id", getAdminProductHandler);
adminProductsRouter.patch("/:id", updateProductHandler);
adminProductsRouter.patch("/:id/status", setProductStatusHandler);
