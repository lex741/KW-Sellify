import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { t } from "../i18n/t.js";
import "./MerchantLayout.css";

export default function MerchantLayout({ children }) {
    const { token, role, logout } = useAuth();
    const navigate = useNavigate();

    const isAdmin = token && role === "ADMIN";
    const isCustomer = token && role === "CUSTOMER";

    const handleLogout = () => {
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <div className="ml-shell">
            <div className="ml">
                <div className="ml-topbar">
                    {token ? (
                        <>
                            {isAdmin ? (
                                <>
                                    <Link className="ml-link" to="/admin/stores">{t("nav.adminStores")}</Link>
                                    <Link className="ml-link" to="/admin/logs">{t("nav.adminLogs")}</Link>
                                </>
                            ) : isCustomer ? (
                                <>
                                    <Link className="ml-link" to="/stores">Список магазинів</Link>
                                    <Link className="ml-link" to="/me/orders">Мої замовлення</Link>
                                </>
                            ) : (
                                <>
                                    <Link className="ml-link" to="/dashboard">{t("nav.dashboard")}</Link>
                                    <Link className="ml-link" to="/products">{t("nav.products")}</Link>
                                    <Link className="ml-link" to="/orders">{t("nav.orders")}</Link>
                                    <Link className="ml-link" to="/constructor">{t("nav.constructor")}</Link>
                                </>
                            )}

                            <div className="ml-spacer" />

                            <button className="ml-logout" onClick={handleLogout}>{t("nav.logout")}</button>
                        </>
                    ) : (
                        <>
                            <Link className="ml-link" to="/login">{t("nav.login")}</Link>
                            <Link className="ml-link" to="/register">{t("nav.register")}</Link>
                        </>
                    )}
                </div>

                <div className="ml-body">{children}</div>
            </div>
        </div>
    );
}