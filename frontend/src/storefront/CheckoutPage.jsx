import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "./cart/CartContext.jsx";
import { useAuth } from "../auth/AuthContext.jsx";
import { getDeliveryCities, getDeliveryWarehouses, postStorefrontOrder } from "../api/client.js";
import "./CheckoutPage.css";

function norm(v) {
    return String(v ?? "").trim();
}

function digitsOnly(v) {
    return String(v ?? "").replace(/\D+/g, "");
}

function isValidUaPhone(v) {
    return /^380\d{9}$/.test(String(v || ""));
}

function formatUah(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "0";
    return new Intl.NumberFormat("uk-UA").format(Math.round(n));
}

function isDeliveryUnavailable(e) {
    if (!e) return false;
    if (e.status === 503 || e.status === 429) return true;
    if (e.code === "DELIVERY_SERVICE_UNAVAILABLE") return true;
    const msg = String(e.message || "");
    if (/Failed to fetch/i.test(msg)) return true;
    return false;
}

function mapOrderError(e) {
    const code = e?.code || e?.message || "";
    if (code === "OUT_OF_STOCK") return "Недостатньо товару на складі";
    if (code === "VALIDATION_ERROR") return "Невірні дані доставки. Перевірте місто та точку видачі або введіть адресу вручну.";
    if (code === "INVALID_CART") return "Кошик некоректний або товар недоступний";
    return e?.message || "Сталася помилка";
}

