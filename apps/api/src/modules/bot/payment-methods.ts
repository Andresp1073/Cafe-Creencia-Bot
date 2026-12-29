import { env } from "../../config/env.js";
import { badRequest } from "../../utils/app-error.js";

export type PaymentMethod = { code: string; label: string };

export const getPaymentMethods = (): PaymentMethod[] => env.PAYMENT_METHODS;

export const resolvePaymentMethod = (code: string): PaymentMethod => {
  const normalized = code.trim().toLowerCase();
  const method = getPaymentMethods().find((item) => item.code.toLowerCase() === normalized);

  if (!method) {
    throw badRequest("Metodo de pago invalido");
  }

  return method;
};
