import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { optionalAuth } from "../middleware/auth.js";
import { RatesService } from "../services/ratesService.js";
import { sendEmail } from "../services/emailService.js";
import { newOrderEmail } from "../services/orderEmailTemplates.js";

const router = Router();

const PHONE_RE = /^380\d{9}$/;

const itemSchema = z.object({
    productId: z.string().uuid(),
    qty: z.number().int().min(1),
});

const customerSchema = z
    .object({
        name: z.string().trim().min(2).max(120).optional(),
        firstName: z.string().trim().min(2).max(80).optional(),
        lastName: z.string().trim().min(2).max(80).optional(),
        phone: z
            .string()
            .trim()
            .regex(PHONE_RE, "Номер телефону має бути у форматі 380XXXXXXXXX"),
        email: z.union([z.string().email(), z.literal("")]).optional(),
    })
    .strict()
    .superRefine((c, ctx) => {
        const hasOld = typeof c.name === "string" && c.name.trim().length >= 2;
        const hasNew =
            typeof c.firstName === "string" &&
            c.firstName.trim().length >= 2 &&
            typeof c.lastName === "string" &&
            c.lastName.trim().length >= 2;

        if (!hasOld && !hasNew) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["name"],
                message: "Either customer.name or customer.firstName+customer.lastName is required",
            });
        }
    });

const npDeliverySchema = z
    .object({
        type: z.literal("NP"),
        servicePointType: z.enum(["warehouse", "postomat"]).optional(),

        // new frontend shape
        cityRef: z.string().trim().optional(),
        cityName: z.string().trim().optional(),
        warehouseRef: z.string().trim().optional(),
        warehouseAddress: z.string().trim().optional(),

        // backward compatibility
        npCityRef: z.string().trim().optional(),
        npCityName: z.string().trim().optional(),
        npWarehouseRef: z.string().trim().optional(),
        npWarehouseAddress: z.string().trim().optional(),

        manualAddress: z.any().optional(),
        comment: z.string().max(1000).optional(),
    })
    .superRefine((d, ctx) => {
        const cityRef = String(d.cityRef || d.npCityRef || "").trim();
        const warehouseRef = String(d.warehouseRef || d.npWarehouseRef || "").trim();

        if (!cityRef) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["cityRef"],
                message: "cityRef is required for NP delivery",
            });
        }

        if (!warehouseRef) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["warehouseRef"],
                message: "warehouseRef is required for NP delivery",
            });
        }
    });

const manualDeliverySchema = z.object({
    type: z.literal("MANUAL"),
    manualAddress: z.string().min(5).max(500),
    comment: z.string().max(1000).optional(),
});

const deliverySchema = z.discriminatedUnion("type", [npDeliverySchema, manualDeliverySchema]);

const createOrderSchema = z.object({
    customer: customerSchema,
    delivery: deliverySchema,
    items: z.array(itemSchema).min(1),
    comment: z.string().max(1000).optional(),
});

function buildCustomerName(customer) {
    if (customer.name && String(customer.name).trim()) return String(customer.name).trim();
    const first = customer.firstName ? String(customer.firstName).trim() : "";
    const last = customer.lastName ? String(customer.lastName).trim() : "";
    return `${first} ${last}`.trim();
}

function normalizeEmail(email) {
    if (email === undefined || email === null) return null;
    const s = String(email).trim();
    return s ? s : null;
}

function trimOrNull(v) {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    return s ? s : null;
}

