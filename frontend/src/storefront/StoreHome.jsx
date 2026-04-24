import { useEffect, useMemo, useState } from "react";
import { useOutletContext, useParams } from "react-router-dom";
import { getBlocks, applyThemeCssVars } from "./renderer/renderEngine.js";
import { renderBlock } from "./renderer/blockFactory.jsx";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";
const DEFAULT_FOOTER_TEXT = "© 2026 Sellify. Всі права захищено";

function getNumber(product, keys, fallback = 0) {
    for (const key of keys) {
        const value = Number(product?.[key]);
        if (Number.isFinite(value)) return value;
    }
    return fallback;
}

function sortProducts(items, sortBy) {
    const arr = Array.isArray(items) ? [...items] : [];

    switch (sortBy) {
        case "priceAsc":
            return arr.sort((a, b) => {
                const av = getNumber(a, ["price_uah", "priceUah"], 0);
                const bv = getNumber(b, ["price_uah", "priceUah"], 0);
                return av - bv;
            });

        case "priceDesc":
            return arr.sort((a, b) => {
                const av = getNumber(a, ["price_uah", "priceUah"], 0);
                const bv = getNumber(b, ["price_uah", "priceUah"], 0);
                return bv - av;
            });

        case "ratingDesc":
            return arr.sort((a, b) => {
                const ar = getNumber(a, ["rating_avg", "ratingAvg"], 0);
                const br = getNumber(b, ["rating_avg", "ratingAvg"], 0);
                const ac = getNumber(a, ["rating_count", "ratingCount"], 0);
                const bc = getNumber(b, ["rating_count", "ratingCount"], 0);

                if (br !== ar) return br - ar;
                return bc - ac;
            });

        case "reviewsDesc":
            return arr.sort((a, b) => {
                const ac = getNumber(a, ["rating_count", "ratingCount"], 0);
                const bc = getNumber(b, ["rating_count", "ratingCount"], 0);
                if (bc !== ac) return bc - ac;

                const ar = getNumber(a, ["rating_avg", "ratingAvg"], 0);
                const br = getNumber(b, ["rating_avg", "ratingAvg"], 0);
                return br - ar;
            });

        default:
            return arr;
    }
}

