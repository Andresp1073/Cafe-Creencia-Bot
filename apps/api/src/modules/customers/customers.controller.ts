import type { Request, Response } from "express";

import { asyncHandler } from "../../utils/async-handler.js";
import { parseParams, parseQuery } from "../../utils/validation.js";
import { customerIdParamSchema, customerQuerySchema } from "./customers.schemas.js";
import { getAdminCustomer, listAdminCustomers } from "./customers.service.js";

export const listAdminCustomersHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseQuery(customerQuerySchema, req);
  const result = await listAdminCustomers(query);
  res.status(200).json(result);
});

export const getAdminCustomerHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(customerIdParamSchema, req);
  const customer = await getAdminCustomer(id);
  res.status(200).json({ data: customer });
});
