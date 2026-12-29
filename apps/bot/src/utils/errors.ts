import { ApiError } from "../services/api/http-client.js";

export interface ErrorSummary {
  name: string;
  message: string;
  code?: string;
  status?: number;
}

export const summarizeError = (error: unknown): ErrorSummary => {
  if (error instanceof ApiError) {
    return {
      name: error.name,
      message: error.message,
      code: error.code,
      ...(error.status !== undefined ? { status: error.status } : {}),
    };
  }

  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }

  return { name: "UnknownError", message: "Error desconocido" };
};

export const userMessageForError = (error: unknown): string => {
  if (error instanceof ApiError) {
    if (error.code === "TIMEOUT") {
      return "La consulta tardó demasiado. Intenta de nuevo en unos segundos.";
    }

    if (error.code === "NETWORK_ERROR") {
      return "No pudimos conectar con el catálogo. Verifica que la API esté disponible e intenta de nuevo.";
    }

    if (error.code === "NOT_FOUND") {
      return "La información solicitada ya no está disponible.";
    }
  }

  return "Ocurrió un problema al consultar la información. Intenta de nuevo en unos minutos.";
};
