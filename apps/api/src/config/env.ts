import path from "node:path";

import { config as loadDotenv } from "dotenv";
import { z } from "zod";

import { parseTrustProxy } from "./trust-proxy.js";

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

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
  PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value.trim()));

const envObjectSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  API_PORT: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().max(65535).optional(),
  ),
  PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().max(65535).optional()),
  API_HOST: z.string().default("0.0.0.0"),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  TRUST_PROXY: z
    .string()
    .optional()
    .transform((value, ctx) => {
      try {
        return parseTrustProxy(value);
      } catch (error) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: error instanceof Error ? error.message : "TRUST_PROXY invalido",
        });
        return z.NEVER;
      }
    }),
  DATABASE_URL: z.string().min(1, "DATABASE_URL es obligatoria"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET debe tener al menos 32 caracteres"),
  JWT_EXPIRES_IN: z.string().default("1h"),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  BOT_SERVICE_SECRET: z.preprocess(emptyToUndefined, z.string().trim().min(16).optional()),
  DELIVERY_FEE_CENTS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).optional()),
  PAYMENT_METHODS: z
    .string()
    .default("cash:Efectivo en entrega")
    .transform((value) =>
      value
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => {
          const [code, ...labelParts] = entry.split(":");
          return {
            code: (code ?? "").trim().toLowerCase(),
            label: labelParts.join(":").trim() || (code ?? "").trim(),
          };
        })
        .filter((method) => method.code.length > 0),
    ),
});

export const envSchema = envObjectSchema
  .superRefine((value, ctx) => {
    if (value.NODE_ENV !== "production") {
      return;
    }

    if (value.BOT_SERVICE_SECRET === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["BOT_SERVICE_SECRET"],
        message: "BOT_SERVICE_SECRET es obligatorio en produccion",
      });
    }

    for (const field of ["DATABASE_URL", "JWT_SECRET", "BOT_SERVICE_SECRET"] as const) {
      const current = value[field];
      if (current !== undefined && isPlaceholder(current)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: `${field} no puede usar un valor de ejemplo en produccion`,
        });
      }
    }
  })
  .transform((value) => ({
    ...value,
    API_PORT: value.API_PORT ?? value.PORT ?? 3000,
  }));

export type Env = z.infer<typeof envSchema>;

export const parseEnv = (source: NodeJS.ProcessEnv): Env => {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Configuracion de entorno invalida: ${details}`);
  }

  return parsed.data;
};

export const loadEnv = (): Env => {
  // Carga .env de la raiz del monorepo y, como respaldo, uno local al workspace.
  loadDotenv({ path: path.resolve(process.cwd(), "../../.env") });
  loadDotenv({ path: path.resolve(process.cwd(), ".env") });

  return parseEnv(process.env);
};

export const env: Env = loadEnv();

export const corsOrigins: string[] = env.CORS_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
