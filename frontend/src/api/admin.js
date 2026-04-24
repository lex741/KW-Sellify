import { api } from "./client.js";

function qs(params = {}) {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
        if (v === undefined || v === null || v === "") return;
        sp.set(k, String(v));
    });
    const s = sp.toString();
    return s ? `?${s}` : "";
}

export async function getAdminStores({ token, q, status, page = 1, limit = 20, includeCounts = "" } = {}) {
    return api(`/admin/stores${qs({ q, status, page, limit, includeCounts })}`, { token });
}

export async function blockStore({ token, id }) {
    const sid = encodeURIComponent(String(id || "").trim());
    return api(`/admin/stores/${sid}/block`, { method: "PATCH", token });
}

export async function unblockStore({ token, id }) {
    const sid = encodeURIComponent(String(id || "").trim());
    return api(`/admin/stores/${sid}/unblock`, { method: "PATCH", token });
}

export async function getAdminLogs({ token, level, source, dateFrom, dateTo, page = 1, limit = 20 } = {}) {
    return api(`/admin/logs${qs({ level, source, dateFrom, dateTo, page, limit })}`, { token });
}