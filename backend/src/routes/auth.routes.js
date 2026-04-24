import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import crypto from "crypto";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { logSystemSafe } from "../services/logService.js";
import { sendEmail } from "../services/emailService.js";
import {
    passwordChangedConfirmationEmail,
    passwordResetRequestEmail,
} from "../services/authEmailTemplates.js";

const router = Router();

const registerSchema = z
    .object({
        email: z.string().email(),
        password: z.string().min(8).max(72),
        storeSlug: z.string().min(3).max(40).regex(/^[a-z0-9-]+$/),
        storeName: z.string().min(2).max(80),
    })
    .strict();

const registerCustomerSchema = z
    .object({
        email: z.string().email(),
        password: z.string().min(8).max(72),
    })
    .strict();

const loginSchema = z
    .object({
        email: z.string().email(),
        password: z.string().min(1),
    })
    .strict();

const forgotPasswordSchema = z
    .object({
        email: z.string().email(),
    })
    .strict();

const resetPasswordSchema = z
    .object({
        token: z.string().min(10),
        password: z.string().min(8).max(72),
        confirmPassword: z.string().min(8).max(72).optional(),
    })
    .strict()
    .superRefine((d, ctx) => {
        if (d.confirmPassword !== undefined && d.password !== d.confirmPassword) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["confirmPassword"],
                message: "Passwords do not match",
            });
        }
    });

function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
}

function signToken({ userId, role, storeId }) {
    return jwt.sign({ sub: userId, role, storeId }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function sha256Hex(s) {
    return crypto.createHash("sha256").update(String(s)).digest("hex");
}

function getResetTtlMinutes() {
    const raw = Number(process.env.RESET_TOKEN_TTL_MINUTES || 60);
    if (!Number.isFinite(raw) || raw <= 0) return 60;
    return Math.min(24 * 60, Math.max(10, raw));
}

function getAppPublicUrl() {
    return String(process.env.APP_PUBLIC_URL || "http://localhost:5173")
        .trim()
        .replace(/\/+$/, "");
}

router.post("/register-merchant", async (req, res, next) => {
    try {
        const data = registerSchema.parse(req.body);
        const email = normalizeEmail(data.email);

        const existsUser = await prisma.user.findUnique({ where: { email } });
        if (existsUser) throw new HttpError(409, "Email already registered");

        const existsStore = await prisma.store.findUnique({ where: { slug: data.storeSlug } });
        if (existsStore) throw new HttpError(409, "Store slug already taken");

        const passwordHash = await bcrypt.hash(data.password, 10);

        const result = await prisma.$transaction(async (tx) => {
            const user = await tx.user.create({
                data: { email, passwordHash, role: "MERCHANT" },
            });

            const store = await tx.store.create({
                data: {
                    ownerUserId: user.id,
                    slug: data.storeSlug,
                    name: data.storeName,
                    isActive: true,
                    isDeleted: false,
                },
            });

            return { user, store };
        });

        const token = signToken({
            userId: result.user.id,
            role: result.user.role,
            storeId: result.store.id,
        });

        res.status(201).json({
            token,
            user: { id: result.user.id, email: result.user.email, role: result.user.role },
            store: { id: result.store.id, slug: result.store.slug, name: result.store.name },
        });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "Validation error", e.errors));
        return next(e);
    }
});

router.post("/register-customer", async (req, res, next) => {
    try {
        const data = registerCustomerSchema.parse(req.body);
        const email = normalizeEmail(data.email);

        const existsUser = await prisma.user.findUnique({ where: { email } });
        if (existsUser) throw new HttpError(409, "Email already registered");

        const passwordHash = await bcrypt.hash(data.password, 10);

        const user = await prisma.user.create({
            data: { email, passwordHash, role: "CUSTOMER" },
            select: { id: true, email: true, role: true },
        });

        const token = signToken({ userId: user.id, role: user.role, storeId: null });

        return res.status(201).json({ token, user, storeId: null });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "Validation error", e.errors));
        return next(e);
    }
});

