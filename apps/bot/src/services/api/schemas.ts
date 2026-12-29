import { z } from "zod";

export const imageUrlSchema = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}, "La URL de imagen no es v�lida");

export const deliveryMethodSchema = z.enum(["PICKUP", "DELIVERY"]);

export const orderStatusSchema = z.enum([
  "PENDING",
  "PROCESSING",
  "CONFIRMED",
  "READY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "REJECTED",
  "CANCELLED",
]);

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().nullable(),
    requestId: z.string().optional(),
  }),
});

export const errorResponseSchema = apiErrorSchema;

export const paginationMetaSchema = z.object({
  page: z.number().int().positive(),
  pageSize: z.number().int().positive().optional(),
  limit: z.number().int().positive().optional(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export const paginatedSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    data: z.array(itemSchema),
    meta: paginationMetaSchema,
  });

export const presentationSchema = z.object({
  id: z.string(),
  name: z.string(),
  weightGrams: z.number().int(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const flavorSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const variantSchema = z.object({
  id: z.string(),
  productId: z.string(),
  presentationId: z.string(),
  flavorId: z.string(),
  sku: z.string().nullable(),
  priceCents: z.number().int().nonnegative(),
  stock: z.number().int().nullable(),
  isAvailable: z.boolean(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  presentation: presentationSchema,
  flavor: flavorSchema,
});

export const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  imageUrl: imageUrlSchema.nullable(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  variants: z.array(variantSchema),
});

export const productListResponseSchema = paginatedSchema(productSchema);
export const productsPageSchema = productListResponseSchema;
export const productResponseSchema = z.object({ data: productSchema });

export const variantWithProductSchema = variantSchema.extend({
  product: productSchema.pick({
    id: true,
    name: true,
    description: true,
    imageUrl: true,
    isActive: true,
    createdAt: true,
    updatedAt: true,
  }),
});

export const variantListResponseSchema = paginatedSchema(variantWithProductSchema);
export const variantsPageSchema = variantListResponseSchema;
export const flavorListResponseSchema = z.object({ data: z.array(flavorSchema) });
export const presentationListResponseSchema = z.object({ data: z.array(presentationSchema) });

export const telegramCustomerSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  telegramId: z.string().nullable(),
  telegramUsername: z.string().nullable(),
  deliveryAddress: z.string().nullable().optional(),
  deliveryCity: z.string().nullable().optional(),
  dataConsentAcceptedAt: z.string().nullable().optional(),
  dataConsentSource: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const consentStatusSchema = z.object({
  dataConsentAcceptedAt: z.string().nullable(),
  dataConsentSource: z.string().nullable(),
  requiresConsent: z.boolean(),
});

export const paymentMethodSchema = z.object({
  code: z.string(),
  label: z.string(),
});

export const paymentMethodsResponseSchema = z.object({
  data: z.array(paymentMethodSchema),
});

export const cartItemSchema = z.object({
  variantId: z.string(),
  quantity: z.number().int(),
  productName: z.string(),
  flavorName: z.string(),
  presentationName: z.string(),
  presentationWeightGrams: z.number().int(),
  unitPriceCents: z.number().int(),
  lineTotalCents: z.number().int(),
  stock: z.number().int().nullable(),
  available: z.boolean(),
});

export const cartSchema = z.object({
  items: z.array(cartItemSchema),
  itemCount: z.number().int(),
  subtotalCents: z.number().int(),
  deliveryMethod: deliveryMethodSchema,
  deliveryFeeCents: z.number().int().nullable(),
  deliveryFeeConfigured: z.boolean(),
  totalCents: z.number().int().nullable(),
});

const orderItemBaseSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  variantId: z.string().nullable().optional(),
  productName: z.string(),
  flavorName: z.string(),
  presentationName: z.string(),
  sku: z.string().nullable().optional(),
  variantName: z.string().optional(),
  quantity: z.number().int(),
  unitPriceCents: z.number().int(),
  lineTotalCents: z.number().int(),
  notes: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const orderItemSchema = orderItemBaseSchema.transform((item) => ({
  ...item,
  variantName: item.variantName ?? `${item.flavorName} ${item.presentationName}`.trim(),
}));

const orderBaseSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  dailyNumber: z.number().int().nullable().optional(),
  orderDate: z.string().nullable().optional(),
  status: orderStatusSchema,
  deliveryMethod: deliveryMethodSchema,
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  deliveryName: z.string().nullable().optional(),
  deliveryPhone: z.string().nullable().optional(),
  customer: z
    .object({
      id: z.string().optional(),
      telegramId: z.string().nullable().optional(),
      telegramUsername: z.string().nullable().optional(),
      name: z.string().nullable().optional(),
      phone: z.string().nullable().optional(),
      fullName: z.string().optional(),
      deliveryAddress: z.string().nullable().optional(),
      deliveryCity: z.string().nullable().optional(),
      dataConsentAcceptedAt: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  deliveryAddress: z.string().nullable().optional(),
  deliveryCity: z.string().nullable().optional(),
  deliveryNotes: z.string().nullable().optional(),
  paymentMethodCode: z.string().nullable().optional(),
  paymentMethodLabel: z.string().nullable().optional(),
  subtotalCents: z.number().int(),
  discountCents: z.number().int().optional().default(0),
  deliveryFeeCents: z.number().int(),
  totalCents: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
  placedAt: z.string().optional(),
  confirmedAt: z.string().nullable().optional(),
  readyAt: z.string().nullable().optional(),
  outForDeliveryAt: z.string().nullable().optional(),
  deliveredAt: z.string().nullable().optional(),
  rejectedAt: z.string().nullable().optional(),
  cancelledAt: z.string().nullable().optional(),
  cancelledBy: z.string().nullable().optional(),
  cancelReason: z.string().nullable().optional(),
  items: z.array(orderItemSchema),
});

export const orderSchema = orderBaseSchema.transform((order) => ({
  ...order,
  customerName:
    order.customerName ??
    order.deliveryName ??
    order.customer?.fullName ??
    order.customer?.name ??
    "",
  customerPhone: order.customerPhone ?? order.deliveryPhone ?? order.customer?.phone ?? "",
  deliveryAddress: order.deliveryAddress ?? order.customer?.deliveryAddress ?? null,
  deliveryCity: order.deliveryCity ?? order.customer?.deliveryCity ?? null,
  deliveryNotes: order.deliveryNotes ?? null,
}));

export const orderPageSchema = paginatedSchema(orderSchema);
export const orderListResponseSchema = orderPageSchema;

export const createOrderResultSchema = z.object({
  order: orderSchema,
  reused: z.boolean(),
});

export const notificationSchema = z.object({
  id: z.string(),
  orderId: z.string().nullable().optional(),
  channel: z.enum(["TELEGRAM"]),
  type: z.string(),
  status: z.enum(["PENDING", "PROCESSING", "SENT", "FAILED", "SKIPPED"]),
  recipient: z.string().nullable().optional(),
  recipientChatId: z.string().nullable().optional(),
  recipientTelegramId: z.string().nullable().optional(),
  attempts: z.number().int(),
  errorMessage: z.string().nullable().optional(),
  lastError: z.string().nullable().optional(),
  telegramMessageId: z.string().nullable().optional(),
  dedupeKey: z.string().nullable().optional(),
  sentAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
  order: orderSchema.nullable().optional(),
  payload: z.unknown().nullable().optional(),
});

const notificationPayloadItemSchema = z.object({
  productName: z.string(),
  flavorName: z.string(),
  presentationName: z.string(),
  quantity: z.number().int(),
  unitPriceCents: z.number().int(),
  lineTotalCents: z.number().int(),
});

export const notificationPayloadSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  dailyNumber: z.number().int().nullable().optional(),
  status: orderStatusSchema,
  customerName: z.string(),
  customerPhone: z.string(),
  telegramUsername: z.string().nullable().optional(),
  customerTelegramId: z.string().nullable().optional(),
  deliveryMethod: deliveryMethodSchema,
  deliveryAddress: z.string().nullable().optional(),
  deliveryCity: z.string().nullable().optional(),
  deliveryNotes: z.string().nullable().optional(),
  subtotalCents: z.number().int(),
  deliveryFeeCents: z.number().int(),
  totalCents: z.number().int(),
  paymentMethodLabel: z.string().nullable().optional(),
  items: z.array(notificationPayloadItemSchema),
});

export const notificationResultSchema = z.object({
  status: z.enum(["SENT", "FAILED"]),
  errorMessage: z.string().optional(),
  telegramMessageId: z.string().optional(),
});

export const orderPreviewLineSchema = cartItemSchema.extend({
  sellable: z.boolean(),
  available: z.boolean(),
});

export const orderPreviewSchema = z.object({
  customer: z.object({
    name: z.string(),
    phone: z.string().nullable(),
    deliveryAddress: z.string().nullable().optional(),
    deliveryCity: z.string().nullable().optional(),
    dataConsentAcceptedAt: z.string().nullable().optional(),
  }),
  deliveryMethod: deliveryMethodSchema,
  items: z.array(orderPreviewLineSchema),
  unavailable: z.array(orderPreviewLineSchema),
  subtotalCents: z.number().int(),
  discountCents: z.number().int(),
  deliveryFeeCents: z.number().int(),
  totalCents: z.number().int(),
  canConfirm: z.boolean(),
});

export const orderPreviewResponseSchema = z.object({ data: orderPreviewSchema });

export const customerResponseSchema = z.object({ data: telegramCustomerSchema });
export const consentStatusResponseSchema = z.object({ data: consentStatusSchema });
export const cartResponseSchema = z.object({ data: cartSchema });
export const orderResponseSchema = z.object({
  data: orderSchema,
  meta: z
    .object({
      reused: z.boolean().optional(),
      alreadyReady: z.boolean().optional(),
      changed: z.boolean().optional(),
    })
    .optional(),
});
export const notificationResponseSchema = z.object({ data: notificationSchema.nullable() });

export type TelegramCustomer = z.infer<typeof telegramCustomerSchema>;
export type ConsentStatus = z.infer<typeof consentStatusSchema>;
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;
export type Cart = z.infer<typeof cartSchema>;
export type CartItem = z.infer<typeof cartItemSchema>;
export type Order = z.infer<typeof orderSchema>;
export type Notification = z.infer<typeof notificationSchema>;
export type NotificationPayload = z.infer<typeof notificationPayloadSchema>;
export type OrderPreview = z.infer<typeof orderPreviewSchema>;
export type PaginationMeta = z.infer<typeof paginationMetaSchema>;
export type Presentation = z.infer<typeof presentationSchema>;
export type Flavor = z.infer<typeof flavorSchema>;
export type ProductVariant = z.infer<typeof variantSchema>;
export type Product = z.infer<typeof productSchema>;
export type ProductsPage = z.infer<typeof productsPageSchema>;
export type VariantWithProduct = z.infer<typeof variantWithProductSchema>;
export type VariantsPage = z.infer<typeof variantsPageSchema>;
