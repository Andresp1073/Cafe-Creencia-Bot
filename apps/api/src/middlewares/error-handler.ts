import { Prisma } from "@cafe-creencia/database";
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

import { getSafeRequestRoute, logger, serializeErrorForLog } from "../lib/logger.js";
import { AppError } from "../utils/app-error.js";

const zodDetails = (error: ZodError) =>
  error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
    code: issue.code,
  }));

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) {
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Datos de entrada invalidos",
        details: zodDetails(err),
      },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      res.status(409).json({
        error: {
          code: "UNIQUE_CONSTRAINT",
          message: "Ya existe un registro con esos datos",
        },
      });
      return;
    }

    if (err.code === "P2025") {
      res.status(404).json({
        error: { code: "NOT_FOUND", message: "Recurso no encontrado" },
      });
      return;
    }

    if (err.code === "P2003") {
      res.status(409).json({
        error: {
          code: "RELATION_CONSTRAINT",
          message: "La operacion viola una relacion existente",
        },
      });
      return;
    }
  }

  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      error: { code: "INVALID_JSON", message: "El cuerpo de la peticion no es JSON valido" },
    });
    return;
  }

  logger.error(
    { err: serializeErrorForLog(err), method: req.method, route: getSafeRequestRoute(req) },
    "Error no manejado",
  );

  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Error interno del servidor" },
  });
};
