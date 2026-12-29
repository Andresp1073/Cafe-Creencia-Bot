import type {
  Cart,
  ConsentStatus,
  Flavor,
  Notification,
  Order,
  OrderPreview,
  PaginationMeta,
  PaymentMethod,
  Presentation,
  Product,
  ProductVariant,
  TelegramCustomer,
  VariantWithProduct,
} from "../services/api/schemas.js";
import type { TelegramIdentity } from "../services/customers/customer-identity.js";
import type { Logger } from "../utils/logger.js";

export interface InlineKeyboardButton {
  text: string;
  callback_data: string;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

export interface BotView {
  text: string;
  keyboard: InlineKeyboardMarkup;
}

export interface ProductView extends BotView {
  shortCaption: string;
  photoUrl?: string;
}

export interface ProductsPage {
  data: Product[];
  meta: PaginationMeta;
}

export interface VariantsPage {
  data: VariantWithProduct[];
  meta: PaginationMeta;
}

export interface CatalogService {
  listProducts(page?: number): Promise<ProductsPage>;
  getProduct(id: string): Promise<Product>;
  listFlavors(): Promise<Flavor[]>;
  listPresentations(): Promise<Presentation[]>;
  listPricedVariants(page?: number): Promise<VariantsPage>;
  listVariantsByPresentation(presentationId: string, page?: number): Promise<VariantsPage>;
}

export type AdminOrderStatus =
  "CONFIRMED" | "READY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "REJECTED" | "CANCELLED";

export interface CreateOrderPayload {
  telegramId: string;
  idempotencyKey: string;
  deliveryMethod: "PICKUP" | "DELIVERY";
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string;
  deliveryCity?: string;
  deliveryNotes?: string;
  paymentMethodCode?: string;
  acceptDataConsent?: boolean;
  confirmPricingChanges?: boolean;
}

export interface OrdersPage {
  data: Order[];
  meta: PaginationMeta;
}

export interface BotApiService {
  identify(identity: TelegramIdentity): Promise<TelegramCustomer>;
  getCustomer(telegramId: string): Promise<TelegramCustomer>;
  saveConsent(telegramId: string, source?: string): Promise<TelegramCustomer>;
  listPaymentMethods(): Promise<PaymentMethod[]>;
  previewOrder(telegramId: string, deliveryMethod: "PICKUP" | "DELIVERY"): Promise<OrderPreview>;
  getCart(telegramId: string, deliveryMethod?: "PICKUP" | "DELIVERY"): Promise<Cart>;
  addToCart(telegramId: string, variantId: string, quantity?: number): Promise<Cart>;
  changeCartItem(telegramId: string, variantId: string, delta: 1 | -1): Promise<Cart>;
  removeCartItem(telegramId: string, variantId: string): Promise<Cart>;
  clearCart(telegramId: string): Promise<Cart>;
  createOrder(payload: CreateOrderPayload): Promise<{ order: Order; reused: boolean }>;
  listOrders(telegramId: string, page?: number): Promise<OrdersPage>;
  getOrder(telegramId: string, id: string): Promise<Order>;
  updateOrderStatus(
    id: string,
    status: AdminOrderStatus,
    options?: {
      actorTelegramId?: string;
      actorName?: string;
      reason?: string;
    },
  ): Promise<{ order: Order; changed: boolean }>;
  cancelOrder(
    telegramId: string,
    id: string,
    reason?: string,
  ): Promise<{ order: Order; changed: boolean }>;
  markOrderReady(
    id: string,
    options?: { notifyCustomer?: boolean },
  ): Promise<{ order: Order; alreadyReady: boolean }>;
  claimNotification(): Promise<Notification | null>;
  completeNotification(
    id: string,
    status: "SENT" | "FAILED",
    errorMessage?: string,
    telegramMessageId?: string,
  ): Promise<Notification>;
}

export interface HandlerDependencies {
  catalog: CatalogService;
  logger: Logger;
  api?: BotApiService;
}

export type {
  Cart,
  ConsentStatus,
  Flavor,
  Notification,
  Order,
  OrderPreview,
  PaginationMeta,
  PaymentMethod,
  Presentation,
  Product,
  ProductVariant,
  TelegramCustomer,
  VariantWithProduct,
};
