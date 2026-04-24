const RAW = String(import.meta.env.VITE_API_URL || "http://localhost:3000").trim();
const BASE = RAW.replace(/\/+$/, "");
const API = BASE.endsWith("/api") ? BASE : `${BASE}/api`;

function makeHttpError(res, data) {
    const err = new Error(data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data?.error;
    err.details = data?.details;
    return err;
}

export async function api(path, { method = "GET", body, token } = {}) {
    const res = await fetch(`${API}${path}`, {
        method,
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });

    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (!res.ok) throw makeHttpError(res, data);
    return data;
}

export async function apiForm(path, { method = "POST", formData, token } = {}) {
    const res = await fetch(`${API}${path}`, {
        method,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
    });

    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (!res.ok) throw makeHttpError(res, data);
    return data;
}


export async function getDeliveryCities(q) {
    const res = await fetch(`${API}/delivery/cities?q=${encodeURIComponent(q)}`);
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (!res.ok) throw makeHttpError(res, data);
    return data?.cities ?? [];
}

export async function getDeliveryWarehouses(cityRef, { type, q } = {}) {
    const qs = new URLSearchParams();
    qs.set("cityRef", String(cityRef || "").trim());
    if (type) qs.set("type", String(type).trim());
    if (q) qs.set("q", String(q).trim());

    const res = await fetch(`${API}/delivery/warehouses?${qs.toString()}`);
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (!res.ok) throw makeHttpError(res, data);
    return data?.warehouses ?? [];
}

export async function postStorefrontOrder(slug, payload, token) {
    const s = encodeURIComponent(String(slug || "").trim());
    return api(`/storefront/${s}/orders`, { method: "POST", body: payload, token });
}

export async function postStoreCheckout(slug, payload, token) {
    const s = encodeURIComponent(String(slug || "").trim());
    return api(`/store/${s}/checkout`, { method: "POST", body: payload, token });
}

export async function getProductReviews(slug, productId, { page = 1, limit = 20 } = {}) {
    const s = encodeURIComponent(String(slug || "").trim());
    const pid = encodeURIComponent(String(productId || "").trim());
    return api(`/store/${s}/products/${pid}/reviews?page=${page}&limit=${limit}`);
}

export async function postProductReview(slug, productId, payload, token) {
    const s = encodeURIComponent(String(slug || "").trim());
    const pid = encodeURIComponent(String(productId || "").trim());
    return api(`/storefront/${s}/products/${pid}/reviews`, { method: "POST", body: payload, token });
}

export async function getPublicStores({ q = "", page = 1, limit = 20 } = {}) {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    qs.set("page", String(page));
    qs.set("limit", String(limit));
    return api(`/stores/public?${qs.toString()}`);
}

export async function getMyOrders({ token, page = 1, limit = 10 } = {}) {
    const qs = new URLSearchParams();
    qs.set("page", String(page));
    qs.set("limit", String(limit));
    return api(`/me/orders?${qs.toString()}`, { token });
}


function parseFilenameFromContentDisposition(disposition) {
    if (!disposition) return null;


    const m5987 = disposition.match(/filename\*=(?:UTF-8'')?([^;]+)/i);
    if (m5987 && m5987[1]) {
        const raw = m5987[1].trim().replace(/^"|"$/g, "");
        try {
            return decodeURIComponent(raw);
        } catch {
            return raw;
        }
    }


    const m = disposition.match(/filename=([^;]+)/i);
    if (m && m[1]) {
        return m[1].trim().replace(/^"|"$/g, "");
    }

    return null;
}

async function readErrorPayload(res) {
    const text = await res.text();
    if (!text) return { error: `HTTP ${res.status}` };


    try {
        return JSON.parse(text);
    } catch {
        return { error: text };
    }
}

export async function downloadFile(path, { token, filename } = {}) {
    const res = await fetch(`${API}${path}`, {
        method: "GET",
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
    });

    if (!res.ok) {
        const data = await readErrorPayload(res);
        throw makeHttpError(res, data);
    }

    const blob = await res.blob();
    const cd = res.headers.get("content-disposition") || "";
    const derived = parseFilenameFromContentDisposition(cd);

    const finalName = derived || filename || "export.csv";

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = finalName;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function downloadOrdersCsv(filters = {}, token) {
    const qs = new URLSearchParams();
    if (filters.status) qs.set("status", filters.status);
    if (filters.dateFrom) qs.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) qs.set("dateTo", filters.dateTo);

    const q = qs.toString();
    const path = `/merchant/orders/export.csv${q ? `?${q}` : ""}`;
    return downloadFile(path, { token, filename: "orders.csv" });
}

export async function downloadProductsCsv(token) {
    return downloadFile(`/merchant/products/export.csv`, { token, filename: "products.csv" });
}