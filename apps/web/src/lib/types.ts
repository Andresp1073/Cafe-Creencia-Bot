export type UserRole = "ADMIN" | "STAFF";

export type Notify = (message: string, tone?: "success" | "error") => void;

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface ApiEnvelope<T> {
  data: T;
}

export interface AuthSession {
  user: AdminUser;
  csrfToken: string;
}

export type LoginResult = AuthSession;

export interface ChangePasswordResult extends AuthSession {
  changed: boolean;
}

export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "READY"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "REJECTED"
  | "CANCELLED";

export type DeliveryMethod = "PICKUP" | "DELIVERY";

export type AdminStatusTarget =
  "CONFIRMED" | "READY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "REJECTED" | "CANCELLED";

export interface ProductSummary {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { variants: number };
}

export interface Flavor {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Presentation {
  id: string;
  name: string;
  weightGrams: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Variant {
  id: string;
  productId: string;
  flavorId: string;
  presentationId: string;
  sku: string | null;
  priceCents: number;
  stock: number | null;
  isAvailable: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  product: { id: string; name: string };
  flavor: { id: string; name: string };
  presentation: { id: string; name: string; weightGrams: number };
}

export type StockMovementType = "INITIAL" | "RESTOCK" | "ADJUSTMENT" | "ORDER" | "ORDER_CANCEL";

export interface StockMovement {
  id: string;
  variantId: string;
  orderId: string | null;
  orderItemId: string | null;
  type: StockMovementType;
  quantity: number;
  previousStock: number | null;
  newStock: number | null;
  reason: string | null;
  createdByUserId: string | null;
  createdByName: string | null;
  createdAt: string;
  variant: {
    id: string;
    sku: string | null;
    stock: number | null;
    isActive: boolean;
    isAvailable: boolean;
    product: { id: string; name: string };
    flavor: { id: string; name: string };
    presentation: { id: string; name: string };
  };
  order: { id: string; orderNumber: string } | null;
  createdBy: { id: string; name: string } | null;
}

export interface StockMovementResult {
  variant: Variant;
  movement: StockMovement;
}

export interface OrderCustomerSummary {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  telegramUsername: string | null;
}

export interface OrderListRow {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  subtotalCents: number;
  discountCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  paymentMethodCode: string | null;
  paymentMethodLabel: string | null;
  deliveryName: string | null;
  deliveryPhone: string | null;
  deliveryAddress: string | null;
  deliveryCity: string | null;
  deliveryNotes: string | null;
  placedAt: string;
  createdAt: string;
  updatedAt: string;
  customer: OrderCustomerSummary | null;
  _count?: { items: number };
}

export interface OrderItem {
  id: string;
  variantId: string | null;
  productName: string;
  flavorName: string;
  presentationName: string;
  sku: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  notes: string | null;
}

export interface OrderNotification {
  id: string;
  type: string;
  status: "PENDING" | "PROCESSING" | "SENT" | "FAILED";
  recipientTelegramId: string | null;
  errorMessage: string | null;
  attempts: number;
  sentAt: string | null;
  createdAt: string;
}

export interface OrderDetail extends OrderListRow {
  confirmedAt: string | null;
  readyAt: string | null;
  outForDeliveryAt: string | null;
  deliveredAt: string | null;
  rejectedAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  statusUpdatedByName: string | null;
  items: OrderItem[];
  notifications: OrderNotification[];
}

export interface OrdersSummary {
  totalOrders: number;
  ordersToday: number;
  ordersByStatus: Record<OrderStatus, number>;
  activeProducts: number;
  activeVariants: number;
  lowStockVariants: number;
  totalCustomers: number;
}

export interface CustomerListRow {
  id: string;
  telegramId: string | null;
  telegramUsername: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  deliveryAddress: string | null;
  deliveryCity: string | null;
  isActive: boolean;
  dataConsentAcceptedAt: string | null;
  lastAccessAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { orders: number; addresses: number };
}

export interface CustomerAddress {
  id: string;
  label: string | null;
  address: string;
  city: string;
  isDefault: boolean;
}

export interface CustomerDetail extends CustomerListRow {
  addresses: CustomerAddress[];
  orders: OrderListRow[];
}

export interface PageParams {
  page?: number;
  limit?: number;
}
