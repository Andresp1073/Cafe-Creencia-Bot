import { Router } from "express";

import { listUsersHandler } from "./users.controller.js";

export const usersRouter = Router();

usersRouter.get("/", listUsersHandler);
