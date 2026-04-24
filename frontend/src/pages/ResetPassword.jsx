import { useMemo, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { api } from "../api/client.js";
import { t } from "../i18n/t.js";

function isInvalidTokenError(error) {
    return error?.code === "INVALID_OR_EXPIRED_TOKEN" || error?.message === "INVALID_OR_EXPIRED_TOKEN";
}

function humanizeResetError(error) {
    if (isInvalidTokenError(error)) return t("auth.invalidOrExpiredToken");
    return t("auth.resetFailed");
}

export default function ResetPassword() {
    const [params] = useSearchParams();
    const nav = useNavigate();

    const token = String(params.get("token") || "").trim();

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState(null);
    const [done, setDone] = useState(false);
    const [invalidToken, setInvalidToken] = useState(!token);

    const passwordsMatch = useMemo(() => password === confirmPassword, [password, confirmPassword]);
    const showPasswordMismatch = Boolean(confirmPassword) && !passwordsMatch;

    async function onSubmit(e) {
        e.preventDefault();
        setErr(null);

        if (!token) {
            setInvalidToken(true);
            return;
        }

        if (!passwordsMatch) {
            return;
        }

        setLoading(true);
        try {
            await api("/auth/reset-password", {
                method: "POST",
                body: { token, password, confirmPassword },
            });
            setDone(true);
        } catch (error) {
            if (isInvalidTokenError(error)) {
                setInvalidToken(true);
                setErr(null);
            } else {
                setErr(humanizeResetError(error));
            }
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="ml-container">
            <h2 className="ml-title">{t("auth.resetTitle")}</h2>

            <div className="ml-card">
                {done ? (
                    <div className="ml-form">
                        <div className="ml-alert">{t("auth.passwordChanged")}</div>
                        <div className="ml-note">{t("auth.resetDone")}</div>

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
                ) : invalidToken ? (
                    <div className="ml-form">
                        <div className="ml-alert ml-alert-error">{t("auth.invalidOrExpiredToken")}</div>
                        <div className="ml-note">{t("auth.invalidOrExpiredTokenHint")}</div>

                        <div className="ml-actions">
                            <button
                                type="button"
                                className="ml-btn ml-btn-primary"
                                onClick={() => nav("/forgot-password")}
                            >
                                {t("auth.requestNewResetLink")}
                            </button>

                            <button
                                type="button"
                                className="ml-btn"
                                onClick={() => nav("/login")}
                            >
                                {t("auth.backToLogin")}
                            </button>
                        </div>
                    </div>
                ) : (
                    <form className="ml-form" onSubmit={onSubmit}>
                        <div className="ml-note">{t("auth.resetHint")}</div>

                        <div className="ml-field">
                            <div className="ml-label">{t("auth.password")}</div>
                            <input
                                className="ml-input"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete="new-password"
                                minLength={8}
                                required
                                disabled={loading}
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
                                minLength={8}
                                required
                                disabled={loading}
                            />

                            {showPasswordMismatch ? (
                                <div className="ml-error">{t("auth.passwordsDoNotMatch")}</div>
                            ) : null}
                        </div>

                        {err ? <div className="ml-alert ml-alert-error">{err}</div> : null}

                        <div className="ml-actions">
                            <button
                                className="ml-btn ml-btn-primary"
                                type="submit"
                                disabled={loading || !password || !confirmPassword || showPasswordMismatch}
                            >
                                {loading ? t("common.loading") : t("auth.resetSubmit")}
                            </button>

                            <button
                                type="button"
                                className="ml-btn"
                                onClick={() => nav("/login")}
                                disabled={loading}
                            >
                                {t("auth.backToLogin")}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}