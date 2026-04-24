import { useEffect, useMemo, useState } from "react";
import { blockStore, getAdminStores, unblockStore } from "../../api/admin.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { t } from "../../i18n/t.js";
import "./AdminStores.css";

function formatDate(iso) {
    try {
        return new Date(iso).toLocaleString("uk-UA", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch {
        return "";
    }
}

export default function AdminStores() {
    const { token } = useAuth();

    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1, q: null, status: null });

    const [q, setQ] = useState("");
    const [status, setStatus] = useState(""); // "" | active | blocked
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState(null);

    const [busyId, setBusyId] = useState(null);

    const canPrev = useMemo(() => meta.page > 1, [meta.page]);
    const canNext = useMemo(() => meta.page < meta.totalPages, [meta.page, meta.totalPages]);

    async function load(page = 1) {
        setLoading(true);
        setErr(null);
        try {
            const data = await getAdminStores({ token, q: q.trim() || "", status: status || "", page, limit: meta.limit });
            setItems(data.items || []);
            setMeta(data.meta || { page: 1, limit: 20, total: 0, totalPages: 1 });
        } catch (e) {
            setErr(e.message || "Помилка");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load(1);
    }, []);

    async function onToggle(store) {
        setErr(null);
        setBusyId(store.id);
        try {
            const res = store.isActive
                ? await blockStore({ token, id: store.id })
                : await unblockStore({ token, id: store.id });

            const updated = res.store;
            setItems((prev) => prev.map((s) => (s.id === updated.id ? { ...s, isActive: updated.isActive } : s)));
        } catch (e) {
            setErr(e.message || "Помилка");
        } finally {
            setBusyId(null);
        }
    }

    return (
        <div className="as">
            <div className="as-header">
                <h2 className="as-title">{t("admin.stores.title")}</h2>

                <div className="as-filters">
                    <input
                        className="as-input"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder={t("admin.stores.searchPlaceholder")}
                    />

                    <select className="as-select" value={status} onChange={(e) => setStatus(e.target.value)}>
                        <option value="">{t("admin.stores.statusAll")}</option>
                        <option value="active">{t("admin.stores.active")}</option>
                        <option value="blocked">{t("admin.stores.blocked")}</option>
                    </select>

                    <button className="as-btn" onClick={() => load(1)} disabled={loading}>
                        {loading ? t("common.loading") : t("admin.common.refresh")}
                    </button>
                </div>
            </div>

            {err ? <div className="as-error">{t("common.errorPrefix")} {err}</div> : null}

            <div className="as-card">
                <table className="as-table">
                    <thead>
                    <tr>
                        <th>{t("admin.stores.id")}</th>
                        <th>{t("admin.stores.name")}</th>
                        <th>{t("admin.stores.slug")}</th>
                        <th>{t("admin.stores.ownerEmail")}</th>
                        <th>{t("admin.stores.createdAt")}</th>
                        <th>{t("admin.stores.status")}</th>
                        <th>{t("admin.stores.actions")}</th>
                    </tr>
                    </thead>
                    <tbody>
                    {items.map((s) => (
                        <tr key={s.id}>
                            <td className="as-mono">{s.id}</td>
                            <td>{s.name}</td>
                            <td className="as-mono">{s.slug}</td>
                            <td className="as-mono">{s.ownerEmail ?? "—"}</td>
                            <td>{formatDate(s.createdAt)}</td>
                            <td>
                                    <span className={s.isActive ? "as-pill as-pillActive" : "as-pill as-pillBlocked"}>
                                        {s.isActive ? t("admin.stores.active") : t("admin.stores.blocked")}
                                    </span>
                            </td>
                            <td>
                                <button
                                    className={s.isActive ? "as-action as-actionBlock" : "as-action as-actionUnblock"}
                                    onClick={() => onToggle(s)}
                                    disabled={busyId === s.id}
                                >
                                    {busyId === s.id
                                        ? t("common.loading")
                                        : s.isActive
                                            ? t("admin.stores.block")
                                            : t("admin.stores.unblock")}
                                </button>
                            </td>
                        </tr>
                    ))}

                    {!loading && items.length === 0 ? (
                        <tr>
                            <td colSpan={7} className="as-empty">{t("admin.stores.empty")}</td>
                        </tr>
                    ) : null}
                    </tbody>
                </table>

                <div className="as-pager">
                    <button className="as-btn" disabled={!canPrev || loading} onClick={() => load(meta.page - 1)}>
                        {t("admin.common.prev")}
                    </button>

                    <div className="as-pageInfo">
                        {t("admin.common.page")} {meta.page} / {meta.totalPages} · {t("admin.common.total")}: {meta.total}
                    </div>

                    <button className="as-btn" disabled={!canNext || loading} onClick={() => load(meta.page + 1)}>
                        {t("admin.common.next")}
                    </button>
                </div>
            </div>
        </div>
    );
}