import { Router } from "express";

import { getAdminCustomerHandler, listAdminCustomersHandler } from "./customers.controller.js";

export const adminCustomersRouter = Router();
adminCustomersRouter.get("/", listAdminCustomersHandler);
adminCustomersRouter.get("/:id", getAdminCustomerHandler);