export default function CheckoutPage() {
    const { slug } = useParams();
    const safeSlug = norm(slug);

    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const success = searchParams.get("success") === "1";
    const successOrderId = norm(searchParams.get("orderId"));

    const cart = useCart();
    const { token } = useAuth();

    const items = Array.isArray(cart?.items) ? cart.items : [];
    const totalQty = Number.isFinite(cart?.totalQty) ? cart.totalQty : items.reduce((s, x) => s + (x.qty || 0), 0);
    const totalUah = Number.isFinite(cart?.totalUah)
        ? cart.totalUah
        : items.reduce((s, x) => s + (Number(x.priceUah) || 0) * (Number(x.qty) || 0), 0);

    const canCheckout = items.length > 0;

    // Contacts
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [customerPhone, setCustomerPhone] = useState("");
    const [customerEmail, setCustomerEmail] = useState("");

    // Delivery
    const [deliveryType, setDeliveryType] = useState("NP"); // "NP" | "MANUAL"
    const [deliveryFallback, setDeliveryFallback] = useState(false);

    // City autocomplete
    const [cityQuery, setCityQuery] = useState("");
    const [cityOptions, setCityOptions] = useState([]); // [{ref,name}]
    const [isCityOpen, setIsCityOpen] = useState(false);
    const [isCityLoading, setIsCityLoading] = useState(false);
    const [selectedCity, setSelectedCity] = useState(null); // {ref,name}

    // NP points
    const [servicePointType, setServicePointType] = useState("warehouse"); // warehouse | postomat
    const [warehouseQuery, setWarehouseQuery] = useState("");
    const [warehouseSearch, setWarehouseSearch] = useState("");
    const [warehouseResults, setWarehouseResults] = useState([]);
    const [isWhLoading, setIsWhLoading] = useState(false);
    const [isWarehouseOpen, setIsWarehouseOpen] = useState(false);
    const [selectedWarehouse, setSelectedWarehouse] = useState(null); // {ref,address,label,type}

    // Manual address
    const [manualAddress, setManualAddress] = useState("");

    // Banner / submit
    const [banner, setBanner] = useState({ kind: "", text: "" });
    const [submitting, setSubmitting] = useState(false);

    // refs for closing on outside click
    const cityWrapRef = useRef(null);
    const warehouseWrapRef = useRef(null);

    // request guards
    const cityReqRef = useRef(0);
    const whReqRef = useRef(0);

    const effectiveDeliveryType = deliveryFallback ? "MANUAL" : deliveryType;
    const phoneError = customerPhone && !isValidUaPhone(customerPhone)
        ? "Телефон має бути у форматі 380XXXXXXXXX — рівно 12 цифр, тільки з 380 на початку."
        : "";

    useEffect(() => {
        function onDocDown(e) {
            const inCity = cityWrapRef.current && cityWrapRef.current.contains(e.target);
            if (!inCity) setIsCityOpen(false);

            const inWarehouse = warehouseWrapRef.current && warehouseWrapRef.current.contains(e.target);
            if (!inWarehouse) setIsWarehouseOpen(false);
        }
        document.addEventListener("mousedown", onDocDown);
        return () => document.removeEventListener("mousedown", onDocDown);
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            setWarehouseSearch(warehouseQuery);
        }, 220);

        return () => clearTimeout(timer);
    }, [warehouseQuery]);

    // debounce search cities
    useEffect(() => {
        if (effectiveDeliveryType !== "NP") return;
        if (selectedCity && norm(cityQuery) === norm(selectedCity.name)) {
            return;
        }

        const q = norm(cityQuery);
        if (q.length < 3) {
            setCityOptions([]);
            setIsCityOpen(false);
            setIsCityLoading(false);
            return;
        }

        const reqId = ++cityReqRef.current;
        setIsCityLoading(true);

        const timer = setTimeout(async () => {
            try {
                const cities = await getDeliveryCities(q);
                if (reqId !== cityReqRef.current) return;

                const normalized = (cities || [])
                    .map((c) => ({
                        ref: c.ref || c.cityRef || c.id,
                        name: c.name || c.cityName,
                    }))
                    .filter((c) => c.ref && c.name);

                setCityOptions(normalized);
                setIsCityOpen(true);
            } catch (e) {
                if (isDeliveryUnavailable(e)) {
                    setDeliveryFallback(true);
                    setDeliveryType("MANUAL");
                    setBanner({
                        kind: "warn",
                        text: "Сервіс доставки тимчасово недоступний. Будь ласка, введіть адресу вручну.",
                    });
                } else {
                    setBanner({ kind: "error", text: e.message || "Не вдалося завантажити міста" });
                }
            } finally {
                if (reqId === cityReqRef.current) setIsCityLoading(false);
            }
        }, 380);

        return () => clearTimeout(timer);
    }, [cityQuery, effectiveDeliveryType, selectedCity]);

    useEffect(() => {
        if (effectiveDeliveryType !== "NP") return;
        if (selectedWarehouse && norm(warehouseQuery) === norm(selectedWarehouse.label)) {
            return;
        }
        if (!selectedCity?.ref) {
            setWarehouseResults([]);
            setIsWarehouseOpen(false);
            return;
        }

        const reqId = ++whReqRef.current;
        setIsWhLoading(true);

        const timer = setTimeout(async () => {
            try {
                const list = await getDeliveryWarehouses(selectedCity.ref, {
                    type: servicePointType,
                    q: norm(warehouseSearch),
                });
                if (reqId !== whReqRef.current) return;

                const normalized = (list || [])
                    .map((w) => {
                        const ref = w.ref || w.warehouseRef || w.id;
                        const address = w.address || w.warehouseAddress || w.name || "";
                        const number = norm(w.number);
                        const type = String(w.type || servicePointType || "warehouse").toLowerCase();
                        const label = w.label || (number ? `№${number} — ${address}` : address || "—");

                        return {
                            ref,
                            address,
                            number,
                            label,
                            type,
                            servicePointType: type,
                        };
                    })
                    .filter((w) => w.ref)
                    .slice(0, 50);

                setWarehouseResults(normalized);
                setIsWarehouseOpen(true);
            } catch (e) {
                if (isDeliveryUnavailable(e)) {
                    setDeliveryFallback(true);
                    setDeliveryType("MANUAL");
                    setBanner({
                        kind: "warn",
                        text: "Сервіс доставки тимчасово недоступний. Будь ласка, введіть адресу вручну.",
                    });
                } else {
                    setBanner({ kind: "error", text: e.message || "Не вдалося завантажити точки доставки" });
                }
            } finally {
                if (reqId === whReqRef.current) setIsWhLoading(false);
            }
        }, 280);

        return () => clearTimeout(timer);
    }, [selectedCity?.ref, servicePointType, warehouseSearch, effectiveDeliveryType]);

    function resetWarehouseSelection() {
        whReqRef.current += 1;
        setSelectedWarehouse(null);
        setWarehouseQuery("");
        setWarehouseSearch("");
        setWarehouseResults([]);
        setIsWarehouseOpen(false);
    }

    function selectCity(city) {
        cityReqRef.current += 1;
        setSelectedCity(city);
        setCityQuery(city.name);
        setIsCityOpen(false);
        resetWarehouseSelection();
    }

    function selectWarehouse(point) {
        whReqRef.current += 1;
        setSelectedWarehouse(point);
        setWarehouseQuery(point.label);
        setWarehouseSearch(point.label);
        setIsWarehouseOpen(false);
    }

    function handleServicePointTypeChange(nextType) {
        if (nextType === servicePointType) return;
        setServicePointType(nextType);
        resetWarehouseSelection();
    }

    function handlePhoneChange(nextValue) {
        const digits = digitsOnly(nextValue).slice(0, 12);
        setCustomerPhone(digits);
    }

    const warehousePlaceholder = servicePointType === "postomat"
        ? "Введіть номер поштомата або адресу"
        : "Введіть номер або вулицю";

    const validationMessage = useMemo(() => {
        if (!canCheckout) return "Кошик порожній";

        if (!norm(firstName)) return "Вкажіть ім’я";
        if (!norm(lastName)) return "Вкажіть прізвище";
        if (!norm(customerPhone)) return "Вкажіть телефон";
        if (!isValidUaPhone(customerPhone)) return "Вкажіть коректний номер телефону у форматі 380XXXXXXXXX";

        if (effectiveDeliveryType === "NP") {
            if (!selectedCity?.ref || !selectedCity?.name) return "Оберіть місто";
            if (!selectedWarehouse?.ref || !selectedWarehouse?.address) {
                return servicePointType === "postomat" ? "Оберіть поштомат" : "Оберіть відділення";
            }
        }

        if (effectiveDeliveryType === "MANUAL") {
            if (!norm(manualAddress)) return "Вкажіть адресу";
        }

        return "";
    }, [
        canCheckout,
        firstName,
        lastName,
        customerPhone,
        effectiveDeliveryType,
        selectedCity,
        selectedWarehouse,
        servicePointType,
        manualAddress,
    ]);

    const isValid = validationMessage === "";

    async function onSubmit(e) {
        e.preventDefault();

        if (!isValid) {
            setBanner({ kind: "error", text: validationMessage });
            return;
        }

        setSubmitting(true);
        setBanner({ kind: "", text: "" });

        try {
            const customer = {
                firstName: norm(firstName),
                lastName: norm(lastName),
                name: `${norm(firstName)} ${norm(lastName)}`.trim(),
                phone: norm(customerPhone),
                email: norm(customerEmail),
            };

            const orderItems = items.map((x) => ({ productId: x.productId, qty: Number(x.qty) || 1 }));

            const delivery =
                effectiveDeliveryType === "NP"
                    ? {
                        type: "NP",
                        servicePointType,
                        cityRef: selectedCity.ref,
                        cityName: selectedCity.name,
                        warehouseRef: selectedWarehouse.ref,
                        warehouseAddress: selectedWarehouse.address || selectedWarehouse.label,
                        npCityRef: selectedCity.ref,
                        npCityName: selectedCity.name,
                        npWarehouseRef: selectedWarehouse.ref,
                        npWarehouseAddress: selectedWarehouse.address || selectedWarehouse.label,
                    }
                    : {
                        type: "MANUAL",
                        manualAddress: norm(manualAddress),
                    };

            const payload = { customer, delivery, items: orderItems };
            const res = await postStorefrontOrder(safeSlug, payload, token);
            const orderId = norm(res?.order?.id);

            cart.clearCart?.();
            navigate(`/store/${safeSlug}/checkout?success=1&orderId=${encodeURIComponent(orderId)}`, { replace: true });
        } catch (e2) {
            setBanner({ kind: "error", text: mapOrderError(e2) });
        } finally {
            setSubmitting(false);
        }
    }

    if (success) {
        return (
            <div className="co">
                <div className="co-top">
                    <h1 className="co-title">Замовлення створено</h1>
                </div>

                <div className="co-banner co-bannerOk">
                    Дякуємо! Замовлення прийняте.
                    {successOrderId ? (
                        <div className="co-successRow">
                            Номер: <b>{successOrderId}</b>
                        </div>
                    ) : null}
                </div>

                <div className="co-card">
                    <div className="co-sumRow">
                        <span>Сума (орієнтовно):</span>
                        <b>{formatUah(totalUah)} грн</b>
                    </div>

                    <div className="co-actionsRow">
                        <Link className="co-linkBtn" to={`/store/${safeSlug}`}>
                            Повернутися на вітрину
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="co">
            <div className="co-top">
                <Link className="co-back" to={`/store/${safeSlug}/cart`}>
                    ← Назад у кошик
                </Link>
                <h1 className="co-title">Оформлення замовлення</h1>
            </div>

            {banner.text ? (
                <div className={`co-banner ${banner.kind === "warn" ? "co-bannerWarn" : banner.kind === "ok" ? "co-bannerOk" : "co-bannerError"}`}>
                    {banner.text}
                </div>
            ) : null}

            <form className="co-grid" onSubmit={onSubmit}>
                <div className="co-card">
                    <div className="co-cardTitle">Контакти</div>

                    <div className="co-row2">
                        <label className="co-label">
                            Ім’я *
                            <input className="co-input" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                        </label>

                        <label className="co-label">
                            Прізвище *
                            <input className="co-input" value={lastName} onChange={(e) => setLastName(e.target.value)} />
                        </label>
                    </div>

                    <label className="co-label">
                        Телефон *
                        <input
                            className={`co-input ${phoneError ? "isInvalid" : ""}`}
                            value={customerPhone}
                            onChange={(e) => handlePhoneChange(e.target.value)}
                            inputMode="numeric"
                            placeholder="380XXXXXXXXX"
                            autoComplete="tel"
                        />
                        <div className="co-hint">Формат: 380XXXXXXXXX</div>
                        {phoneError ? <div className="co-fieldError">{phoneError}</div> : null}
                    </label>

                    <label className="co-label">
                        Email (опційно)
                        <input className="co-input" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
                    </label>
                </div>

                <div className="co-card">
                    <div className="co-cardTitle">Доставка</div>

                    <div className="co-radioRow">
                        <label className={`co-radio ${deliveryFallback ? "isDisabled" : ""}`}>
                            <input
                                type="radio"
                                name="deliveryType"
                                checked={effectiveDeliveryType === "NP"}
                                disabled={deliveryFallback}
                                onChange={() => {
                                    if (deliveryFallback) return;
                                    setDeliveryType("NP");
                                    setBanner({ kind: "", text: "" });
                                }}
                            />
                            <span>Нова Пошта</span>
                        </label>

                        <label className="co-radio">
                            <input
                                type="radio"
                                name="deliveryType"
                                checked={effectiveDeliveryType === "MANUAL"}
                                onChange={() => {
                                    setDeliveryType("MANUAL");
                                    setBanner({ kind: "", text: "" });
                                }}
                            />
                            <span>Вказати адресу вручну</span>
                        </label>
                    </div>

                    {effectiveDeliveryType === "NP" ? (
                        <>
                            <div className="co-label">Місто</div>
                            <div className="co-autocomplete" ref={cityWrapRef}>
                                <input
                                    className="co-input"
                                    value={cityQuery}
                                    onChange={(e) => {
                                        setCityQuery(e.target.value);
                                        setSelectedCity(null);
                                        resetWarehouseSelection();
                                    }}
                                    onFocus={() => {
                                        if (cityOptions.length > 0) setIsCityOpen(true);
                                    }}
                                    placeholder="Почніть вводити (мін. 3 символи)"
                                    autoComplete="off"
                                />
                                {isCityLoading ? <div className="co-hint">Пошук...</div> : null}

                                {isCityOpen && cityOptions.length > 0 ? (
                                    <div className="co-dd">
                                        {cityOptions.map((city) => (
                                            <button
                                                key={city.ref}
                                                type="button"
                                                className="co-ddItem"
                                                onMouseDown={(ev) => {
                                                    ev.preventDefault();
                                                    selectCity(city);
                                                }}
                                            >
                                                {city.name}
                                            </button>
                                        ))}
                                    </div>
                                ) : null}
                            </div>

                            <div className="co-label" style={{ marginTop: 12 }}>Тип точки доставки</div>
                            <div className="co-pointTypeRow">
                                <button
                                    type="button"
                                    className={`co-pointTypeBtn ${servicePointType === "warehouse" ? "isActive" : ""}`}
                                    onClick={() => handleServicePointTypeChange("warehouse")}
                                >
                                    Відділення
                                </button>
                                <button
                                    type="button"
                                    className={`co-pointTypeBtn ${servicePointType === "postomat" ? "isActive" : ""}`}
                                    onClick={() => handleServicePointTypeChange("postomat")}
                                >
                                    Поштомат
                                </button>
                            </div>

                            <div className="co-label" style={{ marginTop: 12 }}>
                                {servicePointType === "postomat" ? "Поштомат" : "Відділення"}
                            </div>

                            <div className="co-autocomplete" ref={warehouseWrapRef}>
                                <input
                                    className="co-input"
                                    value={warehouseQuery}
                                    onChange={(e) => {
                                        setWarehouseQuery(e.target.value);
                                        setSelectedWarehouse(null);
                                        if (selectedCity?.ref) setIsWarehouseOpen(true);
                                    }}
                                    onFocus={() => {
                                        if (selectedCity?.ref) setIsWarehouseOpen(true);
                                    }}
                                    placeholder={warehousePlaceholder}
                                    autoComplete="off"
                                    disabled={!selectedCity?.ref || isWhLoading}
                                    title={!selectedCity?.ref ? "Спочатку оберіть місто" : ""}
                                />

                                {isWhLoading ? <div className="co-hint">Завантаження точок доставки...</div> : null}
                                {!isWhLoading && selectedCity?.ref ? (
                                    <div className="co-hint">
                                        {servicePointType === "postomat"
                                            ? "Пошук по номеру поштомата або адресі"
                                            : "Пошук по номеру відділення або вулиці"}
                                    </div>
                                ) : null}

                                {isWarehouseOpen && selectedCity?.ref && !isWhLoading ? (
                                    <div className="co-dd">
                                        {warehouseResults.length > 0 ? (
                                            warehouseResults.map((point) => (
                                                <button
                                                    key={point.ref}
                                                    type="button"
                                                    className="co-ddItem co-ddItemComplex"
                                                    onMouseDown={(ev) => {
                                                        ev.preventDefault();
                                                        selectWarehouse(point);
                                                    }}
                                                >
                                                    <span className="co-ddMain">{point.label}</span>
                                                    <span className="co-ddMeta">{point.type === "postomat" ? "Поштомат" : "Відділення"}</span>
                                                </button>
                                            ))
                                        ) : (
                                            <div className="co-ddEmpty">
                                                Нічого не знайдено. Спробуйте інший номер або частину адреси.
                                            </div>
                                        )}
                                    </div>
                                ) : null}
                            </div>
                        </>
                    ) : (
                        <label className="co-label">
                            Адреса *
                            <textarea
                                className="co-textarea"
                                rows={4}
                                value={manualAddress}
                                onChange={(e) => setManualAddress(e.target.value)}
                                placeholder="Місто, вулиця, будинок, квартира..."
                            />
                        </label>
                    )}
                </div>

                <div className="co-card co-summary">
                    <div className="co-cardTitle">Підсумок</div>

                    <div className="co-sumRow">
                        <span>Товарів:</span>
                        <b>{totalQty}</b>
                    </div>

                    <div className="co-sumRow">
                        <span>Сума:</span>
                        <b>{formatUah(totalUah)} грн</b>
                    </div>

                    <button
                        type="submit"
                        className={`co-btn ${(!canCheckout || !isValid || submitting) ? "isDisabled" : ""}`}
                        disabled={!canCheckout || !isValid || submitting}
                        title={!isValid ? validationMessage : ""}
                    >
                        {submitting ? "Оформлення..." : "Оформити"}
                    </button>
                </div>
            </form>
        </div>
    );
}
