import { Router } from "express";
import { prisma } from "../lib/prisma.js";

const router = Router();

router.get("/", async (req, res, next) => {
    try {
        const q = String(req.query.q || "").trim();
        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
        const skip = (page - 1) * limit;

        const where = {
            isActive: true,
            isDeleted: false,
            ...(q
                ? {
                    OR: [
                        { name: { contains: q, mode: "insensitive" } },
                        { slug: { contains: q, mode: "insensitive" } },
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
                    slug: true,
                    name: true,
                    description: true,
                    logoUrl: true,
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
                q: q || null,
            },
        });
    } catch (e) {
        return next(e);
    }
});

export default router;