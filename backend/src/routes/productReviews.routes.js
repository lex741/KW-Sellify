import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";

const router = Router();

const createOrUpdateSchema = z
    .object({
        rating: z.number().int().min(1).max(5),
        text: z.string().trim().min(1).max(2000).optional().or(z.literal("")),
    })
    .strict();

const patchSchema = z
    .object({
        rating: z.number().int().min(1).max(5).optional(),
        text: z.string().trim().min(1).max(2000).optional().or(z.literal("")),
    })
    .strict();

function defaultHistogram() {
    return { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
}

async function recomputeAggregates(tx, { storeId, productId }) {
    const [agg, grouped] = await Promise.all([
        tx.review.aggregate({
            where: { storeId, productId, isDeleted: false },
            _avg: { rating: true },
            _count: { _all: true },
        }),
        tx.review.groupBy({
            by: ["rating"],
            where: { storeId, productId, isDeleted: false },
            _count: { _all: true },
        }),
    ]);

    const count = agg._count._all || 0;
    const avgRaw = agg._avg.rating || 0;
    const avg = count > 0 ? Number(Number(avgRaw).toFixed(2)) : 0;

    const hist = defaultHistogram();
    for (const row of grouped) {
        const k = String(row.rating);
        if (k in hist) hist[k] = row._count._all;
    }

    await tx.product.updateMany({
        where: { id: productId, storeId, isDeleted: false },
        data: {
            ratingCount: count,
            ratingAvg: avg,
            ratingHistogram: hist,
        },
    });

    return { ratingCount: count, ratingAvg: avg, ratingHistogram: hist };
}

async function checkVerifiedPurchase(tx, { storeId, productId, customerUserId }) {
    const purchased = await tx.orderItem.findFirst({
        where: {
            productId,
            order: {
                storeId,
                customerUserId,
                status: { not: "CANCELLED" },
            },
        },
        select: { id: true },
    });

    return !!purchased;
}

router.use("/:slug", async (req, res, next) => {
    try {
        const slug = String(req.params.slug || "").trim();
        if (!slug) throw new HttpError(400, "VALIDATION_ERROR");

        const store = await prisma.store.findFirst({
            where: { slug, isDeleted: false, isActive: true },
            select: { id: true },
        });

        if (!store) throw new HttpError(404, "STORE_NOT_FOUND");

        req.storeId = store.id;
        return next();
    } catch (e) {
        return next(e);
    }
});


router.get("/:slug/products/:productId/reviews", async (req, res, next) => {
    try {
        const productId = String(req.params.productId || "").trim();
        if (!productId) throw new HttpError(400, "VALIDATION_ERROR");

        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
        const skip = (page - 1) * limit;

        // Ensure product belongs to this store
        const product = await prisma.product.findFirst({
            where: { id: productId, storeId: req.storeId, isDeleted: false, isActive: true },
            select: { id: true },
        });

        if (!product) throw new HttpError(404, "PRODUCT_NOT_FOUND");

        const [total, rows] = await Promise.all([
            prisma.review.count({ where: { storeId: req.storeId, productId, isDeleted: false } }),
            prisma.review.findMany({
                where: { storeId: req.storeId, productId, isDeleted: false },
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
                select: {
                    id: true,
                    rating: true,
                    text: true,
                    isVerifiedPurchase: true,
                    createdAt: true,
                    updatedAt: true,
                },
            }),
        ]);

        return res.json({
            items: rows,
            meta: {
                page,
                limit,
                total,
                totalPages: Math.max(1, Math.ceil(total / limit)),
            },
        });
    } catch (e) {
        return next(e);
    }
});

router.post(
    "/:slug/products/:productId/reviews",
    requireAuth,
    requireRole("CUSTOMER"),
    async (req, res, next) => {
        try {
            const productId = String(req.params.productId || "").trim();
            if (!productId) throw new HttpError(400, "VALIDATION_ERROR");

            const payload = createOrUpdateSchema.parse(req.body);
            const customerUserId = String(req.user.sub);
            const text = payload.text ? String(payload.text).trim() : null;

            const product = await prisma.product.findFirst({
                where: { id: productId, storeId: req.storeId, isDeleted: false, isActive: true },
                select: { id: true },
            });

            if (!product) throw new HttpError(404, "PRODUCT_NOT_FOUND");

            const result = await prisma.$transaction(async (tx) => {
                const isVerifiedPurchase = await checkVerifiedPurchase(tx, {
                    storeId: req.storeId,
                    productId,
                    customerUserId,
                });

                const review = await tx.review.upsert({
                    where: {
                        productId_customerUserId: { productId, customerUserId },
                    },
                    create: {
                        storeId: req.storeId,
                        productId,
                        customerUserId,
                        rating: payload.rating,
                        text,
                        isVerifiedPurchase,
                        isDeleted: false,
                    },
                    update: {
                        rating: payload.rating,
                        text,
                        isVerifiedPurchase,
                        isDeleted: false,
                    },
                    select: {
                        id: true,
                        rating: true,
                        text: true,
                        isVerifiedPurchase: true,
                        isDeleted: true,
                        createdAt: true,
                        updatedAt: true,
                    },
                });

                const aggregates = await recomputeAggregates(tx, {
                    storeId: req.storeId,
                    productId,
                });

                return { review, aggregates };
            });

            return res.status(201).json({
                review: result.review,
                productRating: result.aggregates,
            });
        } catch (e) {
            if (e?.name === "ZodError") return next(new HttpError(400, "VALIDATION_ERROR", e.errors));
            return next(e);
        }
    }
);

router.patch(
    "/:slug/products/:productId/reviews/:reviewId",
    requireAuth,
    requireRole("CUSTOMER"),
    async (req, res, next) => {
        try {
            const productId = String(req.params.productId || "").trim();
            const reviewId = String(req.params.reviewId || "").trim();
            if (!productId || !reviewId) throw new HttpError(400, "VALIDATION_ERROR");

            const payload = patchSchema.parse(req.body);
            const customerUserId = String(req.user.sub);

            const updateData = {};
            if (payload.rating !== undefined) updateData.rating = payload.rating;
            if (payload.text !== undefined) {
                const t = String(payload.text).trim();
                updateData.text = t ? t : null;
            }
            if (Object.keys(updateData).length === 0) {
                throw new HttpError(400, "VALIDATION_ERROR", { message: "No fields to update" });
            }

            const result = await prisma.$transaction(async (tx) => {
                const existing = await tx.review.findFirst({
                    where: {
                        id: reviewId,
                        storeId: req.storeId,
                        productId,
                        customerUserId,
                        isDeleted: false,
                    },
                    select: { id: true },
                });

                if (!existing) throw new HttpError(404, "REVIEW_NOT_FOUND");


                updateData.isVerifiedPurchase = await checkVerifiedPurchase(tx, {
                    storeId: req.storeId,
                    productId,
                    customerUserId,
                });

                const review = await tx.review.update({
                    where: { id: reviewId },
                    data: {
                        ...updateData,
                        isDeleted: false,
                    },
                    select: {
                        id: true,
                        rating: true,
                        text: true,
                        isVerifiedPurchase: true,
                        isDeleted: true,
                        createdAt: true,
                        updatedAt: true,
                    },
                });

                const aggregates = await recomputeAggregates(tx, {
                    storeId: req.storeId,
                    productId,
                });

                return { review, aggregates };
            });

            return res.json({ review: result.review, productRating: result.aggregates });
        } catch (e) {
            if (e?.name === "ZodError") return next(new HttpError(400, "VALIDATION_ERROR", e.errors));
            return next(e);
        }
    }
);

export default router;