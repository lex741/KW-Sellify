import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getPublicStores } from "../api/client.js";
import "./StoreDirectory.css";

function norm(v) {
    return String(v ?? "").trim();
}

function firstLetter(name) {
    const s = norm(name);
    return s ? s.slice(0, 1).toUpperCase() : "S";
}

export default function StoreDirectory() {
    const [q, setQ] = useState("");
    const [page, setPage] = useState(1);

    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 18, total: 0, totalPages: 1 });

    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState(null);

    const qRef = useRef("");

    async function load({ page: p = 1, query = qRef.current } = {}) {
        setLoading(true);
        setErr(null);
        try {
            const data = await getPublicStores({ q: query, page: p, limit: 18 });
            setItems(Array.isArray(data?.items) ? data.items : []);
            setMeta(data?.meta || { page: p, limit: 18, total: 0, totalPages: 1 });
        } catch (e) {
            setErr(e?.message || "Помилка");
            setItems([]);
            setMeta({ page: p, limit: 18, total: 0, totalPages: 1 });
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load({ page: 1, query: "" });
    }, []);

    useEffect(() => {
        const qq = norm(q);
        qRef.current = qq;

        const tmr = setTimeout(() => {
            setPage(1);
            load({ page: 1, query: qq });
        }, 350);

        return () => clearTimeout(tmr);
    }, [q]);

    const canPrev = (meta?.page || 1) > 1;
    const canNext = (meta?.page || 1) < (meta?.totalPages || 1);

    return (
        <div className="ml-container sd">
            <div className="sd-head">
                <h2 className="ml-title sd-title">Список магазинів</h2>
            </div>

            <div className="ml-card sd-toolbar">
                <div className="sd-search">
                    <input
                        className="ml-input sd-input"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Пошук по назві або slug..."
                    />
                    <button
                        type="button"
                        className="ml-btn"
                        onClick={() => load({ page: 1, query: norm(q) })}
                        disabled={loading}
                    >
                        {loading ? "Завантаження..." : "Оновити"}
                    </button>
                </div>

                <div className="sd-pager">
                    <button
                        type="button"
                        className="ml-btn"
                        onClick={() => {
                            if (!canPrev) return;
                            const p = page - 1;
                            setPage(p);
                            load({ page: p, query: qRef.current });
                        }}
                        disabled={!canPrev || loading}
                    >
                        Назад
                    </button>

                    <div className="sd-pageInfo">
                        {(meta?.page || 1)} / {(meta?.totalPages || 1)}
                    </div>

                    <button
                        type="button"
                        className="ml-btn"
                        onClick={() => {
                            if (!canNext) return;
                            const p = page + 1;
                            setPage(p);
                            load({ page: p, query: qRef.current });
                        }}
                        disabled={!canNext || loading}
                    >
                        Далі
                    </button>
                </div>
            </div>

            {err ? <div className="ml-alert ml-alert-error">Помилка: {err}</div> : null}

            <div className="sd-grid">
                {items.map((s) => (
                    <div className="sd-card" key={s.id}>
                        <div className="sd-cardTop">
                            {s.logoUrl ? (
                                <img className="sd-logo" src={s.logoUrl} alt={s.name || "logo"} />
                            ) : (
                                <div className="sd-logoPh">{firstLetter(s.name)}</div>
                            )}

                            <div className="sd-cardText">
                                <div className="sd-name">{s.name}</div>
                                <div className="sd-slug">/{s.slug}</div>
                            </div>
                        </div>

                        {s.description ? <div className="sd-desc">{s.description}</div> : <div className="sd-desc sd-descEmpty">—</div>}

                        <div className="sd-actions">
                            <Link className="ml-btn ml-btn-primary sd-go" to={`/store/${s.slug}`}>
                                Перейти у магазин
                            </Link>
                        </div>
                    </div>
                ))}

                {!loading && items.length === 0 ? (
                    <div className="ml-card sd-empty">Поки що немає магазинів</div>
                ) : null}
            </div>
        </div>
    );
}