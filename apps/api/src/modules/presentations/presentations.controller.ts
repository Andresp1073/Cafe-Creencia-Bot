import type { Request, Response } from "express";

import { asyncHandler } from "../../utils/async-handler.js";
import { parseBody, parseParams, parseQuery } from "../../utils/validation.js";
import {
  adminPresentationQuerySchema,
  presentationCreateSchema,
  presentationIdParamSchema,
  presentationUpdateSchema,
} from "./presentations.schemas.js";
import {
  createPresentation,
  getAdminPresentation,
  listAdminPresentations,
  listPublicPresentations,
  updatePresentation,
} from "./presentations.service.js";

export const listPublicPresentationsHandler = asyncHandler(async (_req: Request, res: Response) => {
  const presentations = await listPublicPresentations();
  res.status(200).json({ data: presentations });
});

export const listAdminPresentationsHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseQuery(adminPresentationQuerySchema, req);
  const result = await listAdminPresentations(query);
  res.status(200).json(result);
});

export const getAdminPresentationHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(presentationIdParamSchema, req);
  const presentation = await getAdminPresentation(id);
  res.status(200).json({ data: presentation });
});

export const createPresentationHandler = asyncHandler(async (req: Request, res: Response) => {
  const input = parseBody(presentationCreateSchema, req);
  const presentation = await createPresentation(input);
  res.status(201).json({ data: presentation });
});

export const updatePresentationHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(presentationIdParamSchema, req);
  const input = parseBody(presentationUpdateSchema, req);
  const presentation = await updatePresentation(id, input);
  res.status(200).json({ data: presentation });
});
