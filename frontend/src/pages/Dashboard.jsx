import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { getMerchantDashboard } from "../api/dashboard.js";
import { t } from "../i18n/t.js";
import "./Dashboard.css";

function fmtDateTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("uk-UA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    }).format(d);
}

function fmtUah(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return "0.00";
    return new Intl.NumberFormat("uk-UA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}

export default function Dashboard() {
    const { token } = useAuth();

    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState("");
    const [summary, setSummary] = useState(null);
    const [latestOrders, setLatestOrders] = useState([]);

    async function load() {
        setLoading(true);
        setErr("");
        try {
            const data = await getMerchantDashboard({ token });
            setSummary(data?.summary || null);
            setLatestOrders(Array.isArray(data?.latestOrders) ? data.latestOrders : []);
        } catch (e) {
            setErr(e.message || t("dashboard.loadFailed"));
            setSummary(null);
            setLatestOrders([]);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load();
    }, []);

    const cards = useMemo(() => {
        const s = summary || { totalOrders: 0, totalRevenueUah: 0, activeProductsCount: 0 };
        return [
            { label: t("dashboard.cards.totalOrders"), value: String(s.totalOrders ?? 0) },
            { label: t("dashboard.cards.totalRevenue"), value: `${fmtUah(s.totalRevenueUah ?? 0)} грн` },
            { label: t("dashboard.cards.activeProducts"), value: String(s.activeProductsCount ?? 0) },
        ];
    }, [summary]);

    return (
        <div className="dash">
            <div className="dash-head">
                <h2 className="dash-title">{t("pages.dashboardTitle")}</h2>
                <button className="ml-btn ml-btn-ghost" type="button" onClick={load} disabled={loading}>
                    {t("dashboard.refresh")}
                </button>
            </div>

            {err ? (
                <div className="ml-alert ml-alert-error">
                    {t("common.errorPrefix")} {err}
                </div>
            ) : null}

            <div className="dash-cards">
                {loading
                    ? Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="ml-card dash-card">
                            <div className="dash-skel dash-skelValue" />
                            <div className="dash-skel dash-skelLabel" />
                        </div>
                    ))
                    : cards.map((c) => (
                        <div key={c.label} className="ml-card dash-card">
                            <div className="dash-kpiValue">{c.value}</div>
                            <div className="dash-kpiLabel">{c.label}</div>
                        </div>
                    ))}
            </div>

            <div className="ml-card">
                <div className="dash-sectionHead">
                    <div className="dash-sectionTitle">{t("dashboard.latestOrdersTitle")}</div>
                    <div className="dash-sectionHint">{t("dashboard.latestOrdersHint")}</div>
                </div>

                {loading ? (
                    <div className="dash-loadingList">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <div key={i} className="dash-skel dash-skelRow" />
                        ))}
                    </div>
                ) : latestOrders.length === 0 ? (
                    <div className="ml-empty">{t("dashboard.emptyOrders")}</div>
                ) : (
                    <div className="ml-tableWrap">
                        <table className="ml-table">
                            <thead>
                            <tr>
                                <th>{t("dashboard.table.id")}</th>
                                <th>{t("dashboard.table.date")}</th>
                                <th>{t("dashboard.table.sum")}</th>
                                <th>{t("dashboard.table.status")}</th>
                                <th>{t("dashboard.table.customer")}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {latestOrders.map((o) => (
                                <tr key={o.id}>
                                    <td className="ml-mono">{o.id}</td>
                                    <td>{fmtDateTime(o.createdAt)}</td>
                                    <td>{fmtUah(o.totalUah)} грн</td>
                                    <td>
                                        <span className="ml-badge">{t(`orders.statuses.${o.status}`)}</span>
                                    </td>
                                    <td>{o.customerName || "—"}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}