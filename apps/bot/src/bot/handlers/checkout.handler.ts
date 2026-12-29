import { randomUUID } from "node:crypto";

import type { Context } from "telegraf";

import { extractTelegramIdentity } from "../../services/customers/customer-identity.js";
import type { BotApiService, HandlerDependencies } from "../../types/bot.js";
import { summarizeError, userMessageForError } from "../../utils/errors.js";
import { answerCallback, replyView, sendView } from "../../utils/telegram.js";
import { buildCartView } from "../views/cart.view.js";
import {
  buildCheckoutConsentView,
  buildCheckoutMethodView,
  buildCheckoutPaymentView,
  buildCheckoutPromptView,
  buildCheckoutSummaryView,
  buildCheckoutUnavailableView,
  buildOrderCreatedView,
  type CheckoutSummary,
} from "../views/checkout.view.js";
import { buildErrorView, buildMenuView } from "../views/main.view.js";
import { readMatch } from "./match.js";
import { withErrorHandling, type BotHandler } from "./with-error-handling.js";

type CheckoutStage = "CONSENT" | "NAME" | "PHONE" | "ADDRESS" | "CITY" | "PAYMENT" | "CONFIRM";

interface CheckoutState {
  stage: CheckoutStage;
  deliveryMethod: CheckoutSummary["deliveryMethod"];
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  deliveryCity?: string;
  paymentMethodCode?: string;
  paymentMethodLabel?: string;
  idempotencyKey?: string;
  consentAccepted?: boolean;
  updatedAt: number;
}

const STATE_TTL_MS = 15 * 60 * 1000;

const requireApi = (dependencies: HandlerDependencies): BotApiService => {
  if (!dependencies.api) {
    throw new Error("El servicio interno del bot no esta configurado");
  }

  return dependencies.api;
};

const identityOf = (ctx: Context) => extractTelegramIdentity(ctx.from);

const phoneIsValid = (value: string): boolean => /^[+\d][\d\s()-]{6,29}$/.test(value);

export interface CheckoutFlow {
  start: BotHandler;
  method: BotHandler;
  consent: BotHandler;
  payment: BotHandler;
  confirm: BotHandler;
  edit: BotHandler;
  cancel: BotHandler;
  cancelCommand: BotHandler;
  text: (ctx: Context) => Promise<boolean>;
}

