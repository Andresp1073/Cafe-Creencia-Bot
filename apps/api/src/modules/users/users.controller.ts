import type { Request, Response } from "express";

import { parseQuery } from "../../utils/validation.js";
import { paginationQuerySchema } from "../../utils/pagination.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { listUsers } from "./users.service.js";

export const listUsersHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseQuery(paginationQuerySchema, req);
  const result = await listUsers(query);
  res.status(200).json(result);
});
