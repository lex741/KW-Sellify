import { prisma } from "../lib/prisma.js";

const LEVELS = new Set(["INFO", "WARN", "ERROR"]);


export async function logSystem({ level, source, message, metaJson } = {}) {
    const lvl = LEVELS.has(String(level).toUpperCase()) ? String(level).toUpperCase() : "INFO";
    const src = String(source || "app").trim().slice(0, 50);
    const msg = String(message || "").trim().slice(0, 500);
    const meta = metaJson === undefined ? null : metaJson;

    return prisma.systemLog.create({
        data: {
            level: lvl,
            source: src,
            message: msg,
            metaJson: meta,
        },
    });
}

export async function logSystemSafe(args) {
    try {
        await logSystem(args);
    } catch {
    }
}