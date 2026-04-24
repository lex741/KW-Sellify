import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthContext.jsx";
import { RequireAuth } from "./auth/RequireAuth.jsx";
import { RequireRole } from "./auth/RequireRole.jsx";

import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Products from "./pages/Products.jsx";
import Orders from "./pages/Orders.jsx";
import Constructor from "./pages/Constructor.jsx";

import StoreDirectory from "./pages/StoreDirectory.jsx";
import MyOrders from "./pages/MyOrders.jsx";

import AdminStores from "./pages/admin/AdminStores.jsx";
import AdminLogs from "./pages/admin/AdminLogs.jsx";

import MerchantLayout from "./layout/MerchantLayout.jsx";

import StorefrontLayout from "./storefront/StorefrontLayout.jsx";
import StoreHome from "./storefront/StoreHome.jsx";
import ProductPage from "./storefront/ProductPage.jsx";
import CartPage from "./storefront/CartPage.jsx";
import CheckoutPage from "./storefront/CheckoutPage.jsx";

import { t } from "./i18n/t.js";

function HomeRedirect() {
    const { token, role } = useAuth();
    if (!token) return <Navigate to="/login" replace />;
    if (role === "ADMIN") return <Navigate to="/admin/stores" replace />;
    if (role === "MERCHANT") return <Navigate to="/dashboard" replace />;
    if (role === "CUSTOMER") return <Navigate to="/stores" replace />;
    return <Navigate to="/login" replace />;
}

export default function App() {
    return (
        <AuthProvider>
            <BrowserRouter>
                <Routes>
                    <Route path="/" element={<HomeRedirect />} />

                    <Route
                        path="/dashboard"
                        element={
                            <RequireAuth>
                                <RequireRole roles={["MERCHANT"]}>
                                    <MerchantLayout><Dashboard /></MerchantLayout>
                                </RequireRole>
                            </RequireAuth>
                        }
                    />

                    <Route
                        path="/products"
                        element={
                            <RequireAuth>
                                <RequireRole roles={["MERCHANT"]}>
                                    <MerchantLayout><Products /></MerchantLayout>
                                </RequireRole>
                            </RequireAuth>
                        }
                    />

                    <Route
                        path="/orders"
                        element={
                            <RequireAuth>
                                <RequireRole roles={["MERCHANT"]}>
                                    <MerchantLayout><Orders /></MerchantLayout>
                                </RequireRole>
                            </RequireAuth>
                        }
                    />

                    <Route
                        path="/constructor"
                        element={
                            <RequireAuth>
                                <RequireRole roles={["MERCHANT"]}>
                                    <MerchantLayout><Constructor /></MerchantLayout>
                                </RequireRole>
                            </RequireAuth>
                        }
                    />

                    <Route
                        path="/stores"
                        element={
                            <RequireAuth>
                                <RequireRole roles={["CUSTOMER"]}>
                                    <MerchantLayout><StoreDirectory /></MerchantLayout>
                                </RequireRole>
                            </RequireAuth>
                        }
                    />

                    <Route
                        path="/me/orders"
                        element={
                            <RequireAuth>
                                <RequireRole roles={["CUSTOMER"]}>
                                    <MerchantLayout><MyOrders /></MerchantLayout>
                                </RequireRole>
                            </RequireAuth>
                        }
                    />

                    <Route
                        path="/admin/stores"
                        element={
                            <RequireAuth>
                                <RequireRole roles={["ADMIN"]}>
                                    <MerchantLayout><AdminStores /></MerchantLayout>
                                </RequireRole>
                            </RequireAuth>
                        }
                    />

                    <Route
                        path="/admin/logs"
                        element={
                            <RequireAuth>
                                <RequireRole roles={["ADMIN"]}>
                                    <MerchantLayout><AdminLogs /></MerchantLayout>
                                </RequireRole>
                            </RequireAuth>
                        }
                    />

                    <Route path="/login" element={<MerchantLayout><Login /></MerchantLayout>} />
                    <Route path="/register" element={<MerchantLayout><Register /></MerchantLayout>} />
                    <Route path="/forgot-password" element={<MerchantLayout><ForgotPassword /></MerchantLayout>} />
                    <Route path="/reset-password" element={<MerchantLayout><ResetPassword /></MerchantLayout>} />

                    <Route path="/store/:slug" element={<StorefrontLayout />}>
                        <Route index element={<StoreHome />} />
                        <Route path="product/:productId" element={<ProductPage />} />
                        <Route path="cart" element={<CartPage />} />
                        <Route path="checkout" element={<CheckoutPage />} />
                    </Route>

                    <Route
                        path="*"
                        element={
                            <MerchantLayout>
                                <div>{t("common.notFound")}</div>
                            </MerchantLayout>
                        }
                    />
                </Routes>
            </BrowserRouter>
        </AuthProvider>
    );
}