export const createCheckoutFlow = (dependencies: HandlerDependencies): CheckoutFlow => {
  const states = new Map<string, CheckoutState>();

  const currentState = (telegramId: string): CheckoutState | undefined => {
    const state = states.get(telegramId);

    if (state && Date.now() - state.updatedAt > STATE_TTL_MS) {
      states.delete(telegramId);
      return undefined;
    }

    return state;
  };

  const saveState = (
    telegramId: string,
    state: Omit<CheckoutState, "updatedAt">,
  ): CheckoutState => {
    const next: CheckoutState = { ...state, updatedAt: Date.now() };
    states.set(telegramId, next);
    return next;
  };

  const prompt = (ctx: Context, message: string) =>
    replyView(ctx, buildCheckoutPromptView(message));

  const showSummary = async (
    ctx: Context,
    api: BotApiService,
    telegramId: string,
    state: CheckoutState,
  ): Promise<void> => {
    const cart = await api.getCart(telegramId, state.deliveryMethod);

    if (cart.items.length === 0) {
      states.delete(telegramId);
      await sendView(ctx, buildCartView(cart));
      return;
    }

    const preview = await api.previewOrder(telegramId, state.deliveryMethod);

    if (!preview.canConfirm) {
      await sendView(ctx, buildCheckoutUnavailableView(preview.unavailable));
      return;
    }

    const next = saveState(telegramId, {
      ...state,
      stage: "CONFIRM",
      idempotencyKey: state.idempotencyKey ?? randomUUID(),
    });
    await sendView(
      ctx,
      buildCheckoutSummaryView(preview, {
        deliveryMethod: next.deliveryMethod,
        customerName: next.customerName ?? "",
        customerPhone: next.customerPhone ?? "",
        ...(next.deliveryAddress ? { deliveryAddress: next.deliveryAddress } : {}),
        ...(next.deliveryCity ? { deliveryCity: next.deliveryCity } : {}),
        ...(next.paymentMethodLabel ? { paymentMethodLabel: next.paymentMethodLabel } : {}),
      }),
    );
  };

  const continueCustomer = async (
    ctx: Context,
    api: BotApiService,
    telegramId: string,
    state: CheckoutState,
  ): Promise<void> => {
    if (!state.customerName) {
      saveState(telegramId, { ...state, stage: "NAME" });
      await prompt(ctx, "Escribe tu nombre completo.");
      return;
    }

    if (!state.customerPhone) {
      saveState(telegramId, { ...state, stage: "PHONE" });
      await prompt(ctx, "Escribe tu numero de telefono.");
      return;
    }

    if (state.deliveryMethod === "DELIVERY" && !state.deliveryAddress) {
      saveState(telegramId, { ...state, stage: "ADDRESS" });
      await prompt(ctx, "Escribe la direccion de entrega.");
      return;
    }

    if (state.deliveryMethod === "DELIVERY" && !state.deliveryCity) {
      saveState(telegramId, { ...state, stage: "CITY" });
      await prompt(ctx, "Escribe la ciudad de entrega.");
      return;
    }

    const methods = await api.listPaymentMethods();

    if (methods.length === 0) {
      throw new Error("No hay metodos de pago configurados");
    }

    if (state.paymentMethodCode) {
      const selected = methods.find((method) => method.code === state.paymentMethodCode);

      if (selected) {
        const next = saveState(telegramId, {
          ...state,
          paymentMethodLabel: selected.label,
        });
        await showSummary(ctx, api, telegramId, next);
        return;
      }
    }

    const onlyMethod = methods[0];

    if (methods.length === 1 && onlyMethod) {
      const next = saveState(telegramId, {
        ...state,
        paymentMethodCode: onlyMethod.code,
        paymentMethodLabel: onlyMethod.label,
      });
      await showSummary(ctx, api, telegramId, next);
      return;
    }

    saveState(telegramId, { ...state, stage: "PAYMENT" });
    await sendView(ctx, buildCheckoutPaymentView(methods));
  };

  const start = withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx);
    const api = requireApi(dependencies);
    const identity = identityOf(ctx);

    if (!identity) {
      await answerCallback(ctx, "No se pudo identificar tu usuario");
      return;
    }

    await api.identify(identity);
    const cart = await api.getCart(identity.telegramId);

    if (cart.items.length === 0) {
      await sendView(ctx, buildCartView(cart));
      return;
    }

    states.delete(identity.telegramId);
    await sendView(ctx, buildCheckoutMethodView(cart.deliveryFeeConfigured));
  });

  const method = withErrorHandling(dependencies, async (ctx) => {
    const methodValue = readMatch(ctx, 1);
    const api = requireApi(dependencies);
    const identity = identityOf(ctx);

    if (!identity) {
      await answerCallback(ctx, "No se pudo identificar tu usuario");
      return;
    }

    if (methodValue !== "PICKUP" && methodValue !== "DELIVERY") {
      await answerCallback(ctx, "Opcion no disponible");
      await sendView(ctx, buildCheckoutMethodView());
      return;
    }

    await api.identify(identity);
    const cart = await api.getCart(identity.telegramId, methodValue);

    if (cart.items.length === 0) {
      states.delete(identity.telegramId);
      await answerCallback(ctx, "Tu carrito esta vacio");
      await sendView(ctx, buildCartView(cart));
      return;
    }

    if (methodValue === "DELIVERY" && !cart.deliveryFeeConfigured) {
      await answerCallback(ctx, "El envio no esta disponible");
      await sendView(ctx, buildCheckoutMethodView(false));
      return;
    }

    const preview = await api.previewOrder(identity.telegramId, methodValue);

    if (!preview.canConfirm) {
      await answerCallback(ctx, "Hay productos no disponibles");
      await sendView(ctx, buildCheckoutUnavailableView(preview.unavailable));
      return;
    }

    const consentAccepted = preview.customer.dataConsentAcceptedAt !== null;
    const next = saveState(identity.telegramId, {
      stage: consentAccepted ? "NAME" : "CONSENT",
      deliveryMethod: methodValue,
      ...(consentAccepted ? { consentAccepted: true } : {}),
      ...(preview.customer.name ? { customerName: preview.customer.name } : {}),
      ...(preview.customer.phone ? { customerPhone: preview.customer.phone } : {}),
      ...(preview.customer.deliveryAddress
        ? { deliveryAddress: preview.customer.deliveryAddress }
        : {}),
      ...(preview.customer.deliveryCity ? { deliveryCity: preview.customer.deliveryCity } : {}),
    });
    await answerCallback(ctx);

    if (next.stage === "CONSENT") {
      await sendView(ctx, buildCheckoutConsentView());
      return;
    }

    await continueCustomer(ctx, api, identity.telegramId, next);
  });

  const consent = withErrorHandling(dependencies, async (ctx) => {
    const api = requireApi(dependencies);
    const identity = identityOf(ctx);
    const accepted = readMatch(ctx, 1) === "yes";

    if (!identity) {
      await answerCallback(ctx, "No se pudo identificar tu usuario");
      return;
    }

    const state = currentState(identity.telegramId);

    if (!state || state.stage !== "CONSENT") {
      await answerCallback(ctx, "La sesion de checkout expiro");
      return;
    }

    if (!accepted) {
      states.delete(identity.telegramId);
      await answerCallback(ctx, "Sin autorizacion no podemos continuar");
      await sendView(ctx, buildMenuView());
      return;
    }

    await api.saveConsent(identity.telegramId, "telegram_bot_checkout");
    const next: CheckoutState = { ...state, consentAccepted: true, updatedAt: Date.now() };
    states.set(identity.telegramId, next);
    await answerCallback(ctx, "Autorizacion registrada");
    await continueCustomer(ctx, api, identity.telegramId, next);
  });

  const payment = withErrorHandling(dependencies, async (ctx) => {
    const api = requireApi(dependencies);
    const identity = identityOf(ctx);
    const code = readMatch(ctx, 1);

    if (!identity || !code) {
      await answerCallback(ctx, "Opcion no disponible");
      return;
    }

    const state = currentState(identity.telegramId);

    if (!state || state.stage !== "PAYMENT") {
      await answerCallback(ctx, "La sesion de checkout expiro");
      return;
    }

    const methods = await api.listPaymentMethods();
    const selected = methods.find((method) => method.code === code);

    if (!selected) {
      await answerCallback(ctx, "Metodo de pago no disponible");
      await sendView(ctx, buildCheckoutPaymentView(methods));
      return;
    }

    const next = saveState(identity.telegramId, {
      ...state,
      paymentMethodCode: selected.code,
      paymentMethodLabel: selected.label,
    });
    await answerCallback(ctx, "Metodo de pago seleccionado");
    await showSummary(ctx, api, identity.telegramId, next);
  });

  const text = async (ctx: Context): Promise<boolean> => {
    if (!ctx.text || ctx.text.startsWith("/")) {
      return false;
    }

    const identity = identityOf(ctx);
    if (!identity) {
      return false;
    }

    const state = currentState(identity.telegramId);
    if (!state) {
      return false;
    }

    try {
      const value = ctx.text.trim();

      if (state.stage === "NAME") {
        if (value.length < 2 || value.length > 120) {
          await prompt(ctx, "Escribe un nombre valido (entre 2 y 120 caracteres).");
          return true;
        }

        const next = saveState(identity.telegramId, { ...state, customerName: value });
        await continueCustomer(ctx, requireApi(dependencies), identity.telegramId, next);
        return true;
      }

      if (state.stage === "PHONE") {
        if (!phoneIsValid(value)) {
          await prompt(
            ctx,
            "Escribe un telefono valido (solo numeros, espacios, +, - o parentesis).",
          );
          return true;
        }

        const next = saveState(identity.telegramId, { ...state, customerPhone: value });
        await continueCustomer(ctx, requireApi(dependencies), identity.telegramId, next);
        return true;
      }

      if (state.stage === "ADDRESS") {
        if (value.length < 5 || value.length > 300) {
          await prompt(ctx, "Escribe una direccion valida.");
          return true;
        }

        saveState(identity.telegramId, { ...state, deliveryAddress: value, stage: "CITY" });
        await prompt(ctx, "Escribe la ciudad de entrega.");
        return true;
      }

      if (state.stage === "CITY") {
        if (value.length < 2 || value.length > 120) {
          await prompt(ctx, "Escribe una ciudad valida.");
          return true;
        }

        const next = saveState(identity.telegramId, { ...state, deliveryCity: value });
        await continueCustomer(ctx, requireApi(dependencies), identity.telegramId, next);
        return true;
      }

      await prompt(ctx, "Usa los botones para confirmar o cancelar el pedido.");
      return true;
    } catch (error) {
      dependencies.logger.error("Error en el flujo de checkout", {
        error: summarizeError(error),
      });
      await sendView(ctx, buildErrorView(userMessageForError(error)));
      return true;
    }
  };

  const confirm = withErrorHandling(dependencies, async (ctx) => {
    const api = requireApi(dependencies);
    const identity = identityOf(ctx);

    if (!identity) {
      await answerCallback(ctx, "No se pudo identificar tu usuario");
      return;
    }

    const state = currentState(identity.telegramId);

    if (!state || state.stage !== "CONFIRM" || !state.customerName || !state.customerPhone) {
      await answerCallback(ctx, "No hay un pedido en curso");
      await sendView(ctx, buildMenuView());
      return;
    }

    if (state.deliveryMethod === "DELIVERY" && (!state.deliveryAddress || !state.deliveryCity)) {
      await answerCallback(ctx, "Faltan datos de entrega");
      await sendView(ctx, buildMenuView());
      return;
    }

    if (state.consentAccepted !== true) {
      await answerCallback(ctx, "Debes aceptar el tratamiento de datos personales");
      await sendView(ctx, buildMenuView());
      return;
    }

    const idempotencyKey = state.idempotencyKey ?? randomUUID();
    const result = await api.createOrder({
      telegramId: identity.telegramId,
      idempotencyKey,
      deliveryMethod: state.deliveryMethod,
      customerName: state.customerName,
      customerPhone: state.customerPhone,
      ...(state.deliveryMethod === "DELIVERY"
        ? {
            deliveryAddress: state.deliveryAddress,
            deliveryCity: state.deliveryCity,
          }
        : {}),
      ...(state.paymentMethodCode ? { paymentMethodCode: state.paymentMethodCode } : {}),
      acceptDataConsent: true,
    });

    states.delete(identity.telegramId);
    await answerCallback(ctx, result.reused ? "Pedido ya registrado" : "Pedido creado");
    await sendView(ctx, buildOrderCreatedView(result.order));
  });

  const edit = withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx);
    const identity = identityOf(ctx);

    if (!identity) {
      await answerCallback(ctx, "No se pudo identificar tu usuario");
      return;
    }

    const state = currentState(identity.telegramId);

    if (!state || state.stage !== "CONFIRM") {
      await answerCallback(ctx, "No hay un pedido en curso");
      await sendView(ctx, buildMenuView());
      return;
    }

    saveState(identity.telegramId, {
      stage: "NAME",
      deliveryMethod: state.deliveryMethod,
      ...(state.paymentMethodCode ? { paymentMethodCode: state.paymentMethodCode } : {}),
      ...(state.paymentMethodLabel ? { paymentMethodLabel: state.paymentMethodLabel } : {}),
      ...(state.idempotencyKey ? { idempotencyKey: state.idempotencyKey } : {}),
      ...(state.consentAccepted === true ? { consentAccepted: true } : {}),
    });

    await sendView(
      ctx,
      buildCheckoutPromptView("Escribe el nombre completo de quien recibe el pedido."),
    );
  });

  const cancel = withErrorHandling(dependencies, async (ctx) => {
    await answerCallback(ctx, "Pedido cancelado");
    const identity = identityOf(ctx);

    if (identity) {
      states.delete(identity.telegramId);
    }

    await sendView(ctx, buildMenuView());
  });

  const cancelCommand = withErrorHandling(dependencies, async (ctx) => {
    const identity = identityOf(ctx);

    if (identity) {
      states.delete(identity.telegramId);
    }

    await replyView(ctx, buildMenuView());
  });

  return { start, method, consent, payment, confirm, edit, cancel, cancelCommand, text };
};
