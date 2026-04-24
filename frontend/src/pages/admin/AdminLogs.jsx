import { Fragment, useEffect, useMemo, useState } from "react";
import { getAdminLogs } from "../../api/admin.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { t } from "../../i18n/t.js";
import "./AdminLogs.css";

function formatDate(iso) {
    try {
        return new Date(iso).toLocaleString("uk-UA", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
        });
    } catch {
        return "";
    }
}

function prettyJson(v) {
    try {
        return JSON.stringify(v, null, 2);
    } catch {
        return String(v);
    }
}

export default function AdminLogs() {
    const { token } = useAuth();

    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });

    const [level, setLevel] = useState("");
    const [source, setSource] = useState("");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");

    const [expanded, setExpanded] = useState(() => new Set());
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState(null);

    const canPrev = useMemo(() => meta.page > 1, [meta.page]);
    const canNext = useMemo(() => meta.page < meta.totalPages, [meta.page, meta.totalPages]);

    async function load(page = 1) {
        setLoading(true);
        setErr(null);
        try {
            const data = await getAdminLogs({
                token,
                level: level || "",
                source: source.trim() || "",
                dateFrom: dateFrom || "",
                dateTo: dateTo || "",
                page,
                limit: meta.limit,
            });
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

    function toggleMeta(id) {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    return (
        <div className="al">
            <div className="al-header">
                <h2 className="al-title">{t("admin.logs.title")}</h2>

                <div className="al-filters">
                    <select className="al-select" value={level} onChange={(e) => setLevel(e.target.value)}>
                        <option value="">{t("admin.logs.levelAll")}</option>
                        <option value="INFO">INFO</option>
                        <option value="WARN">WARN</option>
                        <option value="ERROR">ERROR</option>
                    </select>

                    <input
                        className="al-input"
                        value={source}
                        onChange={(e) => setSource(e.target.value)}
                        placeholder={t("admin.logs.sourcePlaceholder")}
                    />

                    <input
                        className="al-date"
                        type="date"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        aria-label={t("admin.logs.dateFrom")}
                    />
                    <input
                        className="al-date"
                        type="date"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        aria-label={t("admin.logs.dateTo")}
                    />

                    <button className="al-btn" onClick={() => load(1)} disabled={loading}>
                        {loading ? t("common.loading") : t("admin.common.refresh")}
                    </button>
                </div>
            </div>

            {err ? <div className="al-error">{t("common.errorPrefix")} {err}</div> : null}

            <div className="al-card">
                <table className="al-table">
                    <thead>
                    <tr>
                        <th>{t("admin.logs.createdAt")}</th>
                        <th>{t("admin.logs.level")}</th>
                        <th>{t("admin.logs.source")}</th>
                        <th>{t("admin.logs.message")}</th>
                        <th>{t("admin.logs.meta")}</th>
                    </tr>
                    </thead>
                    <tbody>
                    {items.map((l) => {
                        const isOpen = expanded.has(l.id);
                        return (
                            <Fragment key={l.id}>
                                <tr>
                                    <td className="al-mono">{formatDate(l.createdAt)}</td>
                                    <td>
                                            <span className={`al-pill al-pill-${String(l.level || "").toLowerCase()}`.trim()}>
                                                {l.level}
                                            </span>
                                    </td>
                                    <td className="al-mono">{l.source}</td>
                                    <td className="al-msg">{l.message}</td>
                                    <td>
                                        {l.metaJson ? (
                                            <button className="al-metaBtn" onClick={() => toggleMeta(l.id)}>
                                                {isOpen ? t("admin.logs.hide") : t("admin.logs.expand")}
                                            </button>
                                        ) : (
                                            <span className="al-muted">—</span>
                                        )}
                                    </td>
                                </tr>
                                {isOpen ? (
                                    <tr className="al-metaRow">
                                        <td colSpan={5}>
                                            <pre className="al-pre">{prettyJson(l.metaJson)}</pre>
                                        </td>
                                    </tr>
                                ) : null}
                            </Fragment>
                        );
                    })}

                    {!loading && items.length === 0 ? (
                        <tr>
                            <td colSpan={5} className="al-empty">{t("admin.logs.empty")}</td>
                        </tr>
                    ) : null}
                    </tbody>
                </table>

                <div className="al-pager">
                    <button className="al-btn" disabled={!canPrev || loading} onClick={() => load(meta.page - 1)}>
                        {t("admin.common.prev")}
                    </button>

                    <div className="al-pageInfo">
                        {t("admin.common.page")} {meta.page} / {meta.totalPages} · {t("admin.common.total")}: {meta.total}
                    </div>

                    <button className="al-btn" disabled={!canNext || loading} onClick={() => load(meta.page + 1)}>
                        {t("admin.common.next")}
                    </button>
                </div>
            </div>
        </div>
    );
}