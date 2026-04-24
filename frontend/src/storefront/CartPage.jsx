import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useCart } from "./cart/CartContext.jsx";
import "./CartPage.css";

function formatUah(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return "0 грн";
    return `${new Intl.NumberFormat("uk-UA").format(Math.round(num))} грн`;
}

function isDigits(s) {
    return /^[0-9]+$/.test(String(s));
}

export default function CartPage() {
    const { slug } = useParams();
    const { items, removeItem, updateQty, clearCart } = useCart();

    const [qtyInputs, setQtyInputs] = useState({});

    useEffect(() => {
        setQtyInputs((prev) => {
            const next = { ...prev };

            for (const it of items) {
                const id = it.productId;
                if (next[id] === undefined) next[id] = String(it.qty ?? 1);
            }

            for (const k of Object.keys(next)) {
                if (!items.some((it) => it.productId === k)) delete next[k];
            }

            return next;
        });
    }, [items]);

    const totalQty = items.reduce((s, x) => s + (Number(x.qty) || 0), 0);
    const totalUah = items.reduce((s, x) => s + (Number(x.priceUah) || 0) * (Number(x.qty) || 0), 0);

    if (!items.length) {
        return (
            <div className="cart">
                <h2 className="cart-title">Кошик</h2>

                <div className="cart-empty">
                    <div className="cart-emptyText">Кошик порожній</div>
                    <Link className="cart-link" to={`/store/${slug}`}>
                        ← До каталогу
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="cart">
            <h2 className="cart-title">Кошик</h2>

            <div className="cart-list">
                {items.map((it) => {
                    const lineTotal = (Number(it.priceUah) || 0) * (Number(it.qty) || 0);
                    const id = it.productId;
                    const shown = qtyInputs[id] ?? String(it.qty ?? 1);

                    return (
                        <div className="cart-item" key={id}>
                            <div className="cart-itemMain">
                                <div className="cart-itemName">{it.name || "Товар"}</div>
                                <div className="cart-itemMeta">
                                    <span className="cart-itemPrice">{formatUah(it.priceUah)}</span>
                                    <span className="cart-itemSep">•</span>
                                    <span className="cart-itemLineTotal">Разом: {formatUah(lineTotal)}</span>
                                </div>
                            </div>

                            <div className="cart-itemControls">
                                <button
                                    type="button"
                                    className="cart-qtyBtn"
                                    onClick={() => {
                                        const next = (Number(it.qty) || 1) - 1;
                                        updateQty(id, next);
                                        setQtyInputs((p) => ({ ...p, [id]: String(Math.max(0, next)) }));
                                    }}
                                    aria-label="Зменшити"
                                >
                                    –
                                </button>

                                <input
                                    className="cart-qtyInput"
                                    value={shown}
                                    inputMode="numeric"
                                    onChange={(e) => {
                                        const v = e.target.value;
                                        setQtyInputs((p) => ({ ...p, [id]: v }));

                                        if (v === "") return;
                                        if (!isDigits(v)) return;

                                        updateQty(id, Number(v));
                                    }}
                                    onBlur={() => {
                                        const v = qtyInputs[id];

                                        if (v === "" || v === undefined) {
                                            setQtyInputs((p) => ({ ...p, [id]: String(it.qty ?? 1) }));
                                            return;
                                        }

                                        if (!isDigits(v)) {
                                            setQtyInputs((p) => ({ ...p, [id]: String(it.qty ?? 1) }));
                                            return;
                                        }

                                        updateQty(id, Number(v));
                                        setQtyInputs((p) => ({ ...p, [id]: String(Math.max(1, Math.floor(Number(v)))) }));
                                    }}
                                />

                                <button
                                    type="button"
                                    className="cart-qtyBtn"
                                    onClick={() => {
                                        const next = (Number(it.qty) || 1) + 1;
                                        updateQty(id, next);
                                        setQtyInputs((p) => ({ ...p, [id]: String(next) }));
                                    }}
                                    aria-label="Збільшити"
                                >
                                    +
                                </button>

                                <button type="button" className="cart-removeBtn" onClick={() => removeItem(id)}>
                                    Видалити
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="cart-summary">
                <div className="cart-summaryRow">
                    <div className="cart-summaryLabel">Кількість:</div>
                    <div className="cart-summaryValue">{totalQty}</div>
                </div>
                <div className="cart-summaryRow">
                    <div className="cart-summaryLabel">Сума:</div>
                    <div className="cart-summaryValue">{formatUah(totalUah)}</div>
                </div>

                <div className="cart-actions">
                    <button type="button" className="cart-secondaryBtn" onClick={clearCart}>
                        Очистити
                    </button>

                    <Link to={`/store/${slug}/checkout`} className={`cart-primaryBtn ${!items.length ? "isDisabled" : ""}`}>
                        Перейти до оформлення
                    </Link>
                </div>
            </div>
        </div>
    );
}