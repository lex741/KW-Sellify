import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { z } from "zod";
import { HttpError } from "../middleware/errorHandler.js";

const router = Router();

function getStoreId(req) {
    return req.storeId ?? req.tenant?.storeId ?? null;
}

function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
}

function deepCloneJson(v) {
    return JSON.parse(JSON.stringify(v));
}

const ALLOWED_PRESETS = ["Classic", "Dark", "Minimal", "Bright"];
const ALLOWED_BLOCK_TYPES = ["banner", "productGrid", "footer"];

function extractAndValidateTheme(body) {
    const raw = body?.themeJson ?? body?.themeConfig ?? body;
    const cfg = deepCloneJson(raw);

    if (!isPlainObject(cfg)) throw new HttpError(400, "Validation error: theme body must be an object");
    if (!isPlainObject(cfg.theme)) throw new HttpError(400, "Validation error: theme.theme is required");
    if (!isPlainObject(cfg.theme.colors)) throw new HttpError(400, "Validation error: theme.colors is required");

    if (cfg.theme.preset !== undefined && cfg.theme.preset !== null) {
        const p = String(cfg.theme.preset).trim();
        if (!p) {
            cfg.theme.preset = null;
        } else if (!ALLOWED_PRESETS.includes(p)) {
            throw new HttpError(
                400,
                `Validation error: theme.preset must be one of ${ALLOWED_PRESETS.join(", ")}`
            );
        } else {
            cfg.theme.preset = p;
        }
    }

    const colors = cfg.theme.colors;
    const required = ["background", "text", "accent", "surface"];
    for (const k of required) {
        if (typeof colors[k] !== "string" || colors[k].length < 3) {
            throw new HttpError(400, `Validation error: theme.colors.${k} must be a string`);
        }
    }


    if (cfg.theme.fonts !== undefined && cfg.theme.fonts !== null && !isPlainObject(cfg.theme.fonts)) {
        throw new HttpError(400, "Validation error: theme.fonts must be an object");
    }

    if (cfg.layout !== undefined && cfg.layout !== null) {
        if (!Array.isArray(cfg.layout)) throw new HttpError(400, "Validation error: layout must be an array");

        cfg.layout = cfg.layout.map((b) => {
            if (!isPlainObject(b)) throw new HttpError(400, "Validation error: layout item must be an object");

            const type = b.type;
            if (typeof type !== "string" || !ALLOWED_BLOCK_TYPES.includes(type)) {
                throw new HttpError(400, "Validation error: invalid block type in layout");
            }


            let enabled = b.enabled;
            if (enabled === undefined || enabled === null) enabled = true;
            if (typeof enabled !== "boolean") {
                throw new HttpError(400, "Validation error: block.enabled must be a boolean");
            }

            if (b.props !== undefined && b.props !== null && !isPlainObject(b.props)) {
                throw new HttpError(400, "Validation error: block props must be an object");
            }

            return {
                ...b,
                type,
                enabled,
                props: b.props ?? {},
            };
        });
    }

    if (cfg.content !== undefined && cfg.content !== null && !isPlainObject(cfg.content)) {
        throw new HttpError(400, "Validation error: content must be an object");
    }

    return cfg;
}

router.get("/me", async (req, res, next) => {
    try {
        const storeId = getStoreId(req);
        if (!storeId) throw new HttpError(401, "No store in token");

        const store = await prisma.store.findFirst({
            where: { id: storeId, isDeleted: false },
            select: {
                id: true,
                slug: true,
                name: true,
                description: true,
                logoUrl: true,
                themeJson: true,
                isActive: true,
                createdAt: true,
                updatedAt: true,
            },
        });

        if (!store) throw new HttpError(404, "Store not found");

        return res.json({
            store: {
                ...store,
                themeConfig: store.themeJson,
            },
        });
    } catch (e) {
        return next(e);
    }
});

const storeUpdateSchema = z
    .object({
        name: z.string().min(2).max(80).optional(),
        description: z.string().max(2000).optional().nullable(),
        logoUrl: z.string().url().optional().nullable(),
    })
    .strict();

router.put("/me", async (req, res, next) => {
    try {
        const storeId = getStoreId(req);
        if (!storeId) throw new HttpError(401, "No store in token");

        const data = storeUpdateSchema.parse(req.body);

        const upd = await prisma.store.updateMany({
            where: { id: storeId, isDeleted: false },
            data,
        });
        if (upd.count === 0) throw new HttpError(404, "Store not found");

        const store = await prisma.store.findFirst({
            where: { id: storeId, isDeleted: false },
            select: { id: true, slug: true, name: true, description: true, logoUrl: true },
        });

        res.json({ store });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "Validation error", e.errors));
        next(e);
    }
});

router.put("/me/theme", async (req, res, next) => {
    try {
        const storeId = getStoreId(req);
        if (!storeId) throw new HttpError(401, "No store in token");

        const cfg = extractAndValidateTheme(req.body);

        const upd = await prisma.store.updateMany({
            where: { id: storeId, isDeleted: false },
            data: { themeJson: cfg },
        });
        if (upd.count === 0) throw new HttpError(404, "Store not found");

        res.json({ ok: true });
    } catch (e) {
        next(e);
    }
});

export default router;