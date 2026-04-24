import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/errorHandler.js";

const router = Router();

const LEVELS = ["INFO", "WARN", "ERROR"];

const querySchema = z.object({
    level: z.enum(LEVELS).optional(),
    source: z.string().max(50).optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
    page: z.string().optional(),
    limit: z.string().optional(),
});

function parseIntOrDefault(v, d) {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
}

function parseDateParam(value, { endOfDay = false } = {}) {
    if (!value) return null;
    const s = String(value).trim();
    if (!s) return null;

    // YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const d = new Date(`${s}T00:00:00.000Z`);
        if (Number.isNaN(d.getTime())) return null;
        if (endOfDay) d.setUTCHours(23, 59, 59, 999);
        return d;
    }

    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return null;
    return d;
}

router.get("/", async (req, res, next) => {
    try {
        const q = querySchema.parse(req.query);

        const page = Math.max(1, parseIntOrDefault(q.page, 1));
        const limit = Math.min(100, Math.max(1, parseIntOrDefault(q.limit, 20)));
        const skip = (page - 1) * limit;

        const dateFrom = parseDateParam(q.dateFrom);
        const dateTo = parseDateParam(q.dateTo, { endOfDay: true });

        if ((q.dateFrom && !dateFrom) || (q.dateTo && !dateTo)) {
            throw new HttpError(400, "VALIDATION_ERROR", { message: "Invalid dateFrom/dateTo" });
        }

        const where = {
            ...(q.level ? { level: q.level } : {}),
            ...(q.source ? { source: q.source } : {}),
            ...(dateFrom || dateTo
                ? {
                    createdAt: {
                        ...(dateFrom ? { gte: dateFrom } : {}),
                        ...(dateTo ? { lte: dateTo } : {}),
                    },
                }
                : {}),
        };

        const [total, rows] = await Promise.all([
            prisma.systemLog.count({ where }),
            prisma.systemLog.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
                select: {
                    id: true,
                    level: true,
                    source: true,
                    message: true,
                    metaJson: true,
                    createdAt: true,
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
                level: q.level ?? null,
                source: q.source ?? null,
                dateFrom: q.dateFrom ?? null,
                dateTo: q.dateTo ?? null,
            },
        });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "VALIDATION_ERROR", e.errors));
        return next(e);
    }
});

export default router;