export default function StoreHome() {
    const { slug } = useParams();
    const outlet = useOutletContext();

    const [store, setStore] = useState(outlet?.store ?? null);
    const [themeJson, setThemeJson] = useState(outlet?.themeJson ?? null);

    const [products, setProducts] = useState([]);
    const [q, setQ] = useState("");
    const [sortBy, setSortBy] = useState("priceAsc");
    const [err, setErr] = useState(null);
    const [focused, setFocused] = useState(false);

    async function loadStore() {
        const res = await fetch(`${API}/store/${slug}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        return data.store;
    }

    async function loadProducts(query) {
        const qs = query ? `&q=${encodeURIComponent(query)}` : "";
        const res = await fetch(`${API}/store/${slug}/products?page=1&limit=24${qs}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        return data.items;
    }

    useEffect(() => {
        (async () => {
            if (outlet?.store && outlet?.themeJson) {
                setStore(outlet.store);
                setThemeJson(outlet.themeJson);
                applyThemeCssVars(outlet.themeJson);
                return;
            }

            setErr(null);
            try {
                const s = await loadStore();
                setStore(s);

                const tj = s.theme_json || s.themeJson || defaultThemeJson(s);
                setThemeJson(tj);
                applyThemeCssVars(tj);
            } catch (e) {
                setErr(e.message);
            }
        })();
    }, [slug, outlet?.store, outlet?.themeJson]);

    useEffect(() => {
        (async () => {
            setErr(null);
            try {
                const items = await loadProducts("");
                setProducts(items);
            } catch (e) {
                setErr(e.message);
            }
        })();
    }, [slug]);

    useEffect(() => {
        const trimmed = q.trim();
        const canSearch = trimmed.length === 0 || trimmed.length >= 3;

        const t = setTimeout(async () => {
            if (!canSearch) return;
            try {
                setErr(null);
                const items = await loadProducts(trimmed);
                setProducts(items);
            } catch (e) {
                setErr(e.message);
            }
        }, 300);

        return () => clearTimeout(t);
    }, [q]);

    const blocks = useMemo(
        () => getBlocks(themeJson).filter((b) => b?.enabled !== false),
        [themeJson]
    );

    const sortedProducts = useMemo(() => sortProducts(products, sortBy), [products, sortBy]);

    if (err) return <div style={{ color: "crimson" }}>Помилка: {err}</div>;
    if (!store || !themeJson) return <div>Завантаження...</div>;

    const searchStyle = {
        width: 320,
        maxWidth: "60vw",
        padding: "10px 12px",
        borderRadius: 12,
        border: focused
            ? "1px solid var(--accent, var(--primary, #111))"
            : "1px solid rgba(15, 23, 42, 0.14)",
        background: "#ffffff",
        color: "#0f172a",
        outline: "none",
        boxShadow: focused ? "0 0 0 3px rgba(255,255,255,0.10)" : "none",
        fontWeight: 700,
    };

    const sortStyle = {
        minWidth: 250,
        padding: "10px 40px 10px 12px",
        borderRadius: 12,
        border: "1px solid rgba(15, 23, 42, 0.14)",
        backgroundColor: "#ffffff",
        color: "#0f172a",
        outline: "none",
        fontWeight: 700,
        appearance: "none",
        WebkitAppearance: "none",
        MozAppearance: "none",
        backgroundImage:
            "linear-gradient(45deg, transparent 50%, #0f172a 50%), linear-gradient(135deg, #0f172a 50%, transparent 50%)",
        backgroundPosition: "calc(100% - 18px) calc(50% - 2px), calc(100% - 12px) calc(50% - 2px)",
        backgroundSize: "6px 6px, 6px 6px",
        backgroundRepeat: "no-repeat",
        cursor: "pointer",
    };

    const optionStyle = {
        backgroundColor: "#ffffff",
        color: "#0f172a",
    };

    return (
        <div>
            <div
                style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    marginBottom: 12,
                    padding: "12px 14px",
                    borderRadius: 16,
                    background: "var(--surface, rgba(0,0,0,0.06))",
                    border: "1px solid rgba(255,255,255,0.10)",
                    boxShadow: "0 10px 30px rgba(0,0,0,0.10)",
                }}
            >
                <div
                    style={{
                        fontSize: 18,
                        fontWeight: 900,
                        fontFamily: "var(--font-heading, system-ui)",
                    }}
                >
                    {store.name}
                </div>

                <div
                    style={{
                        display: "flex",
                        gap: 10,
                        alignItems: "center",
                        flexWrap: "wrap",
                        marginLeft: "auto",
                    }}
                >
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onFocus={() => setFocused(true)}
                        onBlur={() => setFocused(false)}
                        placeholder="Пошук (мін. 3 символи)"
                        style={searchStyle}
                    />

                    <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        style={sortStyle}
                        aria-label="Сортування товарів"
                    >
                        <option value="priceAsc" style={optionStyle}>Спочатку дешевші</option>
                        <option value="priceDesc" style={optionStyle}>Спочатку дорожчі</option>
                        <option value="ratingDesc" style={optionStyle}>Спочатку з найвищим рейтингом</option>
                        <option value="reviewsDesc" style={optionStyle}>Спочатку з більшою кількістю відгуків</option>
                    </select>
                </div>
            </div>

            {q.trim().length > 0 && q.trim().length < 3 && (
                <div style={{ fontSize: 12, opacity: 0.75, marginBottom: 10 }}>
                    Введіть мінімум 3 символи для пошуку
                </div>
            )}

            <div style={{ display: "grid", gap: 14 }}>
                {blocks.map((b, idx) => (
                    <div key={idx}>{renderBlock(b, { products: sortedProducts })}</div>
                ))}
            </div>
        </div>
    );
}

function defaultThemeJson(store) {
    return {
        theme: {
            colors: {
                primary: "#111111",
                bg: "#f6f6f6",
                text: "#111111",
                surface: "#ffffff",
            },
            fonts: { body: "system-ui", heading: "system-ui" },
        },
        layout: [
            {
                type: "banner",
                enabled: true,
                props: {
                    title: store?.name ?? "Магазин",
                    subtitle: store?.description ?? "Каталог товарів",
                },
            },
            {
                type: "productGrid",
                enabled: true,
                props: {
                    title: "Каталог",
                },
            },
            {
                type: "footer",
                enabled: true,
                props: {
                    text: DEFAULT_FOOTER_TEXT,
                },
            },
        ],
        content: {},
    };
}