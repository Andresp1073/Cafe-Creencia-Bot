import { Router } from "express";

import {
  getAdminOrderHandler,
  getAdminOrdersSummaryHandler,
  listAdminOrdersHandler,
  streamAdminOrdersHandler,
  updateAdminOrderStatusHandler,
} from "./orders.controller.js";

export const adminOrdersRouter = Router();
adminOrdersRouter.get("/", listAdminOrdersHandler);
adminOrdersRouter.get("/stream", streamAdminOrdersHandler);
adminOrdersRouter.get("/summary", getAdminOrdersSummaryHandler);
adminOrdersRouter.get("/:id", getAdminOrderHandler);
adminOrdersRouter.patch("/:id/status", updateAdminOrderStatusHandler);
