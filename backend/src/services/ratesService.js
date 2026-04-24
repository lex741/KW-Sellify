import { prisma } from "../lib/prisma.js";
import { fetchJson } from "../lib/httpClient.js";

const DEFAULT_NBU_URL =
    "https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json";
const DEFAULT_PRIVAT_URL =
    "https://api.privatbank.ua/p24api/pubinfo?exchange&json&coursid=11";

let cache = {
    updatedAt: null,
    bestRatesToUah: new Map(),
    lastComparison: null,
};

function upper(ccy) {
    return String(ccy || "").trim().toUpperCase();
}

function toNum(x) {
    const n = Number(String(x).replace(",", "."));
    return Number.isFinite(n) ? n : null;
}

function normalizeAmount(amount) {
    if (amount === null || amount === undefined) return null;

    const n = typeof amount === "number" ? amount : toNum(String(amount));
    return Number.isFinite(n) ? n : null;
}

function getNbuUrl() {
    return (
        process.env.NBU_API_URL ||
        process.env.NBU_RATES_URL ||
        DEFAULT_NBU_URL
    );
}

function getPrivatUrl() {
    return (
        process.env.RATES_API_URL ||
        process.env.PRIVAT_API_URL ||
        process.env.PRIVAT_RATES_URL ||
        DEFAULT_PRIVAT_URL
    );
}

async function fetchNbu() {
    const url = getNbuUrl();

    const payload = await fetchJson(url, { headers: { Accept: "application/json" } }); // очікуємо масив
    const out = {};

    if (Array.isArray(payload)) {
        for (const r of payload) {
            const ccy = upper(r.cc);
            const rate = toNum(r.rate);
            if (!ccy || !rate) continue;
            if (ccy === "USD" || ccy === "EUR") out[ccy] = rate;
        }
    }

    return out;
}

async function fetchPrivat() {
    const url = getPrivatUrl();

    const payload = await fetchJson(url, { headers: { Accept: "application/json" } });
    const out = {};

    if (Array.isArray(payload)) {
        for (const r of payload) {
            const ccy = upper(r.ccy);
            const base = upper(r.base_ccy);

            if (base !== "UAH") continue;
            if (ccy !== "USD" && ccy !== "EUR") continue;

            const sale = toNum(r.sale);
            const buy = toNum(r.buy);
            const rate = sale ?? buy;

            if (rate) out[ccy] = rate;
        }
    }

    return out;
}

function chooseBest({ nbu, privat }) {
    const currencies = ["USD", "EUR"];
    const best = {};
    const comparison = {};

    for (const c of currencies) {
        const n = nbu?.[c] ?? null;
        const p = privat?.[c] ?? null;

        let chosen = null;
        let source = null;

        if (n != null && p != null) {
            chosen = Math.min(n, p);
            source = chosen === n ? "NBU" : "PRIVAT";
        } else if (n != null) {
            chosen = n;
            source = "NBU";
        } else if (p != null) {
            chosen = p;
            source = "PRIVAT";
        }

        if (chosen != null && chosen > 0) {
            best[c] = chosen;
        }

        comparison[c] = { nbu: n, privat: p, best: chosen, source };
    }

    return { best, comparison };
}

export const RatesService = {
    async initFromDb() {
        const rows = await prisma.exchangeRate.findMany({
            where: {
                source: "AGGREGATED",
                baseCcy: "UAH",
                quoteCcy: { in: ["USD", "EUR"] },
            },
            orderBy: { fetchedAt: "desc" },
            take: 50,
            select: { quoteCcy: true, rate: true, fetchedAt: true },
        });

        const map = new Map();
        let newest = null;

        for (const r of rows) {
            const ccy = upper(r.quoteCcy);
            if ((ccy === "USD" || ccy === "EUR") && !map.has(ccy)) {
                map.set(ccy, toNum(String(r.rate)));
            }
            if (!newest || r.fetchedAt > newest) newest = r.fetchedAt;
            if (map.size >= 2) break;
        }

        cache.bestRatesToUah = map;
        cache.updatedAt = newest;
    },

    async fetchRatesGracefully() {
        const now = new Date();

        let nbu = null;
        let privat = null;
        let nbuErr = null;
        let privatErr = null;

        await Promise.all([
            fetchNbu()
                .then((r) => (nbu = r))
                .catch((e) => (nbuErr = e)),
            fetchPrivat()
                .then((r) => (privat = r))
                .catch((e) => (privatErr = e)),
        ]);

        const { best, comparison } = chooseBest({ nbu, privat });
        cache.lastComparison = { fetchedAt: now, ...comparison };

        const gotAnything = Object.keys(best).length > 0;

        if (!gotAnything) {
            return {
                ok: false,
                updatedAt: cache.updatedAt,
                ratesToUah: Object.fromEntries(cache.bestRatesToUah),
                error: `Both sources failed. NBU: ${nbuErr?.message || "ok"}; PRIVAT: ${
                    privatErr?.message || "ok"
                }`,
            };
        }

        const data = [];
        for (const [ccy, rate] of Object.entries(best)) {
            data.push({
                source: "AGGREGATED",
                baseCcy: "UAH",
                quoteCcy: ccy,
                rate: String(rate),
                fetchedAt: now,
            });
        }

        if (data.length) {
            try {
                await prisma.exchangeRate.createMany({ data });
            } catch (e) {
                console.error("[rates] DB write failed:", e?.message || e);
            }
        }

        const newMap = new Map(cache.bestRatesToUah);
        for (const [ccy, rate] of Object.entries(best)) newMap.set(ccy, rate);
        cache.bestRatesToUah = newMap;
        cache.updatedAt = now;

        console.log("[rates] compare", cache.lastComparison);
        console.log("[rates] best", Object.fromEntries(newMap));

        return {
            ok: true,
            updatedAt: now,
            ratesToUah: Object.fromEntries(newMap),
            compare: cache.lastComparison,
        };
    },

    getRateToUah(ccy) {
        const C = upper(ccy);
        if (C === "UAH") return 1;
        return cache.bestRatesToUah.get(C) ?? null;
    },

    convertToUah(amount, ccy) {
        const n = normalizeAmount(amount);
        if (n == null) return null;

        const rate = this.getRateToUah(ccy);
        if (!rate) return null;

        return Number((n * rate).toFixed(2));
    },

    getDebug() {
        return {
            updatedAt: cache.updatedAt,
            bestRatesToUah: Object.fromEntries(cache.bestRatesToUah),
            lastComparison: cache.lastComparison,
        };
    },
};