router.post("/login", async (req, res, next) => {
    try {
        const data = loginSchema.parse(req.body);
        const email = normalizeEmail(data.email);

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) throw new HttpError(401, "Invalid credentials");

        const ok = await bcrypt.compare(data.password, user.passwordHash);
        if (!ok) throw new HttpError(401, "Invalid credentials");

        let storeId = null;
        if (user.role === "MERCHANT") {
            const store = await prisma.store.findFirst({
                where: { ownerUserId: user.id, isDeleted: false },
                select: { id: true },
            });
            storeId = store?.id || null;
        }

        const token = signToken({ userId: user.id, role: user.role, storeId });

        if (user.role === "ADMIN") {
            logSystemSafe({
                level: "INFO",
                source: "admin",
                message: "Admin login",
                metaJson: { adminUserId: user.id },
            });
        }

        res.json({
            token,
            user: { id: user.id, email: user.email, role: user.role },
            storeId,
        });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "Validation error", e.errors));
        return next(e);
    }
});

// ---- Forgot / Reset password ----

router.post("/forgot-password", async (req, res, next) => {
    try {
        const data = forgotPasswordSchema.parse(req.body);
        const email = normalizeEmail(data.email);

        // anti-enumeration + мінімізація таймінг-сайду: відповідаємо одразу
        res.json({ ok: true });

        void (async () => {
            const user = await prisma.user.findUnique({
                where: { email },
                select: { id: true, email: true },
            });

            if (!user) return;

            const ttlMinutes = getResetTtlMinutes();
            const token = crypto.randomBytes(32).toString("base64url");
            const tokenHash = sha256Hex(token);
            const now = new Date();
            const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000);

            await prisma.passwordResetToken.updateMany({
                where: { userId: user.id, usedAt: null },
                data: { usedAt: now },
            });

            await prisma.passwordResetToken.create({
                data: { userId: user.id, tokenHash, expiresAt },
            });

            logSystemSafe({
                level: "INFO",
                source: "auth",
                message: "Password reset requested",
                metaJson: { userId: user.id },
            });

            try {
                const mail = passwordResetRequestEmail({
                    appUrl: getAppPublicUrl(),
                    token,
                    email: user.email,
                });
                await sendEmail({
                    to: user.email,
                    subject: mail.subject,
                    text: mail.text,
                    html: mail.html,
                });
            } catch (e) {
                logSystemSafe({
                    level: "WARN",
                    source: "auth",
                    message: "Password reset email failed",
                    metaJson: { userId: user.id, error: e?.message || String(e) },
                });
            }
        })().catch(() => {});
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "Validation error", e.errors));
        return next(e);
    }
});

router.post("/reset-password", async (req, res, next) => {
    try {
        const data = resetPasswordSchema.parse(req.body);

        const tokenHash = sha256Hex(data.token);
        const now = new Date();

        const prt = await prisma.passwordResetToken.findFirst({
            where: {
                tokenHash,
                usedAt: null,
                expiresAt: { gt: now },
            },
            select: { id: true, userId: true },
        });

        if (!prt) throw new HttpError(400, "INVALID_OR_EXPIRED_TOKEN");

        const passwordHash = await bcrypt.hash(data.password, 10);

        const user = await prisma.$transaction(async (tx) => {
            const u = await tx.user.update({
                where: { id: prt.userId },
                data: { passwordHash },
                select: { id: true, email: true },
            });

            await tx.passwordResetToken.update({
                where: { id: prt.id },
                data: { usedAt: now },
            });

            return u;
        });

        logSystemSafe({
            level: "INFO",
            source: "auth",
            message: "Password changed",
            metaJson: { userId: user.id },
        });

        try {
            const mail = passwordChangedConfirmationEmail({ email: user.email });
            await sendEmail({
                to: user.email,
                subject: mail.subject,
                text: mail.text,
                html: mail.html,
            });
        } catch (e) {
            logSystemSafe({
                level: "WARN",
                source: "auth",
                message: "Password changed email failed",
                metaJson: { userId: user.id, error: e?.message || String(e) },
            });
        }

        return res.json({ ok: true });
    } catch (e) {
        if (e?.name === "ZodError") return next(new HttpError(400, "Validation error", e.errors));
        return next(e);
    }
});

export default router;