import type { RequestHandler } from "express";

import { notFound } from "../utils/app-error.js";

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(notFound("Ruta no encontrada"));
};
