import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";

const CartContext = createContext(null);

function storageKey(slug) {
    return `sellify_cart_${slug}`;
}

function normalizeItem(item) {
    if (!item) return null;
    const productId = String(item.productId ?? "").trim();
    if (!productId) return null;

    const name = String(item.name ?? "").trim();
    const priceUah = Number(item.priceUah ?? 0);
    const qty = Math.max(1, Number(item.qty ?? 1) || 1);

    return {
        productId,
        name,
        priceUah: Number.isFinite(priceUah) ? priceUah : 0,
        qty,
    };
}

export function CartProvider({ slug, children }) {
    const safeSlug = String(slug ?? "").trim();
    const [items, setItems] = useState([]);

    // load
    useEffect(() => {
        if (!safeSlug) {
            setItems([]);
            return;
        }
        const raw = localStorage.getItem(storageKey(safeSlug));
        if (!raw) {
            setItems([]);
            return;
        }
        try {
            const parsed = JSON.parse(raw);
            const normalized = Array.isArray(parsed) ? parsed.map(normalizeItem).filter(Boolean) : [];
            setItems(normalized);
        } catch {
            setItems([]);
        }
    }, [safeSlug]);

    // persist
    useEffect(() => {
        if (!safeSlug) return;
        localStorage.setItem(storageKey(safeSlug), JSON.stringify(items));
    }, [items, safeSlug]);

    const addItem = useCallback((item, qtyToAdd = 1) => {
        const normalized = normalizeItem({ ...item, qty: qtyToAdd });
        if (!normalized) return;

        setItems((prev) => {
            const idx = prev.findIndex((x) => x.productId === normalized.productId);
            if (idx === -1) return [...prev, normalized];
            const next = [...prev];
            next[idx] = { ...next[idx], qty: next[idx].qty + normalized.qty };
            return next;
        });
    }, []);

    const removeItem = useCallback((productId) => {
        const id = String(productId ?? "").trim();
        if (!id) return;
        setItems((prev) => prev.filter((x) => x.productId !== id));
    }, []);

    const updateQty = useCallback((productId, qty) => {
        const id = String(productId ?? "").trim();
        const q = Number(qty);
        if (!id || !Number.isFinite(q)) return;

        if (q <= 0) {
            setItems((prev) => prev.filter((x) => x.productId !== id));
            return;
        }

        setItems((prev) =>
            prev.map((x) => (x.productId === id ? { ...x, qty: Math.max(1, Math.floor(q)) } : x))
        );
    }, []);

    const clearCart = useCallback(() => setItems([]), []);

    const totalQty = useMemo(() => items.reduce((s, x) => s + (Number(x.qty) || 0), 0), [items]);
    const totalUah = useMemo(
        () => items.reduce((s, x) => s + (Number(x.priceUah) || 0) * (Number(x.qty) || 0), 0),
        [items]
    );

    const value = useMemo(
        () => ({ items, addItem, removeItem, updateQty, clearCart, totalQty, totalUah }),
        [items, addItem, removeItem, updateQty, clearCart, totalQty, totalUah]
    );

    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
    const ctx = useContext(CartContext);
    if (!ctx) throw new Error("useCart must be used within CartProvider");
    return ctx;
}
