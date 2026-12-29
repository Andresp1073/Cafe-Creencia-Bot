import type { Context } from "telegraf";

type ContextWithMatch = Context & {
  match?: RegExpExecArray | string | null;
};

export const readMatch = (ctx: Context, index = 1): string | undefined => {
  const match = (ctx as ContextWithMatch).match;

  if (Array.isArray(match)) {
    return match[index];
  }

  if (typeof match === "string" && index === 1) {
    return match;
  }

  return undefined;
};
