import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { tenantFromSlug } from "../middleware/tenant.js";
import { validateBody } from "../middleware/validate.js";
import { RatesService } from "../services/ratesService.js";

const router = Router();

const PHONE_RE = /^380\d{9}$/;
const ALLOWED_SORTS = new Set(["priceAsc", "priceDesc", "ratingDesc", "reviewsDesc"]);

const checkoutItemSchema = z.object({
    productId: z.string().uuid(),
    qty: z.coerce.number().int().min(1),
});

const checkoutCustomerSchema = z
    .object({
        name: z.string().trim().min(2).optional(),
        firstName: z.string().trim().min(2).optional(),
        lastName: z.string().trim().min(2).optional(),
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

        cityRef: z.string().trim().optional(),
        cityName: z.string().trim().optional(),
        warehouseRef: z.string().trim().optional(),
        warehouseAddress: z.string().trim().optional(),

        npCityRef: z.string().trim().optional(),
        npCityName: z.string().trim().optional(),
        npWarehouseRef: z.string().trim().optional(),
        npWarehouseAddress: z.string().trim().optional(),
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
    manualAddress: z.string().trim().min(1),
});

const checkoutSchema = z
    .object({
        items: z.array(checkoutItemSchema).min(1),
        customer: checkoutCustomerSchema,
        delivery: z.discriminatedUnion("type", [npDeliverySchema, manualDeliverySchema]),
    })
    .strict();

function toDecimal2(n) {
    return Number(n).toFixed(2);
}

