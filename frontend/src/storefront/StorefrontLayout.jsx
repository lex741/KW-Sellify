import { useEffect, useMemo, useState } from "react";
import { Outlet, useParams, NavLink, Link } from "react-router-dom";
import { CartProvider, useCart } from "./cart/CartContext.jsx";
import { applyThemeCssVars } from "./renderer/renderEngine.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { t } from "../i18n/t.js";
import "./StorefrontLayout.css";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

function TopNav({ slug, storeName, logoUrl }) {
    const { totalQty } = useCart();
    const { token, role, logout } = useAuth();
    const safeName = String(storeName || "").trim();

    const accountPath =
        role === "CUSTOMER" ? "/me/orders" :
            role === "MERCHANT" ? "/dashboard" :
                role === "ADMIN" ? "/admin/stores" :
                    "/login";

    return (
        <div className="sf-topbar">
            <div className="sf-brand">
                {logoUrl ? (
                    <img className="sf-logo" src={logoUrl} alt={safeName || "logo"} />
                ) : (
                    <div className="sf-logoPh">{safeName ? safeName.slice(0, 1).toUpperCase() : "S"}</div>
                )}

                <div className="sf-brandText">
                    <div className="sf-brandName">{safeName}</div>
                </div>
            </div>

            <div className="sf-tabs">
                <NavLink
                    to={`/store/${slug}`}
                    end
                    className={({ isActive }) => `sf-tab ${isActive ? "is-active" : ""}`}
                >
                    {t("storefront.home")}
                </NavLink>

                <NavLink
                    to={`/store/${slug}/cart`}
                    className={({ isActive }) => `sf-tab ${isActive ? "is-active" : ""}`}
                >
                    {t("storefront.cart")}
                    {totalQty > 0 ? <span className="sf-badge">{totalQty}</span> : null}
                </NavLink>

                <NavLink
                    to={accountPath}
                    className={({ isActive }) => `sf-tab ${isActive ? "is-active" : ""}`}
                >
                    {t("storefront.account")}
                </NavLink>
            </div>

            <div className="sf-auth">
                {token ? (
                    <button type="button" className="sf-authBtn" onClick={logout}>
                        {t("nav.logout")}
                    </button>
                ) : (
                    <Link className="sf-authBtn" to="/login">
                        {t("nav.login")}
                    </Link>
                )}
            </div>
        </div>
    );
}

export default function StorefrontLayout() {
    const { slug } = useParams();
    const safeSlug = String(slug ?? "").trim();

    const [store, setStore] = useState(null);
    const [themeJson, setThemeJson] = useState(null);
    const [err, setErr] = useState(null);

    useEffect(() => {
        if (!safeSlug) return;

        (async () => {
            setErr(null);
            try {
                const res = await fetch(`${API}/store/${safeSlug}`);
                const data = await res.json();
                if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);

                const s = data?.store ?? null;
                setStore(s);

                const tj = s?.theme_json ?? null;
                setThemeJson(tj);

                if (tj) applyThemeCssVars(tj);
            } catch (e) {
                setErr(e.message);
            }
        })();
    }, [safeSlug]);

    const hasThemeFooter = useMemo(() => {
        const layout = themeJson?.layout;
        if (!Array.isArray(layout)) return false;
        return layout.some((b) => b?.type === "footer" && b?.enabled !== false);
    }, [themeJson]);

    return (
        <div className="sf-root">
            <div className="sf-container">
                <CartProvider slug={safeSlug}>
                    <TopNav
                        slug={safeSlug}
                        storeName={store?.name || ""}
                        logoUrl={store?.logoUrl || ""}
                    />

                    {err ? (
                        <div className="sf-error">Помилка: {err}</div>
                    ) : (
                        <Outlet context={{ store, themeJson }} />
                    )}

                    {!hasThemeFooter ? (
                        <div className="sf-footer">© 2026 Sellify. Всі права захищено</div>
                    ) : null}
                </CartProvider>
            </div>
        </div>
    );
}