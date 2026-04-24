import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/errorHandler.js";
import { logSystemSafe } from "../../services/logService.js";

const router = Router();

const listSchema = z.object({
    q: z.string().optional(),
    status: z.enum(["active", "blocked"]).optional(),
    page: z.string().optional(),
    limit: z.string().optional(),
    includeCounts: z.string().optional(),
});

function parseIntOrDefault(v, d) {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
}

router.get("/", async (req, res, next) => {
    try {
        const q = listSchema.parse(req.query);

        const page = Math.max(1, parseIntOrDefault(q.page, 1));
        const limit = Math.min(100, Math.max(1, parseIntOrDefault(q.limit, 20)));
        const skip = (page - 1) * limit;

        const search = (q.q || "").trim();
        const status = q.status;
        const includeCounts = String(q.includeCounts || "") === "1";

        const where = {
            isDeleted: false,
            ...(status === "active" ? { isActive: true } : {}),
            ...(status === "blocked" ? { isActive: false } : {}),
            ...(search
                ? {
                    OR: [
                        { name: { contains: search, mode: "insensitive" } },
                        { slug: { contains: search, mode: "insensitive" } },
                        { owner: { email: { contains: search, mode: "insensitive" } } },
                    ],
                }
                : {}),
        };

        const [total, rows] = await Promise.all([
            prisma.store.count({ where }),
            prisma.store.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
                select: {
                    id: true,
                    name: true,
                    slug: true,
                    isActive: true,
                    createdAt: true,
                    owner: { select: { email: true } },
                },
            }),
        ]);

        let productsCounts = new Map();
        let ordersCounts = new Map();

        if (includeCounts && rows.length) {
            const storeIds = rows.map((s) => s.id);

            const [pGrouped, oGrouped] = await Promise.all([
                prisma.product.groupBy({
                    by: ["storeId"],
                    where: { storeId: { in: storeIds }, isDeleted: false },
                    _count: { _all: true },
                }),
                prisma.order.groupBy({
                    by: ["storeId"],
                    where: { storeId: { in: storeIds } },
                    _count: { _all: true },
                }),
            ]);

            productsCounts = new Map(pGrouped.map((r) => [r.storeId, r._count._all]));
            ordersCounts = new Map(oGrouped.map((r) => [r.storeId, r._count._all]));
        }

        const items = rows.map((s) => ({
            id: s.id,
            name: s.name,
            slug: s.slug,
            ownerEmail: s.owner?.email ?? null,
            createdAt: s.createdAt,
            isActive: s.isActive,
            ...(includeCounts
                ? {
                    productsCount: productsCounts.get(s.id) ?? 0,
                    ordersCount: ordersCounts.get(s.id) ?? 0,
                }
                : {}),
        }));

        return res.json({
            items,
            meta: {
                page,
                limit,
                total,
                totalPages: Math.max(1, Math.ceil(total / limit)),
                q: search || null,
                status: status ?? null,
                includeCounts,
            },
        });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "VALIDATION_ERROR", e.errors));
        return next(e);
    }
});


router.patch("/:id/block", async (req, res, next) => {
    const storeId = String(req.params.id || "").trim();
    const adminUserId = String(req.user?.sub || "").trim(); // /admin змонтований під requireAuth

    try {
        if (!storeId) throw new HttpError(400, "VALIDATION_ERROR");

        const upd = await prisma.store.updateMany({
            where: { id: storeId, isDeleted: false },
            data: { isActive: false },
        });

        if (upd.count === 0) throw new HttpError(404, "STORE_NOT_FOUND");

        await logSystemSafe({
            level: "INFO",
            source: "admin",
            message: "Store blocked",
            metaJson: { storeId, adminUserId, action: "block" },
        });

        const store = await prisma.store.findUnique({
            where: { id: storeId },
            select: { id: true, name: true, slug: true, isActive: true },
        });

        return res.json({ store });
    } catch (e) {
        await logSystemSafe({
            level: "ERROR",
            source: "admin",
            message: "Admin action failed",
            metaJson: { storeId, adminUserId, action: "block", error: e?.message || String(e) },
        });
        return next(e);
    }
});


router.patch("/:id/unblock", async (req, res, next) => {
    const storeId = String(req.params.id || "").trim();
    const adminUserId = String(req.user?.sub || "").trim();

    try {
        if (!storeId) throw new HttpError(400, "VALIDATION_ERROR");

        const upd = await prisma.store.updateMany({
            where: { id: storeId, isDeleted: false },
            data: { isActive: true },
        });

        if (upd.count === 0) throw new HttpError(404, "STORE_NOT_FOUND");

        await logSystemSafe({
            level: "INFO",
            source: "admin",
            message: "Store unblocked",
            metaJson: { storeId, adminUserId, action: "unblock" },
        });

        const store = await prisma.store.findUnique({
            where: { id: storeId },
            select: { id: true, name: true, slug: true, isActive: true },
        });

        return res.json({ store });
    } catch (e) {
        await logSystemSafe({
            level: "ERROR",
            source: "admin",
            message: "Admin action failed",
            metaJson: { storeId, adminUserId, action: "unblock", error: e?.message || String(e) },
        });
        return next(e);
    }
});

export default router;