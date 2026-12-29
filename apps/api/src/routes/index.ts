import { Router } from "express";

import { rateLimitByMethod, rateLimitByName } from "../lib/rate-limit.js";
import { authenticate, authorize } from "../middlewares/auth.js";
import { requireCsrfToken, requireTrustedOrigin } from "../middlewares/csrf.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { botRouter } from "../modules/bot/bot.routes.js";
import { adminCustomersRouter } from "../modules/customers/customers.routes.js";
import { adminFlavorsRouter, publicFlavorsRouter } from "../modules/flavors/flavors.routes.js";
import { adminInventoryRouter } from "../modules/inventory/inventory.routes.js";
import { adminOrdersRouter } from "../modules/orders/orders.routes.js";
import {
  adminPresentationsRouter,
  publicPresentationsRouter,
} from "../modules/presentations/presentations.routes.js";
import { adminProductsRouter, publicProductsRouter } from "../modules/products/products.routes.js";
import { usersRouter } from "../modules/users/users.routes.js";
import { adminVariantsRouter, publicVariantsRouter } from "../modules/variants/variants.routes.js";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/bot", botRouter);

const catalogRouter = Router();
catalogRouter.use(rateLimitByName("catalogIp"));
catalogRouter.use("/products", publicProductsRouter);
catalogRouter.use("/flavors", publicFlavorsRouter);
catalogRouter.use("/presentations", publicPresentationsRouter);
catalogRouter.use("/variants", publicVariantsRouter);
apiRouter.use("/catalog", catalogRouter);

const adminRouter = Router();
adminRouter.use(rateLimitByName("adminIp"));
adminRouter.use(requireTrustedOrigin);
adminRouter.use(authenticate);
adminRouter.use(requireCsrfToken);
adminRouter.use(rateLimitByMethod("adminReadUser", "adminWriteUser"));

adminRouter.use("/products", authorize("ADMIN", "STAFF"), adminProductsRouter);
adminRouter.use("/flavors", authorize("ADMIN", "STAFF"), adminFlavorsRouter);
adminRouter.use("/presentations", authorize("ADMIN", "STAFF"), adminPresentationsRouter);
adminRouter.use("/variants", authorize("ADMIN", "STAFF"), adminVariantsRouter);
adminRouter.use("/inventory", authorize("ADMIN", "STAFF"), adminInventoryRouter);
adminRouter.use("/customers", authorize("ADMIN", "STAFF"), adminCustomersRouter);
adminRouter.use("/orders", authorize("ADMIN", "STAFF"), adminOrdersRouter);
adminRouter.use("/users", authorize("ADMIN"), usersRouter);

apiRouter.use("/admin", adminRouter);
