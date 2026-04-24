import { useEffect } from "react";
import { t } from "../i18n/t.js";
import "./OrderDetailsModal.css";

function fmtDateTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("uk-UA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    }).format(d);
}

function fmtUah(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return v ?? "0";
    return new Intl.NumberFormat("uk-UA").format(Math.round(n));
}

export default function OrderDetailsModal({
                                              open,
                                              loading,
                                              error,
                                              order,
                                              statusOptions,
                                              onClose,
                                              onChangeStatus,
                                              statusSaving,
                                          }) {
    useEffect(() => {
        if (!open) return;

        function onKey(e) {
            if (e.key === "Escape") onClose();
        }

        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    if (!open) return null;

    const deliveryText =
        order?.deliveryType === "NP"
            ? `${order?.npCityName || ""}, ${order?.npWarehouseAddress || ""}`
            : order?.manualAddress || "";

    return (
        <div className="odm-overlay" onMouseDown={onClose}>
            <div className="odm-modal" onMouseDown={(e) => e.stopPropagation()}>
                <div className="odm-header">
                    <div className="odm-title">
                        {t("orders.details")} #{order?.id || ""}
                    </div>

                    <button className="odm-close" type="button" onClick={onClose}>
                        {t("orders.close")}
                    </button>
                </div>

                {loading ? <div className="odm-muted">{t("common.loading")}</div> : null}
                {error ? <div className="odm-error">{t("common.errorPrefix")} {error}</div> : null}

                {order && !loading ? (
                    <>
                        <div className="odm-grid">
                            <div className="odm-block">
                                <div className="odm-blockTitle">{t("orders.customer")}</div>
                                <div className="odm-row">
                                    <span className="odm-label">{t("orders.customer")}</span>
                                    <b>{order.customerName}</b>
                                </div>
                                <div className="odm-row">
                                    <span className="odm-label">{t("orders.phone")}</span>
                                    <b>{order.customerPhone}</b>
                                </div>
                                <div className="odm-row">
                                    <span className="odm-label">{t("orders.date")}</span>
                                    <b>{fmtDateTime(order.createdAt)}</b>
                                </div>
                            </div>

                            <div className="odm-block">
                                <div className="odm-blockTitle">{t("orders.delivery")}</div>
                                <div className="odm-row">
                                    <span className="odm-label">{t("orders.deliveryType")}</span>
                                    <b>{order.deliveryType === "NP" ? "Нова Пошта" : "Адреса вручну"}</b>
                                </div>
                                <div className="odm-row">
                                    <span className="odm-label">{t("orders.delivery")}</span>
                                    <b>{deliveryText || "-"}</b>
                                </div>
                                {order.comment ? (
                                    <div className="odm-row">
                                        <span className="odm-label">{t("orders.comment")}</span>
                                        <b>{order.comment}</b>
                                    </div>
                                ) : null}
                            </div>

                            <div className="odm-block">
                                <div className="odm-blockTitle">{t("orders.changeStatus")}</div>

                                <div className="odm-row">
                                    <span className="odm-label">{t("orders.status")}</span>
                                    <select
                                        className="odm-select"
                                        value={order.status}
                                        disabled={statusSaving}
                                        onChange={(e) => onChangeStatus(e.target.value)}
                                    >
                                        {statusOptions.map((s) => (
                                            <option key={s} value={s}>
                                                {t(`orders.statuses.${s}`)}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="odm-row">
                                    <span className="odm-label">{t("orders.statusUpdatedAt")}</span>
                                    <b>{fmtDateTime(order.statusUpdatedAt)}</b>
                                </div>

                                <div className="odm-row">
                                    <span className="odm-label">{t("orders.sum")}</span>
                                    <b>{fmtUah(order.totalUah)} грн</b>
                                </div>
                            </div>
                        </div>

                        <div className="odm-block">
                            <div className="odm-blockTitle">{t("orders.items")}</div>

                            <div className="odm-items">
                                {order.items?.map((it) => {
                                    const name = it.product?.name || it.productName || it.productId;
                                    const price = Number(it.priceUahAtPurchase);
                                    const qty = Number(it.qty);
                                    const line = (Number.isFinite(price) ? price : 0) * (Number.isFinite(qty) ? qty : 0);

                                    return (
                                        <div className="odm-item" key={it.id}>
                                            <div className="odm-itemName">{name}</div>
                                            <div className="odm-itemMeta">
                                                {t("orders.qty")}: <b>{qty}</b> • {t("orders.price")}: <b>{fmtUah(price)} грн</b> • {t("orders.lineTotal")}:{" "}
                                                <b>{fmtUah(line)} грн</b>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </>
                ) : null}
            </div>
        </div>
    );
}