import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/errorHandler.js";
import { z } from "zod";

import merchantDashboardRoutes from "./dashboard.routes.js";
import merchantOrdersRoutes from "./orders.routes.js";
import { buildCsv } from "../../utils/csv.js";

const router = Router();

function money2(v) {
    if (v === null || v === undefined) return "0.00";
    const n = Number(v.toString());
    if (!Number.isFinite(n)) return "0.00";
    return n.toFixed(2);
}

function todayYmd() {
    return new Date().toISOString().slice(0, 10);
}

// Dashboard
router.use("/dashboard", merchantDashboardRoutes);

// Orders (Stage 9)
router.use("/orders", merchantOrdersRoutes);


router.get("/products/export.csv", async (req, res, next) => {
    try {
        if (!req.storeId) throw new HttpError(400, "STORE_CONTEXT_REQUIRED");

        const products = await prisma.product.findMany({
            where: { storeId: req.storeId, isDeleted: false },
            orderBy: { createdAt: "desc" },
            select: {
                id: true,
                name: true,
                sku: true,
                description: true,
                priceAmount: true,
                priceCurrency: true,
                stockQty: true,
                isActive: true,
                ratingAvg: true,
                ratingCount: true,
                createdAt: true,
            },
        });

        const headers = [
            "Product ID",
            "Name",
            "SKU",
            "Description",
            "Price Amount",
            "Currency",
            "Stock Qty",
            "Status",
            "Rating Avg",
            "Rating Count",
            "Created At",
        ];

        const rows = products.map((p) => [
            p.id,
            p.name,
            p.sku ?? "",
            p.description ?? "",
            money2(p.priceAmount),
            p.priceCurrency,
            p.stockQty,
            p.isActive ? "Active" : "Hidden",
            p.ratingAvg ?? 0,
            p.ratingCount ?? 0,
            p.createdAt,
        ]);

        const csv = buildCsv(headers, rows, { bom: true });
        const filename = `products-export-${todayYmd()}.csv`;

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        return res.status(200).send(csv);
    } catch (e) {
        return next(e);
    }
});

router.get("/products", async (req, res, next) => {
    try {
        const products = await prisma.product.findMany({
            where: { storeId: req.storeId, isDeleted: false },
            orderBy: { createdAt: "desc" },
        });
        res.json({ storeId: req.storeId, products });
    } catch (e) {
        next(e);
    }
});

const createProductSchema = z.object({
    name: z.string().min(2).max(80),
    description: z.string().max(1000).optional(),
    priceAmount: z.string(), // простіше: як рядок "1999.00"
    priceCurrency: z.enum(["UAH", "USD", "EUR"]).default("UAH"),
    stockQty: z.number().int().min(0).default(0),
    imageUrl: z.string().url().optional(),
});

router.post("/products", async (req, res, next) => {
    try {
        const data = createProductSchema.parse(req.body);

        const product = await prisma.product.create({
            data: {
                storeId: req.storeId,
                name: data.name,
                description: data.description,
                priceAmount: data.priceAmount,
                priceCurrency: data.priceCurrency,
                stockQty: data.stockQty,
                imageUrl: data.imageUrl,
                isActive: true,
                isDeleted: false,
            },
        });

        res.status(201).json({ product });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "Validation error", e.errors));
        next(e);
    }
});

const updateProductSchema = z.object({
    name: z.string().min(2).max(80).optional(),
    description: z.string().max(1000).optional(),
    priceAmount: z.string().optional(),
    priceCurrency: z.enum(["UAH", "USD", "EUR"]).optional(),
    stockQty: z.number().int().min(0).optional(),
    imageUrl: z.string().url().optional(),
    isActive: z.boolean().optional(),
});

router.patch("/products/:id", async (req, res, next) => {
    try {
        const data = updateProductSchema.parse(req.body);
        const id = req.params.id;

        const result = await prisma.product.updateMany({
            where: { id, storeId: req.storeId, isDeleted: false },
            data,
        });

        if (result.count === 0) throw new HttpError(404, "Product not found");

        const product = await prisma.product.findFirst({
            where: { id, storeId: req.storeId },
        });

        res.json({ product });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "Validation error", e.errors));
        next(e);
    }
});

router.delete("/products/:id", async (req, res, next) => {
    try {
        const id = req.params.id;

        const result = await prisma.product.updateMany({
            where: { id, storeId: req.storeId, isDeleted: false },
            data: { isDeleted: true, isActive: false },
        });

        if (result.count === 0) throw new HttpError(404, "Product not found");

        res.status(204).send();
    } catch (e) {
        next(e);
    }
});

export default router;