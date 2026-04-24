import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/errorHandler.js";
import { sendEmail } from "../../services/emailService.js";
import { statusChangedEmail } from "../../services/orderEmailTemplates.js";

const router = Router();

const ORDER_STATUSES = [
    "NEW",
    "CONFIRMED",
    "PAID",
    "SHIPPED",
    "COMPLETED",
    "CANCELLED",
];

const listQuerySchema = z.object({
    status: z.enum(ORDER_STATUSES).optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
    page: z.string().optional(),
    limit: z.string().optional(),
});

const patchStatusSchema = z.object({
    status: z.enum(ORDER_STATUSES),
});

function parseIntOrDefault(value, def) {
    const n = Number(value);
    return Number.isFinite(n) ? n : def;
}

function parseDateParam(value, { endOfDay = false } = {}) {
    if (!value) return null;
    const s = String(value).trim();
    if (!s) return null;

    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const d = new Date(`${s}T00:00:00.000Z`);
        if (Number.isNaN(d.getTime())) return null;
        if (endOfDay) {
            d.setUTCHours(23, 59, 59, 999);
        }
        return d;
    }

    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return null;
    return d;
}

function inferServicePointType(value, fallbackText) {
    const explicit = String(value || "").trim().toUpperCase();
    if (explicit === "WAREHOUSE") return "warehouse";
    if (explicit === "POSTOMAT") return "postomat";

    const t = String(fallbackText || "").toLowerCase();
    if (
        t.includes("поштомат") ||
        t.includes("postomat") ||
        t.includes("poshtomat") ||
        t.includes("parcel locker")
    ) {
        return "postomat";
    }

    return "warehouse";
}

function buildDeliveryDisplay(order) {
    if (order.deliveryType === "NP") {
        return [order.npCityName, order.npWarehouseAddress].filter(Boolean).join(", ");
    }
    return order.manualAddress || "";
}

function mapOrderDto(order) {
    return {
        ...order,
        servicePointType:
            order.deliveryType === "NP"
                ? inferServicePointType(order.servicePointType, order.npWarehouseAddress)
                : null,
        deliveryDisplay: buildDeliveryDisplay(order),
    };
}

router.get("/", async (req, res, next) => {
    try {
        const q = listQuerySchema.parse(req.query);

        const page = Math.max(1, parseIntOrDefault(q.page, 1));
        const limit = Math.min(100, Math.max(1, parseIntOrDefault(q.limit, 20)));
        const skip = (page - 1) * limit;

        const dateFrom = parseDateParam(q.dateFrom);
        const dateTo = parseDateParam(q.dateTo, { endOfDay: true });

        if ((q.dateFrom && !dateFrom) || (q.dateTo && !dateTo)) {
            throw new HttpError(400, "VALIDATION_ERROR", {
                message: "Invalid dateFrom/dateTo",
            });
        }

        const where = {
            storeId: req.storeId,
            ...(q.status ? { status: q.status } : {}),
            ...(dateFrom || dateTo
                ? {
                    createdAt: {
                        ...(dateFrom ? { gte: dateFrom } : {}),
                        ...(dateTo ? { lte: dateTo } : {}),
                    },
                }
                : {}),
        };

        const [total, orders] = await Promise.all([
            prisma.order.count({ where }),
            prisma.order.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
                select: {
                    id: true,
                    storeId: true,
                    customerName: true,
                    customerPhone: true,
                    customerEmail: true,
                    deliveryType: true,
                    npCityName: true,
                    npWarehouseAddress: true,
                    manualAddress: true,
                    comment: true,
                    status: true,
                    statusUpdatedAt: true,
                    currency: true,
                    totalUah: true,
                    createdAt: true,
                },
            }),
        ]);

        return res.json({
            items: orders.map(mapOrderDto),
            meta: {
                page,
                limit,
                total,
                totalPages: Math.max(1, Math.ceil(total / limit)),
                status: q.status ?? null,
                dateFrom: q.dateFrom ?? null,
                dateTo: q.dateTo ?? null,
            },
        });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "VALIDATION_ERROR", e.errors));
        return next(e);
    }
});

router.get("/:id", async (req, res, next) => {
    try {
        const id = String(req.params.id || "").trim();
        if (!id) throw new HttpError(400, "VALIDATION_ERROR");

        const order = await prisma.order.findFirst({
            where: { id, storeId: req.storeId },
            select: {
                id: true,
                storeId: true,
                customerName: true,
                customerPhone: true,
                customerEmail: true,
                deliveryType: true,
                npCityRef: true,
                npCityName: true,
                npWarehouseRef: true,
                npWarehouseAddress: true,
                manualAddress: true,
                comment: true,
                status: true,
                statusUpdatedAt: true,
                currency: true,
                totalUah: true,
                createdAt: true,
                items: {
                    orderBy: { id: "asc" },
                    select: {
                        id: true,
                        productId: true,
                        qty: true,
                        priceUahAtPurchase: true,
                        product: {
                            select: { id: true, name: true },
                        },
                    },
                },
            },
        });

        if (!order) throw new HttpError(404, "ORDER_NOT_FOUND");
        return res.json({ order: mapOrderDto(order) });
    } catch (e) {
        return next(e);
    }
});

router.patch("/:id/status", async (req, res, next) => {
    try {
        const id = String(req.params.id || "").trim();
        if (!id) throw new HttpError(400, "VALIDATION_ERROR");

        const body = patchStatusSchema.parse(req.body);
        const newStatus = body.status;

        const existing = await prisma.order.findFirst({
            where: { id, storeId: req.storeId },
            select: {
                id: true,
                status: true,
                customerEmail: true,
            },
        });
        if (!existing) throw new HttpError(404, "ORDER_NOT_FOUND");

        const prevStatus = existing.status;

        const upd = await prisma.order.updateMany({
            where: { id, storeId: req.storeId },
            data: { status: newStatus, statusUpdatedAt: new Date() },
        });

        if (upd.count === 0) throw new HttpError(404, "ORDER_NOT_FOUND");

        const order = await prisma.order.findFirst({
            where: { id, storeId: req.storeId },
            select: {
                id: true,
                storeId: true,
                customerName: true,
                customerPhone: true,
                customerEmail: true,
                deliveryType: true,
                npCityName: true,
                npWarehouseAddress: true,
                manualAddress: true,
                comment: true,
                status: true,
                statusUpdatedAt: true,
                currency: true,
                totalUah: true,
                createdAt: true,
                items: {
                    orderBy: { id: "asc" },
                    select: {
                        qty: true,
                        priceUahAtPurchase: true,
                        product: { select: { name: true } },
                    },
                },
            },
        });
        if (!order) throw new HttpError(404, "ORDER_NOT_FOUND");

        if (order.customerEmail) {
            try {
                const store = await prisma.store.findFirst({
                    where: { id: req.storeId },
                    select: { name: true },
                });

                const payload = statusChangedEmail({
                    storeName: store?.name ?? null,
                    order,
                    items: order.items,
                    prevStatus,
                });

                await sendEmail({
                    to: order.customerEmail,
                    subject: payload.subject,
                    text: payload.text,
                    html: payload.html,
                });
            } catch (e) {
                console.warn("[email] failed to send status changed email", e?.message ?? e);
            }
        }

        return res.json({ order: mapOrderDto(order) });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "VALIDATION_ERROR", e.errors));
        return next(e);
    }
});

export default router;