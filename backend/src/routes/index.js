import { Router } from "express";

import authRoutes from "./auth.routes.js";

import adminRoutes from "./admin/index.js";

import deliveryRoutes from "./delivery.routes.js";

import publicStoreRoutes from "./publicStore.routes.js";
import storefrontOrdersRoutes from "./storefrontOrders.routes.js";
import productReviewsRoutes from "./productReviews.routes.js";

import publicStoresRoutes from "./publicStores.routes.js";
import meRoutes from "./me.routes.js";

import merchantRoutes from "./merchant/index.js";
import productsRoutes from "./products.routes.js";
import storesRoutes from "./stores.routes.js";

import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";
import { tenantFromToken } from "../middleware/tenant.js";

const router = Router();

/**
 * AUTH
 */
router.use("/auth", authRoutes);

/**
 * ADMIN
 * Frontend calls: /api/admin/stores, /api/admin/logs
 */
router.use("/admin", requireAuth, requireRole("ADMIN"), adminRoutes);

/**
 * DELIVERY
 * Public proxy for Nova Poshta
 */
router.use("/delivery", deliveryRoutes);

/**
 * BUYER PUBLIC STORES LIST
 */
router.use("/stores/public", publicStoresRoutes);

/**
 * BUYER CABINET
 */
router.use("/me", requireAuth, requireRole("CUSTOMER"), meRoutes);

/**
 * PUBLIC STOREFRONT
 */
router.use("/store", publicStoreRoutes);
router.use("/store", storefrontOrdersRoutes); // POST /api/store/:slug/orders (alias)
router.use("/store", productReviewsRoutes);   // GET/POST reviews

/**
 * PUBLIC STOREFRONT
 */
router.use("/storefront", publicStoreRoutes);
router.use("/storefront", storefrontOrdersRoutes); // POST /api/storefront/:slug/orders
router.use("/storefront", productReviewsRoutes);

/**
 * MERCHANT AREA
 */
router.use(
    "/products",
    requireAuth,
    requireRole("MERCHANT", "ADMIN"),
    tenantFromToken,
    productsRoutes
);

router.use(
    "/merchant",
    requireAuth,
    requireRole("MERCHANT", "ADMIN"),
    tenantFromToken,
    merchantRoutes
);

router.use(
    "/stores",
    requireAuth,
    requireRole("MERCHANT", "ADMIN"),
    tenantFromToken,
    storesRoutes
);

export default router;