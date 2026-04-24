import { createContext, useContext, useMemo, useState } from "react";

const AuthCtx = createContext(null);

function decodeJwtPayload(token) {
    try {
        const parts = String(token || "").split(".");
        if (parts.length < 2) return null;
        const base64Url = parts[1];
        const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
        const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
        const json = atob(padded);
        return JSON.parse(json);
    } catch {
        return null;
    }
}

export function AuthProvider({ children }) {
    const [token, setTokenState] = useState(localStorage.getItem("token"));
    const [user, setUserState] = useState(() => {
        const raw = localStorage.getItem("user");
        try {
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    });

    const setToken = (t) => {
        if (t) localStorage.setItem("token", t);
        else localStorage.removeItem("token");
        setTokenState(t);
        if (!t) {
            localStorage.removeItem("user");
            setUserState(null);
        }
    };

    const setUser = (u) => {
        if (u) localStorage.setItem("user", JSON.stringify(u));
        else localStorage.removeItem("user");
        setUserState(u || null);
    };

    const setSession = (t, u) => {
        setToken(t);
        setUser(u);
    };

    const logout = () => {
        setToken(null);
        setUser(null);
    };

    const role = useMemo(() => {
        if (user?.role) return user.role;
        const payload = decodeJwtPayload(token);
        return payload?.role ?? null;
    }, [token, user]);

    const value = useMemo(
        () => ({ token, user, role, setToken, setUser, setSession, logout }),
        [token, user, role]
    );
    return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
    const v = useContext(AuthCtx);
    if (!v) throw new Error("useAuth must be used всередині AuthProvider");
    return v;
}