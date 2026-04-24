import { useState } from "react";
import { api } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { useNavigate, Link } from "react-router-dom";
import { t } from "../i18n/t.js";

function humanizeLoginError(error) {
    if (error?.status === 401 || error?.code === "Invalid credentials" || error?.message === "Invalid credentials") {
        return t("auth.invalidCredentials");
    }

    return t("auth.loginFailed");
}

export default function Login() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [err, setErr] = useState(null);
    const [loading, setLoading] = useState(false);

    const { setSession } = useAuth();
    const nav = useNavigate();

    async function onSubmit(e) {
        e.preventDefault();
        setErr(null);
        setLoading(true);
        try {
            const data = await api("/auth/login", { method: "POST", body: { email, password } });
            setSession(data.token, data.user || null);

            if (data.user?.role === "ADMIN") nav("/admin/stores");
            else if (data.user?.role === "MERCHANT") nav("/dashboard");
            else nav("/stores");
        } catch (error) {
            setErr(humanizeLoginError(error));
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="ml-container">
            <h2 className="ml-title">{t("auth.loginTitle")}</h2>

            <div className="ml-card">
                <form className="ml-form" onSubmit={onSubmit}>
                    <div className="ml-field">
                        <div className="ml-label">{t("auth.email")}</div>
                        <input
                            className="ml-input"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="user@example.com"
                            autoComplete="email"
                            required
                        />
                    </div>

                    <div className="ml-field">
                        <div className="ml-label">{t("auth.password")}</div>
                        <input
                            className="ml-input"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="current-password"
                            required
                        />
                    </div>

                    <div className="ml-note">
                        <Link to="/forgot-password">{t("auth.forgotPassword")}</Link>
                    </div>

                    <div className="ml-actions">
                        <button className="ml-btn ml-btn-primary" type="submit" disabled={loading || !email || !password}>
                            {loading ? t("common.loading") : t("auth.submitLogin")}
                        </button>

                        <Link to="/register" className="ml-note">{t("auth.noAccount")}</Link>
                    </div>

                    {err ? <div className="ml-alert ml-alert-error">{err}</div> : null}
                </form>
            </div>
        </div>
    );
}