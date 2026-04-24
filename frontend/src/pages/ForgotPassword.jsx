import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client.js";
import { t } from "../i18n/t.js";

function humanizeForgotError() {
    return t("auth.forgotFailed");
}

export default function ForgotPassword() {
    const nav = useNavigate();

    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState(null);
    const [done, setDone] = useState(false);

    async function onSubmit(e) {
        e.preventDefault();
        setErr(null);
        setLoading(true);

        try {
            await api("/auth/forgot-password", {
                method: "POST",
                body: { email: String(email || "").trim() },
            });
            setDone(true);
        } catch {
            setErr(humanizeForgotError());
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="ml-container">
            <h2 className="ml-title">{t("auth.forgotTitle")}</h2>

            <div className="ml-card">
                {done ? (
                    <div className="ml-form">
                        <div className="ml-alert">{t("auth.emailSent")}</div>
                        <div className="ml-note">{t("auth.forgotDone")}</div>
                        <div className="ml-note">{t("auth.forgotDoneHint")}</div>

                        <div className="ml-actions">
                            <button
                                type="button"
                                className="ml-btn ml-btn-primary"
                                onClick={() => nav("/login")}
                            >
                                {t("auth.backToLogin")}
                            </button>
                        </div>
                    </div>
                ) : (
                    <form className="ml-form" onSubmit={onSubmit}>
                        <div className="ml-note">{t("auth.forgotHint")}</div>

                        <div className="ml-field">
                            <div className="ml-label">{t("auth.email")}</div>
                            <input
                                className="ml-input"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                autoComplete="email"
                                placeholder="user@example.com"
                                required
                                disabled={loading}
                            />
                        </div>

                        {err ? <div className="ml-alert ml-alert-error">{err}</div> : null}

                        <div className="ml-actions">
                            <button
                                className="ml-btn ml-btn-primary"
                                type="submit"
                                disabled={loading || !String(email || "").trim()}
                            >
                                {loading ? t("common.loading") : t("auth.forgotSubmit")}
                            </button>

                            <Link to="/login" className="ml-note">{t("auth.backToLogin")}</Link>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}