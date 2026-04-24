import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getMyOrders } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import "./MyOrders.css";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";
const ORIGIN = String(API).replace(/\/api\/?$/, "");

function formatDateTime(iso) {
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

function formatUah(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return "0";
    return new Intl.NumberFormat("uk-UA").format(Math.round(n));
}

export default function MyOrders() {
    const { token } = useAuth();

    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState(null);

    const [expanded, setExpanded] = useState(() => new Set());

    async function load(page = 1) {
        setLoading(true);
        setErr(null);
        try {
            const data = await getMyOrders({ token, page, limit: 10 });
            setItems(Array.isArray(data?.items) ? data.items : []);
            setMeta(data?.meta || { page, limit: 10, total: 0, totalPages: 1 });
        } catch (e) {
            setErr(e?.message || "Помилка");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load(1);
    }, []);

    const canPrev = (meta?.page || 1) > 1;
    const canNext = (meta?.page || 1) < (meta?.totalPages || 1);

    function toggle(id) {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    return (
        <div className="ml-container mo">
            <div className="mo-head">
                <h2 className="ml-title mo-title">Мої замовлення</h2>
            </div>

            <div className="ml-card mo-toolbar">
                <button type="button" className="ml-btn" onClick={() => load(meta?.page || 1)} disabled={loading}>
                    {loading ? "Завантаження..." : "Оновити"}
                </button>

                <div className="mo-pager">
                    <button type="button" className="ml-btn" onClick={() => canPrev && load((meta.page || 1) - 1)} disabled={!canPrev || loading}>
                        Назад
                    </button>
                    <div className="mo-pageInfo">{meta?.page || 1} / {meta?.totalPages || 1}</div>
                    <button type="button" className="ml-btn" onClick={() => canNext && load((meta.page || 1) + 1)} disabled={!canNext || loading}>
                        Далі
                    </button>
                </div>
            </div>

            {err ? <div className="ml-alert ml-alert-error">Помилка: {err}</div> : null}

            <div className="mo-list">
                {!loading && items.length === 0 ? (
                    <div className="ml-card mo-empty">Поки що немає замовлень</div>
                ) : null}

                {items.map((o) => {
                    const isOpen = expanded.has(o.id);
                    return (
                        <div className="ml-card mo-card" key={o.id}>
                            <div className="mo-row">
                                <div className="mo-main">
                                    <div className="mo-line1">
                                        <span className="mo-id">#{String(o.id).slice(0, 8)}</span>
                                        <span className="mo-status">{String(o.status || "").trim() || "—"}</span>
                                    </div>
                                    <div className="mo-line2">
                                        <span className="mo-date">{formatDateTime(o.createdAt)}</span>
                                        <span className="mo-dot">•</span>
                                        <span className="mo-store">
                                            Магазин: <Link to={`/store/${o.store?.slug}`}>{o.store?.name || o.store?.slug}</Link>
                                        </span>
                                    </div>
                                </div>

                                <div className="mo-right">
                                    <div className="mo-total">
                                        Сума: <b>{formatUah(o.totalUah)} грн</b>
                                    </div>
                                    <button type="button" className="ml-btn mo-detailsBtn" onClick={() => toggle(o.id)}>
                                        {isOpen ? "Сховати деталі" : "Деталі"}
                                    </button>
                                </div>
                            </div>

                            {isOpen ? (
                                <div className="mo-details">
                                    <div className="mo-itemsTitle">Товари</div>
                                    <div className="mo-items">
                                        {(o.items || []).map((it, idx) => {
                                            const img = it.product?.imageUrl ? `${ORIGIN}${it.product.imageUrl}` : "";
                                            const line = (Number(it.priceUahAtPurchase) || 0) * (Number(it.qty) || 0);
                                            return (
                                                <div className="mo-item" key={`${it.productId}-${idx}`}>
                                                    <div className="mo-itemLeft">
                                                        {img ? <img className="mo-itemImg" src={img} alt={it.product?.name || ""} /> : <div className="mo-itemImgPh" />}
                                                        <div className="mo-itemText">
                                                            <div className="mo-itemName">{it.product?.name || "Товар"}</div>
                                                            <div className="mo-itemMeta">
                                                                {it.qty} × {formatUah(it.priceUahAtPurchase)} грн
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="mo-itemSum">{formatUah(line)} грн</div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    );
                })}

                {loading ? <div className="ml-card mo-loading">Завантаження...</div> : null}
            </div>
        </div>
    );
}