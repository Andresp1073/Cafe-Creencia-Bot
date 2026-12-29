import type { Request, Response } from "express";

import { asyncHandler } from "../../utils/async-handler.js";
import { parseBody, parseQuery } from "../../utils/validation.js";
import { createStockMovementSchema, stockMovementQuerySchema } from "./inventory.schemas.js";
import { createStockMovement, listStockMovements } from "./inventory.service.js";

export const listStockMovementsHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseQuery(stockMovementQuerySchema, req);
  const result = await listStockMovements(query);
  res.status(200).json(result);
});

export const createStockMovementHandler = asyncHandler(async (req: Request, res: Response) => {
  const input = parseBody(createStockMovementSchema, req);
  const result = await createStockMovement(input, {
    userId: req.user!.id,
    name: req.user!.name,
  });
  res.status(201).json({ data: result });
});
