import { Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext.jsx";

export function RequireRole({ roles = [], children }) {
    const { role } = useAuth();
    const allowed = Array.isArray(roles) ? roles : [roles];

    const roleHome = (r) => {
        if (r === "ADMIN") return "/admin/stores";
        if (r === "MERCHANT") return "/dashboard";
        if (r === "CUSTOMER") return "/stores";
        return "/login";
    };

    if (!role) return <Navigate to="/login" replace />;
    if (!allowed.includes(role)) return <Navigate to={roleHome(role)} replace />;
    return children;
}