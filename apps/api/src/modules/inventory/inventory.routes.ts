import { Router } from "express";

import { createStockMovementHandler, listStockMovementsHandler } from "./inventory.controller.js";

export const adminInventoryRouter = Router();
adminInventoryRouter.get("/movements", listStockMovementsHandler);
adminInventoryRouter.post("/movements", createStockMovementHandler);
