import { z } from "zod";

import { paginationQuerySchema } from "../../utils/pagination.js";

const telegramIdSchema = z
  .string()
  .trim()
  .regex(/^\d{1,20}$/, "telegramId debe contener solo digitos");

const variantIdSchema = z.string().trim().min(1).max(64);

export const deliveryMethodValues = ["PICKUP", "DELIVERY"] as const;

export const telegramQuerySchema = z.object({
  telegramId: telegramIdSchema,
});

export const identifyCustomerSchema = z.object({
  telegramId: telegramIdSchema,
  telegramUsername: z.string().trim().max(64).nullable().optional(),
  displayName: z.string().trim().max(120).nullable().optional(),
});

export const cartQuerySchema = telegramQuerySchema.extend({
  deliveryMethod: z.enum(deliveryMethodValues).optional(),
});

export const addCartItemSchema = z.object({
  telegramId: telegramIdSchema,
  variantId: variantIdSchema,
  quantity: z.number().int().min(1).max(99).default(1),
});

export const cartItemActionSchema = z.object({
  telegramId: telegramIdSchema,
  delta: z.union([z.literal(1), z.literal(-1)]),
});

export const cartItemParamsSchema = z.object({
  variantId: variantIdSchema,
});

export const removeCartItemSchema = z.object({
  telegramId: telegramIdSchema,
});

export const clearCartSchema = z.object({
  telegramId: telegramIdSchema,
});

const paymentMethodCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9_-]+$/i);

export const createOrderSchema = z
  .object({
    telegramId: telegramIdSchema,
    idempotencyKey: z.string().uuid(),
    deliveryMethod: z.enum(deliveryMethodValues),
    customerName: z.string().trim().min(2).max(120),
    customerPhone: z.string().trim().min(7).max(30),
    deliveryAddress: z.string().trim().min(5).max(300).optional(),
    deliveryCity: z.string().trim().min(2).max(120).optional(),
    deliveryNotes: z.string().trim().max(500).optional(),
    paymentMethodCode: paymentMethodCodeSchema.optional(),
    acceptDataConsent: z.boolean().optional(),
    confirmPricingChanges: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.deliveryMethod === "DELIVERY") {
      if (!value.deliveryAddress) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["deliveryAddress"],
          message: "La direccion es obligatoria para entrega a domicilio",
        });
      }

      if (!value.deliveryCity) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["deliveryCity"],
          message: "La ciudad es obligatoria para entrega a domicilio",
        });
      }
    }
  });

export const customerOrdersQuerySchema = paginationQuerySchema.extend({
  telegramId: telegramIdSchema,
});

export const customerOrderParamsSchema = z.object({
  id: z.string().trim().min(1),
});

export const notificationResultSchema = z.object({
  status: z.enum(["SENT", "FAILED"]),
  errorMessage: z.string().trim().max(1000).optional(),
  telegramMessageId: z.string().trim().max(100).optional(),
});

export const consentSchema = z.object({
  telegramId: telegramIdSchema,
  accepted: z.literal(true),
  source: z.string().trim().min(1).max(60).default("telegram_bot"),
});

export const orderPreviewSchema = z.object({
  telegramId: telegramIdSchema,
  deliveryMethod: z.enum(deliveryMethodValues),
});

export const customerCancelOrderSchema = z.object({
  telegramId: telegramIdSchema,
  reason: z.string().trim().max(300).optional(),
});

export const adminStatusSchema = z.object({
  status: z.enum(["CONFIRMED", "READY", "OUT_FOR_DELIVERY", "DELIVERED", "REJECTED", "CANCELLED"]),
  actorTelegramId: telegramIdSchema.optional(),
  actorName: z.string().trim().max(120).optional(),
  reason: z.string().trim().max(300).optional(),
});

export const readyOrderSchema = z.object({
  notifyCustomer: z.boolean().optional(),
});

export type IdentifyCustomerInput = z.infer<typeof identifyCustomerSchema>;
export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type CartItemActionInput = z.infer<typeof cartItemActionSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export const notificationIdParamSchema = z.object({ id: z.string().trim().min(1) });
