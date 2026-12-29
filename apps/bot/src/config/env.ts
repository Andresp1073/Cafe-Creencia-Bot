import path from "node:path";

import { config as loadDotenv } from "dotenv";
import { z } from "zod";

const PLACEHOLDER_PATTERNS = [
  /change[\s_-]*me/i,
  /replace[\s_-]*with/i,
  /reemplaz(?:a|ar|alo|arla|e)/i,
  /(?:^|[\s:_-])(?:tu|your|my)[\s_-]/i,
  /(?:^|[\s:_-])(?:secret|password|token|contrasena|clave)[\s_-]*(?:here|aqui)(?:$|[\s:_-])/i,
  /placeholder/i,
  /example/i,
  /ejemplo/i,
];

const isPlaceholder = (value: string): boolean =>
  value.trim().length > 0 && PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    TELEGRAM_BOT_TOKEN: z.string().trim().default(""),
    API_BASE_URL: z
      .string()
      .trim()
      .url("API_BASE_URL debe ser una URL valida")
      .default("http://localhost:3000")
      .transform((value) => value.replace(/\/+$/, "")),
    BOT_API_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(8000),
    BOT_API_SECRET: z.string().trim().default(""),
    TELEGRAM_ADMIN_CHAT_ID: z.string().trim().default(""),
    TELEGRAM_ADMIN_USER_IDS: z.string().trim().default(""),
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV !== "test" && value.TELEGRAM_BOT_TOKEN.length < 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["TELEGRAM_BOT_TOKEN"],
        message:
          "TELEGRAM_BOT_TOKEN es obligatorio. Configuralo en el .env de la raiz o en el entorno del proceso.",
      });
    }

    if (value.NODE_ENV !== "test" && value.BOT_API_SECRET.length < 16) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["BOT_API_SECRET"],
        message: "BOT_API_SECRET es obligatorio y debe coincidir con BOT_SERVICE_SECRET de la API.",
      });
    }

    if (value.NODE_ENV === "production") {
      for (const field of ["TELEGRAM_BOT_TOKEN", "BOT_API_SECRET"] as const) {
        if (isPlaceholder(value[field])) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} no puede usar un valor de ejemplo en produccion`,
          });
        }
      }
    }
  });

export type BotEnv = z.infer<typeof envSchema>;

export const parseEnv = (source: NodeJS.ProcessEnv): BotEnv => {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Configuracion de entorno invalida: ${details}`);
  }

  return parsed.data;
};

export const loadEnv = (): BotEnv => {
  loadDotenv({ path: path.resolve(process.cwd(), "../../.env"), quiet: true });
  loadDotenv({ path: path.resolve(process.cwd(), ".env"), quiet: true });

  return parseEnv(process.env);
};
