import { useMemo, useState } from "react";
import { api } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { useNavigate, Link } from "react-router-dom";
import { t } from "../i18n/t.js";
import "./Register.css";

export default function Register() {
    const [mode, setMode] = useState("CUSTOMER");

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [storeSlug, setStoreSlug] = useState("");
    const [storeName, setStoreName] = useState("");

    const [err, setErr] = useState(null);
    const [loading, setLoading] = useState(false);

    const { setSession } = useAuth();
    const nav = useNavigate();

    const passwordsMatch = useMemo(() => password === confirmPassword, [password, confirmPassword]);

    async function onSubmit(e) {
        e.preventDefault();
        setErr(null);

        if (!passwordsMatch) {
            setErr(t("auth.passwordsDoNotMatch"));
            return;
        }

        setLoading(true);
        try {
            if (mode === "CUSTOMER") {
                const data = await api("/auth/register-customer", {
                    method: "POST",
                    body: { email, password },
                });
                setSession(data.token, data.user || null);
                nav("/stores");
            } else {
                const data = await api("/auth/register-merchant", {
                    method: "POST",
                    body: { email, password, storeSlug, storeName },
                });
                setSession(data.token, data.user || null);
                nav("/dashboard");
            }
        } catch (e2) {
            setErr(e2.message || t("common.errorPrefix"));
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="ml-container">
            <h2 className="ml-title">{t("auth.registerTitle")}</h2>

            <div className="ml-card reg-modeCard">
                <div className="ml-label reg-modeLabel">{t("auth.registerModeLabel")}</div>
                <div className="ml-segment" role="group" aria-label="register-mode">
                    <button type="button" aria-pressed={mode === "CUSTOMER"} onClick={() => setMode("CUSTOMER")}>
                        {t("auth.modeCustomer")}
                    </button>
                    <button type="button" aria-pressed={mode === "MERCHANT"} onClick={() => setMode("MERCHANT")}>
                        {t("auth.modeMerchant")}
                    </button>
                </div>

                <div className="ml-note reg-modeHint">
                    {mode === "CUSTOMER" ? t("auth.modeCustomerHint") : t("auth.modeMerchantHint")}
                </div>
            </div>

            <div className="ml-card reg-formCard">
                <form className="ml-form" onSubmit={onSubmit}>
                    <div className="ml-field">
                        <div className="ml-label">{t("auth.email")}</div>
                        <input
                            className="ml-input"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="user@example.com"
                            autoComplete="email"
                        />
                    </div>

                    <div className="ml-field">
                        <div className="ml-label">{t("auth.password")}</div>
                        <input
                            className="ml-input"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="new-password"
                        />
                    </div>

                    <div className="ml-field">
                        <div className="ml-label">{t("auth.confirmPassword")}</div>
                        <input
                            className="ml-input"
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            autoComplete="new-password"
                        />
                        {!passwordsMatch && confirmPassword ? <div className="ml-error">{t("auth.passwordsDoNotMatch")}</div> : null}
                    </div>

                    {mode === "MERCHANT" ? (
                        <>
                            <div className="ml-field">
                                <div className="ml-label">{t("auth.storeSlug")}</div>
                                <input
                                    className="ml-input"
                                    value={storeSlug}
                                    onChange={(e) => setStoreSlug(e.target.value)}
                                    placeholder="my-shop"
                                />
                            </div>

                            <div className="ml-field">
                                <div className="ml-label">{t("auth.storeName")}</div>
                                <input
                                    className="ml-input"
                                    value={storeName}
                                    onChange={(e) => setStoreName(e.target.value)}
                                    placeholder={t("auth.storeNamePlaceholder")}
                                />
                            </div>
                        </>
                    ) : null}

                    <div className="ml-actions">
                        <button
                            className="ml-btn ml-btn-primary"
                            type="submit"
                            disabled={loading || !email || !password || !confirmPassword || !passwordsMatch}
                        >
                            {loading ? t("common.loading") : t("auth.submitRegister")}
                        </button>

                        <Link to="/login" className="ml-note">{t("auth.haveAccount")}</Link>
                    </div>

                    {err ? <div className="ml-error">{t("common.errorPrefix")} {err}</div> : null}
                </form>
            </div>
        </div>
    );
}