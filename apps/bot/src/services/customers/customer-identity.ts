export interface TelegramUserLike {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
}

export interface TelegramIdentity {
  telegramId: string;
  username: string | null;
  displayName: string;
}

const normalizedUsername = (username: string | undefined): string | null => {
  if (!username) {
    return null;
  }

  const value = username.trim().replace(/^@+/, "").slice(0, 64);
  return value.length > 0 ? value : null;
};

export const extractTelegramIdentity = (
  from: TelegramUserLike | undefined,
): TelegramIdentity | null => {
  if (!from || from.is_bot || !Number.isInteger(from.id) || from.id <= 0) {
    return null;
  }

  const firstName = from.first_name.trim();
  const lastName = from.last_name?.trim() ?? "";
  const username = normalizedUsername(from.username);
  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  const displayName = fullName || (username ? `@${username}` : `Usuario ${String(from.id)}`);

  return {
    telegramId: String(from.id),
    username,
    displayName,
  };
};
