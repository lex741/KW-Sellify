import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";

const router = Router();

function money2(v) {
    if (v === null || v === undefined) return 0;
    const n = Number(v.toString());
    if (!Number.isFinite(n)) return 0;
    return Number(n.toFixed(2));
}


router.get("/", async (req, res, next) => {
    try {
        const userId = String(req.user?.sub || "").trim();
        if (!userId) throw new HttpError(401, "Unauthorized");

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, role: true, createdAt: true },
        });

        if (!user) throw new HttpError(404, "User not found");

        return res.json({ user });
    } catch (e) {
        return next(e);
    }
});


router.get("/orders", async (req, res, next) => {
    try {
        const userId = String(req.user?.sub || req.user?.id || "").trim();
        if (!userId) throw new HttpError(401, "Unauthorized");


        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { email: true },
        });

        const email = user?.email ?? null;

        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(req.query.limit || 10)));
        const skip = (page - 1) * limit;

        const where = email
            ? {
                OR: [
                    { customerUserId: userId },
                    { customerUserId: null, customerEmail: email },
                ],
            }
            : { customerUserId: userId };

        const [total, rows] = await Promise.all([
            prisma.order.count({ where }),
            prisma.order.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
                select: {
                    id: true,
                    createdAt: true,
                    status: true,
                    totalUah: true,
                    deliveryType: true,
                    store: {
                        select: { id: true, name: true, slug: true },
                    },
                    items: {
                        select: {
                            productId: true,
                            qty: true,
                            priceUahAtPurchase: true,
                            product: {
                                select: {
                                    name: true,
                                    imageUrl: true,
                                },
                            },
                        },
                    },
                },
            }),
        ]);

        const items = rows.map((o) => ({
            id: o.id,
            createdAt: o.createdAt,
            status: o.status,
            totalUah: money2(o.totalUah),
            deliveryType: o.deliveryType,
            store: {
                id: o.store.id,
                name: o.store.name,
                slug: o.store.slug,
            },
            items: o.items.map((it) => ({
                productId: it.productId,
                qty: it.qty,
                priceUahAtPurchase: money2(it.priceUahAtPurchase),
                product: {
                    name: it.product?.name ?? null,
                    imageUrl: it.product?.imageUrl ?? null,
                },
            })),
        }));

        return res.json({
            items,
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

export default router;