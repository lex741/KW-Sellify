import { RatesService } from "../services/ratesService.js";

let timer = null;

export async function startRatesJob() {
    try {
        await RatesService.initFromDb();
    } catch (e) {
        console.error("[rates] initFromDb failed:", e?.message ?? e);
    }

    try {
        const r = await RatesService.fetchRatesGracefully();
        if (r.ok) console.log("[rates] warmup ok", r.updatedAt);
        else console.log("[rates] warmup failed, using cached", r.updatedAt, r.error);
    } catch (e) {
        console.error("[rates] warmup failed:", e?.message ?? e);
    }

    if (timer) clearInterval(timer);
    timer = setInterval(async () => {
        try {
            const r = await RatesService.fetchRatesGracefully();
            if (r.ok) console.log("[rates] updated", r.updatedAt);
            else console.log("[rates] failed, using cached", r.updatedAt, r.error);
        } catch (e) {
            console.error("[rates] scheduled update failed:", e?.message ?? e);
        }
    }, 60 * 60 * 1000);
}

export function stopRatesJob() {
    if (timer) clearInterval(timer);
    timer = null;
}