function defaultHistogram() {
    return { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
}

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

function mapPublicProduct(p) {
    return {
        id: p.id,
        name: p.name,
        description: p.description,
        imageUrl: p.imageUrl,
        stock: p.stockQty,
        original_price: { amount: String(p.priceAmount), currency: p.priceCurrency },
        price_uah: RatesService.convertToUah(p.priceAmount, p.priceCurrency),
        rating_avg: p.ratingAvg,
        rating_count: p.ratingCount,
        rating_histogram: p.ratingHistogram ?? defaultHistogram(),
    };
}

function sortItems(items, sort) {
    const arr = [...items];

    if (sort === "priceAsc") {
        arr.sort((a, b) => {
            const av = Number.isFinite(a.price_uah) ? a.price_uah : Number.POSITIVE_INFINITY;
            const bv = Number.isFinite(b.price_uah) ? b.price_uah : Number.POSITIVE_INFINITY;
            return av - bv;
        });
        return arr;
    }

    if (sort === "priceDesc") {
        arr.sort((a, b) => {
            const av = Number.isFinite(a.price_uah) ? a.price_uah : Number.NEGATIVE_INFINITY;
            const bv = Number.isFinite(b.price_uah) ? b.price_uah : Number.NEGATIVE_INFINITY;
            return bv - av;
        });
        return arr;
    }

    if (sort === "ratingDesc") {
        arr.sort((a, b) => {
            if ((b.rating_avg ?? 0) !== (a.rating_avg ?? 0)) {
                return (b.rating_avg ?? 0) - (a.rating_avg ?? 0);
            }
            return (b.rating_count ?? 0) - (a.rating_count ?? 0);
        });
        return arr;
    }

    if (sort === "reviewsDesc") {
        arr.sort((a, b) => {
            if ((b.rating_count ?? 0) !== (a.rating_count ?? 0)) {
                return (b.rating_count ?? 0) - (a.rating_count ?? 0);
            }
            return (b.rating_avg ?? 0) - (a.rating_avg ?? 0);
        });
        return arr;
    }

    return arr;
}

router.get("/:slug", async (req, res, next) => {
    try {
        const slug = String(req.params.slug || "").trim();

        const store = await prisma.store.findFirst({
            where: { slug, isDeleted: false, isActive: true },
            select: {
                id: true,
                slug: true,
                name: true,
                description: true,
                logoUrl: true,
                themeJson: true,
            },
        });

        if (!store) throw new HttpError(404, "Магазин не знайдено");

        res.json({
            store: {
                id: store.id,
                slug: store.slug,
                name: store.name,
                description: store.description,
                logoUrl: store.logoUrl,
                theme_json: store.themeJson ?? null,
            },
        });
    } catch (e) {
        next(e);
    }
});

router.get("/:slug/products", async (req, res, next) => {
    try {
        const slug = String(req.params.slug || "").trim();
        const q = String(req.query.q || "").trim();
        const sort = String(req.query.sort || "").trim();
        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));
        const skip = (page - 1) * limit;

        if (sort && !ALLOWED_SORTS.has(sort)) {
            throw new HttpError(400, "Invalid sort value");
        }

        const store = await prisma.store.findFirst({
            where: { slug, isDeleted: false, isActive: true },
            select: { id: true },
        });
        if (!store) throw new HttpError(404, "Магазин не знайдено");

        const where = {
            storeId: store.id,
            isDeleted: false,
            isActive: true,
            ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
        };

        if (sort === "priceAsc" || sort === "priceDesc") {
            const rows = await prisma.product.findMany({
                where,
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    name: true,
                    description: true,
                    imageUrl: true,
                    stockQty: true,
                    priceAmount: true,
                    priceCurrency: true,
                    ratingAvg: true,
                    ratingCount: true,
                    ratingHistogram: true,
                },
            });

            const sorted = sortItems(rows.map(mapPublicProduct), sort);
            const total = sorted.length;
            const items = sorted.slice(skip, skip + limit);

            return res.json({
                items,
                meta: {
                    page,
                    limit,
                    total,
                    totalPages: Math.max(1, Math.ceil(total / limit)),
                    q,
                    sort: sort || null,
                },
            });
        }

        let orderBy = { createdAt: "desc" };
        if (sort === "ratingDesc") {
            orderBy = [{ ratingAvg: "desc" }, { ratingCount: "desc" }, { createdAt: "desc" }];
        } else if (sort === "reviewsDesc") {
            orderBy = [{ ratingCount: "desc" }, { ratingAvg: "desc" }, { createdAt: "desc" }];
        }

        const [total, rows] = await Promise.all([
            prisma.product.count({ where }),
            prisma.product.findMany({
                where,
                orderBy,
                skip,
                take: limit,
                select: {
                    id: true,
                    name: true,
                    description: true,
                    imageUrl: true,
                    stockQty: true,
                    priceAmount: true,
                    priceCurrency: true,
                    ratingAvg: true,
                    ratingCount: true,
                    ratingHistogram: true,
                },
            }),
        ]);

        const items = rows.map(mapPublicProduct);

        res.json({
            items,
            meta: {
                page,
                limit,
                total,
                totalPages: Math.max(1, Math.ceil(total / limit)),
                q,
                sort: sort || null,
            },
        });
    } catch (e) {
        next(e);
    }
});

router.get("/:slug/products/:productId", async (req, res, next) => {
    try {
        const slug = String(req.params.slug || "").trim();
        const productId = String(req.params.productId || "").trim();

        const store = await prisma.store.findFirst({
            where: { slug, isDeleted: false, isActive: true },
            select: { id: true },
        });
        if (!store) throw new HttpError(404, "Магазин не знайдено");

        const p = await prisma.product.findFirst({
            where: { id: productId, storeId: store.id, isDeleted: false, isActive: true },
            select: {
                id: true,
                name: true,
                description: true,
                imageUrl: true,
                stockQty: true,
                priceAmount: true,
                priceCurrency: true,
                ratingAvg: true,
                ratingCount: true,
                ratingHistogram: true,
            },
        });
        if (!p) throw new HttpError(404, "Товар не знайдено");

        res.json({
            product: {
                id: p.id,
                name: p.name,
                description: p.description,
                imageUrl: p.imageUrl,
                stock: p.stockQty,
                original_price: { amount: String(p.priceAmount), currency: p.priceCurrency },
                price_uah: RatesService.convertToUah(p.priceAmount, p.priceCurrency),
                rating_avg: p.ratingAvg,
                rating_count: p.ratingCount,
                rating_histogram: p.ratingHistogram ?? defaultHistogram(),
            },
        });
    } catch (e) {
        next(e);
    }
});

