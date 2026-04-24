import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { t } from "../i18n/t.js";
import { getMerchantOrder, listMerchantOrders, patchMerchantOrderStatus } from "../api/orders.js";
import { downloadOrdersCsv } from "../api/client.js";
import OrderDetailsModal from "../components/OrderDetailsModal.jsx";
import "./Orders.css";

const STATUSES = ["NEW", "CONFIRMED", "PAID", "SHIPPED", "COMPLETED", "CANCELLED"];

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
    if (!Number.isFinite(n)) return v ?? "0";
    return new Intl.NumberFormat("uk-UA").format(Math.round(n));
}

export default function Orders() {
    const { token } = useAuth();

    const [status, setStatus] = useState("");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");

    const [page, setPage] = useState(1);
    const limit = 20;

    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState("");


    const [exporting, setExporting] = useState(false);
    const [exportErr, setExportErr] = useState("");

    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit, total: 0, totalPages: 1 });

    const [open, setOpen] = useState(false);
    const [selectedId, setSelectedId] = useState("");
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailErr, setDetailErr] = useState("");
    const [order, setOrder] = useState(null);
    const [statusSaving, setStatusSaving] = useState(false);

    const canPrev = page > 1;
    const canNext = page < (meta.totalPages || 1);

    const queryKey = useMemo(
        () => JSON.stringify({ status, dateFrom, dateTo, page }),
        [status, dateFrom, dateTo, page]
    );

    async function load() {
        setLoading(true);
        setErr("");
        try {
            const data = await listMerchantOrders({
                token,
                status: status || undefined,
                dateFrom: dateFrom || undefined,
                dateTo: dateTo || undefined,
                page,
                limit,
            });

            setItems(Array.isArray(data?.items) ? data.items : []);
            setMeta(data?.meta || { page, limit, total: 0, totalPages: 1 });
        } catch (e) {
            setErr(e.message || "Помилка завантаження замовлень");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load();
    }, [queryKey]);

    async function openDetails(id) {
        setOpen(true);
        setSelectedId(id);
        setOrder(null);
        setDetailErr("");
        setDetailLoading(true);

        try {
            const data = await getMerchantOrder({ token, id });
            setOrder(data?.order || null);
        } catch (e) {
            setDetailErr(e.message || "Помилка завантаження деталей");
        } finally {
            setDetailLoading(false);
        }
    }

    async function changeStatus(nextStatus) {
        if (!selectedId) return;
        if (!order) return;
        if (order.status === nextStatus) return;

        setStatusSaving(true);
        setDetailErr("");

        try {
            const data = await patchMerchantOrderStatus({ token, id: selectedId, status: nextStatus });
            const updated = data?.order || null;

            setOrder(updated);

            setItems((prev) =>
                prev.map((x) =>
                    x.id === selectedId
                        ? { ...x, status: updated.status, statusUpdatedAt: updated.statusUpdatedAt }
                        : x
                )
            );
        } catch (e) {
            setDetailErr(e.message || "Не вдалося змінити статус");
        } finally {
            setStatusSaving(false);
        }
    }

    function resetFilters() {
        setStatus("");
        setDateFrom("");
        setDateTo("");
        setPage(1);
    }

    async function onExportCsv() {
        setExportErr("");
        setExporting(true);
        try {
            await downloadOrdersCsv(
                {
                    status: status || undefined,
                    dateFrom: dateFrom || undefined,
                    dateTo: dateTo || undefined,
                },
                token
            );
        } catch {
            setExportErr("Не вдалося експортувати CSV");
        } finally {
            setExporting(false);
        }
    }

    return (
        <div className="ord">
            <h2 className="ord-title">{t("pages.ordersTitle")}</h2>

            <div className="ord-filters">
                <div className="ord-filterTitle">{t("orders.filters")}</div>

                <div className="ord-filterGrid">
                    <label className="ord-field">
                        <span className="ord-label">{t("orders.status")}</span>
                        <select
                            className="ord-select"
                            value={status}
                            onChange={(e) => {
                                setStatus(e.target.value);
                                setPage(1);
                            }}
                        >
                            <option value="">{t("orders.allStatuses")}</option>
                            {STATUSES.map((s) => (
                                <option key={s} value={s}>
                                    {t(`orders.statuses.${s}`)}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className="ord-field">
                        <span className="ord-label">{t("orders.dateFrom")}</span>
                        <input
                            className="ord-input"
                            type="date"
                            value={dateFrom}
                            onChange={(e) => {
                                setDateFrom(e.target.value);
                                setPage(1);
                            }}
                        />
                    </label>

                    <label className="ord-field">
                        <span className="ord-label">{t("orders.dateTo")}</span>
                        <input
                            className="ord-input"
                            type="date"
                            value={dateTo}
                            onChange={(e) => {
                                setDateTo(e.target.value);
                                setPage(1);
                            }}
                        />
                    </label>

                    <div className="ord-actions">
                        <button className="ord-btn" type="button" onClick={resetFilters}>
                            {t("orders.reset")}
                        </button>

                        <button className="ord-btn" type="button" onClick={onExportCsv} disabled={exporting}>
                            {exporting ? "Експорт..." : "Експорт CSV"}
                        </button>

                        <button className="ord-btnPrimary" type="button" onClick={() => load()} disabled={loading}>
                            {loading ? t("common.loading") : t("orders.refresh")}
                        </button>
                    </div>
                </div>
            </div>

            {exportErr ? <div className="ord-error">{t("common.errorPrefix")} {exportErr}</div> : null}
            {err ? <div className="ord-error">{t("common.errorPrefix")} {err}</div> : null}

            <div className="ord-tableWrap">
                <table className="ord-table">
                    <thead>
                    <tr>
                        <th>{t("orders.date")}</th>
                        <th>{t("orders.id")}</th>
                        <th>{t("orders.customer")}</th>
                        <th>{t("orders.phone")}</th>
                        <th>{t("orders.sum")}</th>
                        <th>{t("orders.status")}</th>
                        <th>{t("orders.actions")}</th>
                    </tr>
                    </thead>

                    <tbody>
                    {!loading && items.length === 0 ? (
                        <tr>
                            <td colSpan={7} className="ord-empty">
                                {t("orders.empty")}
                            </td>
                        </tr>
                    ) : null}

                    {items.map((o) => (
                        <tr key={o.id}>
                            <td>{fmtDateTime(o.createdAt)}</td>
                            <td className="ord-mono">{o.id}</td>
                            <td>{o.customerName}</td>
                            <td className="ord-mono">{o.customerPhone}</td>
                            <td>{fmtUah(o.totalUah)} грн</td>
                            <td>
                                    <span className={`ord-status ord-status-${String(o.status).toLowerCase()}`}>
                                        {t(`orders.statuses.${o.status}`)}
                                    </span>
                            </td>
                            <td>
                                <button className="ord-openBtn" type="button" onClick={() => openDetails(o.id)}>
                                    {t("orders.open")}
                                </button>
                            </td>
                        </tr>
                    ))}
                    </tbody>
                </table>

                <div className="ord-paging">
                    <button
                        className="ord-btn"
                        type="button"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={!canPrev || loading}
                    >
                        {t("orders.prev")}
                    </button>

                    <div className="ord-pageInfo">
                        {t("orders.page")} {meta.page || page} / {meta.totalPages || 1}
                    </div>

                    <button
                        className="ord-btn"
                        type="button"
                        onClick={() => setPage((p) => p + 1)}
                        disabled={!canNext || loading}
                    >
                        {t("orders.next")}
                    </button>
                </div>
            </div>

            <OrderDetailsModal
                open={open}
                loading={detailLoading}
                error={detailErr}
                order={order}
                statusOptions={STATUSES}
                onClose={() => setOpen(false)}
                onChangeStatus={changeStatus}
                statusSaving={statusSaving}
            />
        </div>
    );
}