import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/errorHandler.js";

const router = Router();

const REVENUE_STATUSES = ["PAID", "SHIPPED", "COMPLETED"];

function decimalToNumber(v) {
    if (v === null || v === undefined) return 0;
    const n = Number(v.toString());
    return Number.isFinite(n) ? n : 0;
}

function money2(v) {
    return Number(decimalToNumber(v).toFixed(2));
}


router.get("/", async (req, res, next) => {
    try {
        const storeId = req.storeId;


        if (!storeId) {
            throw new HttpError(400, "STORE_CONTEXT_REQUIRED");
        }

        const [totalOrders, revenueAgg, activeProductsCount, latestRaw] = await Promise.all([
            prisma.order.count({ where: { storeId } }),
            prisma.order.aggregate({
                where: { storeId, status: { in: REVENUE_STATUSES } },
                _sum: { totalUah: true },
            }),
            prisma.product.count({
                where: { storeId, isDeleted: false, isActive: true },
            }),
            prisma.order.findMany({
                where: { storeId },
                orderBy: { createdAt: "desc" },
                take: 50,
                select: {
                    id: true,
                    createdAt: true,
                    totalUah: true,
                    status: true,
                    customerName: true,
                },
            }),
        ]);

        const totalRevenueUah = money2(revenueAgg?._sum?.totalUah ?? 0);

        const latestOrders = latestRaw.map((o) => ({
            id: o.id,
            createdAt: o.createdAt,
            totalUah: money2(o.totalUah),
            status: o.status,
            customerName: o.customerName,
        }));

        return res.json({
            summary: {
                totalOrders,
                totalRevenueUah,
                activeProductsCount,
            },
            latestOrders,
        });
    } catch (e) {
        return next(e);
    }
});

export default router;