router.post(
    "/:slug/checkout",
    tenantFromSlug,
    validateBody(checkoutSchema),
    async (req, res, next) => {
        try {
            const storeId = req.storeId;
            const { items, customer, delivery } = req.body;

            const customerName = buildCustomerName(customer);
            const customerEmail = normalizeEmail(customer.email);
            const customerPhone = String(customer.phone).trim();

            const uniqueIds = [...new Set(items.map((i) => i.productId))];

            const products = await prisma.product.findMany({
                where: {
                    id: { in: uniqueIds },
                    storeId,
                    isDeleted: false,
                    isActive: true,
                },
                select: {
                    id: true,
                    priceAmount: true,
                    priceCurrency: true,
                    stockQty: true,
                },
            });

            if (products.length !== uniqueIds.length) {
                const found = new Set(products.map((p) => p.id));
                const missing = uniqueIds.filter((id) => !found.has(id));
                throw new HttpError(400, "Some products not found", { missing });
            }

            const byId = new Map(products.map((p) => [p.id, p]));
            let totalUah = 0;

            const lines = items.map((i) => {
                const p = byId.get(i.productId);
                const unitUah = RatesService.convertToUah(p.priceAmount, p.priceCurrency);
                if (unitUah === null) {
                    throw new HttpError(503, "RATES_UNAVAILABLE");
                }

                totalUah += unitUah * i.qty;

                return {
                    productId: i.productId,
                    qty: i.qty,
                    unitUah,
                };
            });

            const totalUahStr = toDecimal2(totalUah);
            const np = delivery.type === "NP" ? normalizeNpDelivery(delivery) : null;

            const created = await prisma.$transaction(async (tx) => {
                for (const l of lines) {
                    const upd = await tx.product.updateMany({
                        where: {
                            id: l.productId,
                            storeId,
                            isDeleted: false,
                            isActive: true,
                            stockQty: { gte: l.qty },
                        },
                        data: { stockQty: { decrement: l.qty } },
                    });

                    if (upd.count === 0) {
                        throw new HttpError(409, "OUT_OF_STOCK", { productId: l.productId });
                    }
                }

                const order = await tx.order.create({
                    data: {
                        storeId,

                        customerName,
                        customerPhone,
                        customerEmail,

                        deliveryType: delivery.type,

                        npCityRef: delivery.type === "NP" ? np.cityRef : null,
                        npCityName: delivery.type === "NP" ? np.cityName : null,
                        npWarehouseRef: delivery.type === "NP" ? np.warehouseRef : null,
                        npWarehouseAddress: delivery.type === "NP" ? np.warehouseAddress : null,

                        manualAddress: delivery.type === "MANUAL" ? delivery.manualAddress : null,

                        status: "NEW",
                        statusUpdatedAt: new Date(),

                        currency: "UAH",
                        totalUah: totalUahStr,

                        items: {
                            create: lines.map((l) => ({
                                productId: l.productId,
                                qty: l.qty,
                                priceUahAtPurchase: toDecimal2(l.unitUah),
                            })),
                        },
                    },
                    select: {
                        id: true,
                        status: true,
                        totalUah: true,
                        createdAt: true,

                        customerName: true,
                        customerPhone: true,
                        customerEmail: true,

                        deliveryType: true,
                        npCityName: true,
                        npWarehouseAddress: true,
                        manualAddress: true,
                    },
                });

                return order;
            });

            return res.status(201).json({
                order: {
                    id: created.id,
                    status: created.status,
                    total_uah: String(created.totalUah),
                    createdAt: created.createdAt,
                    customer: {
                        name: created.customerName,
                        phone: created.customerPhone,
                        email: created.customerEmail ?? null,
                    },
                    delivery: {
                        type: created.deliveryType,
                        servicePointType:
                            created.deliveryType === "NP"
                                ? inferServicePointType(delivery.servicePointType, created.npWarehouseAddress)
                                : null,
                        cityName: created.npCityName,
                        warehouseAddress: created.npWarehouseAddress,
                        manualAddress: created.manualAddress,
                        deliveryDisplay: buildDeliveryDisplay(created),
                    },
                },
            });
        } catch (e) {
            return next(e);
        }
    }
);

export default router;