function inferServicePointType(value, fallbackText) {
    const explicit = String(value || "").trim().toLowerCase();
    if (explicit === "warehouse" || explicit === "postomat") return explicit;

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

function normalizeNpDelivery(delivery) {
    const cityRef = trimOrNull(delivery.cityRef || delivery.npCityRef);
    const cityName = trimOrNull(delivery.cityName || delivery.npCityName);
    const warehouseRef = trimOrNull(delivery.warehouseRef || delivery.npWarehouseRef);
    const warehouseAddress = trimOrNull(delivery.warehouseAddress || delivery.npWarehouseAddress);
    const servicePointType = inferServicePointType(delivery.servicePointType, warehouseAddress);

    return {
        cityRef,
        cityName,
        warehouseRef,
        warehouseAddress,
        servicePointType,
    };
}

function buildDeliveryDisplay(order) {
    if (order.deliveryType === "NP") {
        return [order.npCityName, order.npWarehouseAddress].filter(Boolean).join(", ");
    }
    return order.manualAddress || "";
}

router.post("/:slug/orders", optionalAuth, async (req, res, next) => {
    try {
        const slug = String(req.params.slug || "").trim();
        if (!slug) throw new HttpError(400, "VALIDATION_ERROR");

        const body = createOrderSchema.parse(req.body);

        const customerName = buildCustomerName(body.customer);
        const customerPhone = String(body.customer.phone).trim();

        const store = await prisma.store.findFirst({
            where: { slug, isDeleted: false, isActive: true },
            select: { id: true, name: true },
        });
        if (!store) throw new HttpError(404, "STORE_NOT_FOUND");

        const agg = new Map();
        for (const it of body.items) {
            agg.set(it.productId, (agg.get(it.productId) ?? 0) + it.qty);
        }
        const productIds = Array.from(agg.keys());

        const products = await prisma.product.findMany({
            where: {
                id: { in: productIds },
                storeId: store.id,
                isDeleted: false,
                isActive: true,
            },
            select: {
                id: true,
                name: true,
                priceAmount: true,
                priceCurrency: true,
                stockQty: true,
            },
        });

        if (products.length !== productIds.length) {
            throw new HttpError(400, "INVALID_CART");
        }

        const productMap = new Map(products.map((p) => [p.id, p]));
        const lines = [];
        let total = 0;

        for (const [productId, qty] of agg.entries()) {
            const p = productMap.get(productId);
            if (!p) throw new HttpError(400, "INVALID_CART");

            const priceUah = RatesService.convertToUah(p.priceAmount, p.priceCurrency);
            if (priceUah == null) throw new HttpError(503, "RATES_UNAVAILABLE");

            total += priceUah * qty;

            lines.push({
                productId,
                productName: p.name,
                qty,
                priceUahAtPurchase: priceUah,
            });
        }

        const comment = (body.delivery?.comment ?? body.comment ?? null) || null;

        const customerUserId =
            req.user && req.user.role === "CUSTOMER" && req.user.sub ? String(req.user.sub) : null;

        const customerEmailRaw = normalizeEmail(body.customer.email);
        let emailOrNull = customerEmailRaw;

        if (customerUserId && !emailOrNull) {
            const u = await prisma.user.findUnique({
                where: { id: customerUserId },
                select: { email: true },
            });

            emailOrNull = u?.email ?? null;
        }

        const np = body.delivery.type === "NP" ? normalizeNpDelivery(body.delivery) : null;

        const order = await prisma.$transaction(async (tx) => {
            for (const ln of lines) {
                const upd = await tx.product.updateMany({
                    where: {
                        id: ln.productId,
                        storeId: store.id,
                        isDeleted: false,
                        isActive: true,
                        stockQty: { gte: ln.qty },
                    },
                    data: { stockQty: { decrement: ln.qty } },
                });

                if (upd.count === 0) {
                    throw new HttpError(409, "OUT_OF_STOCK", { productId: ln.productId });
                }
            }

            const created = await tx.order.create({
                data: {
                    storeId: store.id,
                    customerUserId,
                    customerName,
                    customerPhone,
                    customerEmail: emailOrNull,

                    deliveryType: body.delivery.type,

                    npCityRef: body.delivery.type === "NP" ? np.cityRef : null,
                    npCityName: body.delivery.type === "NP" ? np.cityName : null,
                    npWarehouseRef: body.delivery.type === "NP" ? np.warehouseRef : null,
                    npWarehouseAddress: body.delivery.type === "NP" ? np.warehouseAddress : null,

                    manualAddress:
                        body.delivery.type === "MANUAL" ? body.delivery.manualAddress : null,

                    comment,

                    status: "NEW",
                    statusUpdatedAt: new Date(),

                    currency: "UAH",
                    totalUah: total.toFixed(2),

                    items: {
                        create: lines.map((ln) => ({
                            productId: ln.productId,
                            qty: ln.qty,
                            priceUahAtPurchase: ln.priceUahAtPurchase.toFixed(2),
                        })),
                    },
                },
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
            });

            return created;
        });

        if (order.customerEmail) {
            try {
                const mail = newOrderEmail({
                    storeName: store.name,
                    order,
                    items: lines,
                });

                await sendEmail({
                    to: order.customerEmail,
                    subject: mail.subject,
                    text: mail.text,
                    html: mail.html,
                });
            } catch (e) {
                console.warn("[email] new order email failed:", e?.message ?? e);
            }
        }

        return res.status(201).json({
            order: {
                ...order,
                servicePointType:
                    order.deliveryType === "NP"
                        ? inferServicePointType(np?.servicePointType, order.npWarehouseAddress)
                        : null,
                deliveryDisplay: buildDeliveryDisplay(order),
            },
        });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "VALIDATION_ERROR", e.errors));
        return next(e);
    }
});

export default router;