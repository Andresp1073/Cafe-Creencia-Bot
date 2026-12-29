import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";

import { corsOrigins, env } from "./config/env.js";
import { openApiDocument } from "./docs/openapi.js";
import { createHttpLogger, logger } from "./lib/logger.js";
import { OrderStreamManager, type OrderStreamConfig } from "./lib/order-streams.js";
import { prisma } from "./lib/prisma.js";
import { createRateLimiters, rateLimitByName, type RateLimitOverrides } from "./lib/rate-limit.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { notFoundHandler } from "./middlewares/not-found.js";
import { apiRouter } from "./routes/index.js";
import { asyncHandler } from "./utils/async-handler.js";

export interface CreateAppOptions {
  trustProxy?: string[] | false;
  rateLimits?: RateLimitOverrides;
  orderStream?: Partial<OrderStreamConfig>;
  nodeEnv?: typeof env.NODE_ENV;
}

export const createApp = (options: CreateAppOptions = {}) => {
  const app = express();
  const nodeEnv = options.nodeEnv ?? env.NODE_ENV;
  const resolvedTrustProxy =
    options.trustProxy === undefined ? env.TRUST_PROXY : options.trustProxy;
  const trustProxy =
    Array.isArray(resolvedTrustProxy) && resolvedTrustProxy.length > 0 ? resolvedTrustProxy : false;

  app.set("trust proxy", trustProxy);
  app.locals.rateLimits = createRateLimiters(options.rateLimits);
  app.locals.orderStreams = new OrderStreamManager(options.orderStream);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: corsOrigins,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Accept", "X-CSRF-Token"],
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(createHttpLogger(logger));

  app.get("/health", rateLimitByName("healthIp"), (_req, res) => {
    res.status(200).json({
      status: "ok",
      service: "cafe-creencia-api",
      timestamp: new Date().toISOString(),
    });
  });

  app.get(
    "/health/ready",
    rateLimitByName("readinessIp"),
    asyncHandler(async (_req, res) => {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({ status: "ready" });
    }),
  );

  if (nodeEnv !== "production") {
    app.get("/openapi.json", rateLimitByName("openApiIp"), (_req, res) => {
      res.status(200).json(openApiDocument);
    });

    app.use("/docs", rateLimitByName("docsIp"), swaggerUi.serve, swaggerUi.setup(openApiDocument));
  }

  app.use("/api/v1", rateLimitByName("apiIp"), apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
