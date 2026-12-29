import type { Context } from "telegraf";

const POSITIVE_TELEGRAM_ID = /^[1-9]\d*$/;

export const parseAdminIdList = (value: string): string[] =>
  Array.from(
    new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );

export const isAdminCallbackAuthorized = (
  ctx: Pick<Context, "chat" | "from">,
  adminChatIds: readonly string[],
  adminUserIds: readonly string[] = [],
): boolean => {
  if (adminChatIds.length === 0) {
    return false;
  }

  const chatId = ctx.chat ? String(ctx.chat.id) : "";
  if (!chatId || !adminChatIds.includes(chatId)) {
    return false;
  }

  if (!ctx.from || ctx.from.is_bot) {
    return false;
  }

  const allowedUserIds = (adminUserIds.length > 0 ? adminUserIds : adminChatIds).filter((id) =>
    POSITIVE_TELEGRAM_ID.test(id),
  );
  return allowedUserIds.includes(String(ctx.from.id));
};
