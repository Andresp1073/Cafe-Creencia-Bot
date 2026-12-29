import type { NextFunction, Request, RequestHandler, Response } from "express";

type AsyncRequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => Promise<unknown> | unknown;

/**
 * Envuelve handlers async para que los rechazos lleguen al middleware de errores.
 * Express 5 ya lo hace, pero el wrapper mantiene los tipos explicitos y es compatible
 * con futuros cambios de version.
 */
export const asyncHandler = (handler: AsyncRequestHandler): RequestHandler => {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
};
