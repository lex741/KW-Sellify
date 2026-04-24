import { fetchJson } from "../lib/httpClient.js";

const NP_API_URL = process.env.NP_API_URL || "https://api.novaposhta.ua/v2.0/json/";
const NP_API_KEY = process.env.NP_API_KEY || "";

const NP_MIN_INTERVAL_MS = Number(process.env.NP_MIN_INTERVAL_MS || 650);

const CITIES_TTL_MS = 5 * 60 * 1000;
const WAREHOUSES_TTL_MS = 60 * 60 * 1000;

export class NovaPoshtaError extends Error {
    constructor(message, details) {
        super(message);
        this.name = "NovaPoshtaError";
        this.details = details;
    }
}

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

function isRateLimitError(err) {
    const msg = String(err?.message || "");
    const errors = Array.isArray(err?.details?.errors) ? err.details.errors : [];
    const info = Array.isArray(err?.details?.info) ? err.details.info : [];
    if (/too many requests/i.test(msg)) return true;
    if (errors.some((e) => /many requests/i.test(String(e)))) return true;
    if (info.some((i) => /try again after/i.test(String(i)))) return true;
    return false;
}

function parseTryAgainAfterMs(err) {
    const info = Array.isArray(err?.details?.info) ? err.details.info.join(" ") : "";
    const m = info.match(/try again after\s*([0-9]+(?:\.[0-9]+)?)\s*seconds/i);
    if (!m) return null;
    const sec = Number.parseFloat(m[1]);
    if (!Number.isFinite(sec) || sec <= 0) return null;
    return Math.ceil(sec * 1000) + 150;
}

let npQueue = Promise.resolve();
let lastNpCallAt = 0;

async function npCall({ modelName, calledMethod, methodProperties }) {
    const payload = {
        apiKey: NP_API_KEY,
        modelName,
        calledMethod,
        methodProperties: methodProperties || {},
    };

    npQueue = npQueue
        .catch(() => {})
        .then(async () => {
            const now = Date.now();
            const wait = Math.max(0, NP_MIN_INTERVAL_MS - (now - lastNpCallAt));
            if (wait > 0) await sleep(wait);
            lastNpCallAt = Date.now();

            let json = null;
            try {
                json = await fetchJson(NP_API_URL, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Accept: "application/json" },
                    body: payload,
                });
            } catch (e) {
                throw new NovaPoshtaError(`Nova Poshta HTTP ${e?.status ?? "ERR"}`, {
                    status: e?.status ?? null,
                    body: e?.body ?? null,
                    raw: e?.raw ?? null,
                });
            }

            if (!json || json.success !== true) {
                throw new NovaPoshtaError("Nova Poshta API error", {
                    errors: json?.errors || [],
                    warnings: json?.warnings || [],
                    info: json?.info || [],
                });
            }

            return Array.isArray(json.data) ? json.data : [];
        });

    return npQueue;
}

async function npCallWithRetry(args, retries = 2) {
    let attempt = 0;
    while (true) {
        try {
            return await npCall(args);
        } catch (e) {
            if (isRateLimitError(e) && attempt < retries) {
                const delay = parseTryAgainAfterMs(e) ?? NP_MIN_INTERVAL_MS;
                await sleep(delay);
                attempt += 1;
                continue;
            }
            throw e;
        }
    }
}

const citiesCache = new Map();
const warehousesCache = new Map();

function cacheGet(map, key) {
    const hit = map.get(key);
    if (!hit) return null;
    if (hit.expiresAt <= Date.now()) {
        map.delete(key);
        return null;
    }
    return hit.value;
}

function cacheSet(map, key, value, ttlMs) {
    map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function detectPointType(raw) {
    const text = [
        raw?.Description,
        raw?.ShortAddress,
        raw?.DescriptionRu,
        raw?.DescriptionUA,
        raw?.TypeOfWarehouse,
        raw?.CategoryOfWarehouse,
        raw?.WarehouseType,
    ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

    if (
        text.includes("поштомат") ||
        text.includes("postomat") ||
        text.includes("poshtomat") ||
        text.includes("parcel locker")
    ) {
        return "postomat";
    }

    return "warehouse";
}

function normalizeWarehouse(w) {
    const ref = String(w?.Ref || "").trim();
    const number = w?.Number != null ? String(w.Number).trim() : "";
    const address = String(
        w?.ShortAddress ||
        w?.Description ||
        w?.DescriptionUA ||
        w?.DescriptionRu ||
        ""
    ).trim();

    const type = detectPointType(w);
    const name = number ? `№${number} — ${address}` : address;

    return {
        ref,
        name,
        type,
        number,
        address,
        label: name,
    };
}

function filterWarehouses(list, { type, q } = {}) {
    let rows = Array.isArray(list) ? [...list] : [];

    if (type === "warehouse" || type === "postomat") {
        rows = rows.filter((x) => x.type === type);
    }

    const query = String(q || "").trim().toLowerCase();
    if (query) {
        rows = rows.filter((x) => {
            const hay = `${x.name || ""} ${x.number || ""} ${x.address || ""}`.toLowerCase();
            return hay.includes(query);
        });
    }

    return rows;
}

export async function searchCities(q) {
    const query = String(q ?? "").trim();
    if (!query || query.length < 3) return [];

    const key = query.toLowerCase();
    const cached = cacheGet(citiesCache, key);
    if (cached) return cached;

    const data = await npCallWithRetry({
        modelName: "AddressGeneral",
        calledMethod: "searchSettlements",
        methodProperties: {
            CityName: query,
            Limit: "20",
            Page: "1",
            Warehouse: "1",
            Language: "UA",
        },
    });

    const addresses = Array.isArray(data?.[0]?.Addresses) ? data[0].Addresses : [];

    const cities = addresses
        .map((a) => ({
            ref: String(a?.DeliveryCity || "").trim(),
            name: String(a?.Present || "").trim(),
        }))
        .filter((x) => x.ref && x.name);

    cacheSet(citiesCache, key, cities, CITIES_TTL_MS);
    return cities;
}

export async function getWarehouses(cityRef, { type, q } = {}) {
    const ref = String(cityRef ?? "").trim();
    if (!ref) return [];

    const cacheKey = ref;
    let all = cacheGet(warehousesCache, cacheKey);

    if (!all) {
        const limit = 200;
        let page = 1;
        const raw = [];

        while (true) {
            const data = await npCallWithRetry(
                {
                    modelName: "Address",
                    calledMethod: "getWarehouses",
                    methodProperties: {
                        CityRef: ref,
                        Page: String(page),
                        Limit: String(limit),
                        Language: "UA",
                    },
                },
                3
            );

            if (!Array.isArray(data) || data.length === 0) break;
            raw.push(...data);
            if (data.length < limit) break;

            page += 1;
            if (page > 50) break;
        }

        all = raw
            .map(normalizeWarehouse)
            .filter((w) => w.ref)
            .filter((w, idx, arr) => arr.findIndex((x) => x.ref === w.ref) === idx);

        cacheSet(warehousesCache, cacheKey, all, WAREHOUSES_TTL_MS);
    }

    return filterWarehouses(all, { type, q });
}