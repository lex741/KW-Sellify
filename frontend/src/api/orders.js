import { api } from "./client.js";

export async function listMerchantOrders({ token, status, dateFrom, dateTo, page = 1, limit = 20 }) {
    const qs = new URLSearchParams();
    if (status) qs.set("status", status);
    if (dateFrom) qs.set("dateFrom", dateFrom);
    if (dateTo) qs.set("dateTo", dateTo);
    qs.set("page", String(page));
    qs.set("limit", String(limit));

    return api(`/merchant/orders?${qs.toString()}`, { token });
}

export async function getMerchantOrder({ token, id }) {
    return api(`/merchant/orders/${encodeURIComponent(id)}`, { token });
}

export async function patchMerchantOrderStatus({ token, id, status }) {
    return api(`/merchant/orders/${encodeURIComponent(id)}/status`, {
        token,
        method: "PATCH",
        body: { status },
    });
}