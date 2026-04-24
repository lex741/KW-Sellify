import { prisma } from "../lib/prisma.js";
import { HttpError } from "./errorHandler.js";


export async function tenantFromToken(req, res, next) {
    try {
        const role = req.user?.role;
        if (!role) return next(new HttpError(401, "Unauthorized"));

        if (role === "ADMIN") {
            req.storeId = req.user.storeId ?? null;
            return next();
        }

        if (role !== "MERCHANT") {
            return next(new HttpError(403, "Only merchant can access this area"));
        }

        if (req.user.storeId) {
            const store = await prisma.store.findFirst({
                where: {
                    id: req.user.storeId,
                    ownerUserId: req.user.sub,
                    isDeleted: false,
                },
                select: { id: true, isActive: true },
            });

            if (!store) return next(new HttpError(403, "Merchant store not found"));
            if (!store.isActive) return next(new HttpError(403, "Store is blocked"));

            req.storeId = store.id;
            return next();
        }

        const store = await prisma.store.findFirst({
            where: { ownerUserId: req.user.sub, isDeleted: false },
            select: { id: true, isActive: true },
        });

        if (!store) return next(new HttpError(403, "Merchant store not found"));
        if (!store.isActive) return next(new HttpError(403, "Store is blocked"));

        req.storeId = store.id;
        return next();
    } catch (e) {
        return next(e);
    }
}


export async function tenantFromSlug(req, res, next) {
    try {
        const slug = req.params.slug;
        if (!slug) return next(new HttpError(400, "Missing store slug"));

        const store = await prisma.store.findUnique({
            where: { slug },
            select: { id: true, slug: true, name: true, description: true, isActive: true, isDeleted: true },
        });

        if (!store || store.isDeleted || !store.isActive) {
            return next(new HttpError(404, "Store not found"));
        }

        req.storeId = store.id;
        req.storePublic = { slug: store.slug, name: store.name, description: store.description };
        return next();
    } catch (e) {
        return next(e);
    }
}