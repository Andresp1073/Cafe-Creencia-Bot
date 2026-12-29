export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, statusCode = 500, code = "INTERNAL_ERROR", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown): AppError =>
  new AppError(message, 400, "BAD_REQUEST", details);

export const unauthorized = (message = "No autenticado"): AppError =>
  new AppError(message, 401, "UNAUTHORIZED");

export const forbidden = (message = "Acceso denegado"): AppError =>
  new AppError(message, 403, "FORBIDDEN");

export const notFound = (message = "Recurso no encontrado"): AppError =>
  new AppError(message, 404, "NOT_FOUND");

export const conflict = (message: string, details?: unknown): AppError =>
  new AppError(message, 409, "CONFLICT", details);
