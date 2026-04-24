import { Router } from "express";
import storesRoutes from "./stores.routes.js";
import logsRoutes from "./logs.routes.js";

const router = Router();

router.use("/stores", storesRoutes);
router.use("/logs", logsRoutes);

export default router;