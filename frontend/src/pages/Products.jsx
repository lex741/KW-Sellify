import { useEffect, useMemo, useRef, useState } from "react";
import { api, apiForm, downloadProductsCsv } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { t } from "../i18n/t.js";
import "./Products.css";

const RAW_API = String(import.meta.env.VITE_API_URL || "http://localhost:3000/api").trim();
const BACKEND_ORIGIN = RAW_API.replace(/\/api\/?$/, "").replace(/\/+$/, "");

function formatRating(avg, count) {
    const c = Number(count ?? 0);
    const a = Number(avg ?? 0);
    if (!Number.isFinite(c) || c <= 0) return "—";
    const safeA = Number.isFinite(a) ? a : 0;
    return `${safeA.toFixed(1)} (${c})`;
}

function UploadIcon() {
    return (
        <svg className="prd-fileIcon" viewBox="0 0 24 24" aria-hidden="true">
            <path
                d="M12 16V5m0 0-4 4m4-4 4 4M5 19h14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

export default function Products() {
    const { token } = useAuth();

    // list state
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1, q: "" });
    const [q, setQ] = useState("");

    const [listLoading, setListLoading] = useState(false);
    const [err, setErr] = useState(null);

    // export state
    const [exporting, setExporting] = useState(false);
    const [exportErr, setExportErr] = useState(null);

    // form state
    const [editingId, setEditingId] = useState(null);
    const [name, setName] = useState("");
    const [sku, setSku] = useState("");
    const [description, setDescription] = useState("");
    const [priceAmount, setPriceAmount] = useState("");
    const [currency, setCurrency] = useState("UAH");
    const [stock, setStock] = useState("");
    const [isActive, setIsActive] = useState(true);

    const [formSubmitting, setFormSubmitting] = useState(false);

    // image
    const fileInputRef = useRef(null);
    const previewUrlRef = useRef(null);

    const [imageFile, setImageFile] = useState(null);
    const [imagePreviewUrl, setImagePreviewUrl] = useState(null);
    const [existingImageUrl, setExistingImageUrl] = useState(null);

    // row actions
    const [toggleBusyId, setToggleBusyId] = useState(null);
    const [deleteBusyId, setDeleteBusyId] = useState(null);

    const isEditing = useMemo(() => Boolean(editingId), [editingId]);

    function revokePreviewIfAny() {
        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
            previewUrlRef.current = null;
        }
    }

    function clearFileInput() {
        if (fileInputRef.current) fileInputRef.current.value = "";
    }

    function openFilePicker() {
        fileInputRef.current?.click();
    }

    useEffect(() => {
        return () => {
            revokePreviewIfAny();
        };
    }, []);

    async function load(page = 1, query = q) {
        setListLoading(true);
        setErr(null);
        try {
            const data = await api(`/products?page=${page}&limit=${meta.limit}&q=${encodeURIComponent(query)}`, { token });
            setItems(Array.isArray(data?.items) ? data.items : []);
            setMeta(data?.meta || { page, limit: meta.limit, total: 0, totalPages: 1, q: query });
        } catch (e) {
            setErr(e.message || t("products.loadFailed"));
        } finally {
            setListLoading(false);
        }
    }

    useEffect(() => {
        load(1, "");
    }, []);

    function resetForm() {
        setEditingId(null);
        setName("");
        setSku("");
        setDescription("");
        setPriceAmount("");
        setCurrency("UAH");
        setStock("");
        setIsActive(true);

        setImageFile(null);
        setExistingImageUrl(null);
        revokePreviewIfAny();
        setImagePreviewUrl(null);
        clearFileInput();
    }

    function startCreate() {
        resetForm();
        setCurrency("UAH");
        setIsActive(true);
    }

    function startEdit(p) {
        setErr(null);

        setEditingId(p.id);
        setName(p.name || "");
        setSku(p.sku || "");
        setDescription(p.description || "");
        setPriceAmount(String(p.priceAmount ?? ""));
        setCurrency(p.currency || "UAH");
        setStock(String(p.stock ?? ""));
        setIsActive(p.isActive !== undefined ? Boolean(p.isActive) : true);

        setImageFile(null);
        setExistingImageUrl(p.imageUrl || null);
        revokePreviewIfAny();
        setImagePreviewUrl(null);
        clearFileInput();
    }

    function onPickImage(file) {
        setErr(null);

        setImageFile(file || null);

        revokePreviewIfAny();
        if (file) {
            const url = URL.createObjectURL(file);
            previewUrlRef.current = url;
            setImagePreviewUrl(url);
        } else {
            setImagePreviewUrl(null);
        }
    }

    async function onSubmit(e) {
        e.preventDefault();
        setErr(null);

        const normalizedPrice = String(priceAmount ?? "").trim().replace(",", ".");
        const normalizedStock = String(stock ?? "").trim();

        const priceValue = Number(normalizedPrice);
        const stockValue = normalizedStock === "" ? 0 : Number(normalizedStock);

        if (!name.trim()) return setErr(t("products.errors.nameRequired"));
        if (sku && String(sku).trim().length > 80) return setErr(t("products.errors.skuTooLong"));
        if (!normalizedPrice || !Number.isFinite(priceValue) || priceValue <= 0) {
            return setErr(t("products.errors.pricePositive"));
        }
        if (!Number.isFinite(stockValue) || !Number.isInteger(stockValue) || stockValue < 0) {
            return setErr(t("products.errors.stockNonNegative"));
        }

        if (imageFile) {
            const okType = imageFile.type === "image/png" || imageFile.type === "image/jpeg";
            if (!okType) return setErr(t("products.errors.imageType"));
            if (imageFile.size > 5 * 1024 * 1024) return setErr(t("products.errors.imageSize"));
        }

        const fd = new FormData();
        fd.append("name", name.trim());
        fd.append("description", description ?? "");
        fd.append("sku", String(sku ?? "").trim());
        fd.append("priceAmount", String(priceValue));
        fd.append("currency", currency);
        fd.append("stock", String(stockValue));
        fd.append("isActive", String(Boolean(isActive)));
        if (imageFile) fd.append("image", imageFile);

        setFormSubmitting(true);
        try {
            if (!isEditing) {
                await apiForm("/products", { method: "POST", token, formData: fd });
            } else {
                await apiForm(`/products/${editingId}`, { method: "PUT", token, formData: fd });
            }

            await load(meta.page, q);
            resetForm();
        } catch (e2) {
            setErr(e2.message || t("products.saveFailed"));
        } finally {
            setFormSubmitting(false);
        }
    }

    async function onDelete(id) {
        setErr(null);
        setDeleteBusyId(id);
        try {
            await api(`/products/${id}`, { method: "DELETE", token });
            await load(meta.page, q);
            if (editingId === id) resetForm();
        } catch (e2) {
            setErr(e2.message || t("products.deleteFailed"));
        } finally {
            setDeleteBusyId(null);
        }
    }

    async function onToggleStatus(p) {
        setErr(null);
        setToggleBusyId(p.id);
        try {
            const nextActive = !Boolean(p.isActive);
            const data = await api(`/products/${p.id}/status`, {
                method: "PATCH",
                token,
                body: { isActive: nextActive },
            });

            const updated = data?.product;
            if (updated) {
                setItems((prev) => prev.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)));
                if (editingId === updated.id) setIsActive(Boolean(updated.isActive));
            } else {
                await load(meta.page, q);
            }
        } catch (e2) {
            setErr(e2.message || t("products.toggleFailed"));
        } finally {
            setToggleBusyId(null);
        }
    }

    function onSearch() {
        load(1, q);
    }

    async function onExportCsv() {
        setExportErr(null);
        setExporting(true);
        try {
            await downloadProductsCsv(token);
        } catch {
            setExportErr("Не вдалося експортувати CSV");
        } finally {
            setExporting(false);
        }
    }

    const canPrev = meta.page > 1;
    const canNext = meta.page < (meta.totalPages || 1);

    const effectivePreview =
        imagePreviewUrl || (existingImageUrl ? `${BACKEND_ORIGIN}${existingImageUrl}` : null);

    return (
        <div className="prd">
            <div className="prd-pageHeader">
                <h2 className="prd-title">{t("products.title")}</h2>
                <div className="prd-subtitle">{t("products.subtitle")}</div>
            </div>

            <div className="prd-toolbar">
                <div className="prd-toolbarRight">
                    <input
                        className="ml-input prd-search"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && onSearch()}
                        placeholder={t("products.searchPlaceholder")}
                    />
                    <button className="ml-btn" type="button" onClick={onSearch} disabled={listLoading}>
                        {listLoading ? t("common.loading") : t("products.searchBtn")}
                    </button>
                    <button className="ml-btn ml-btn-primary" type="button" onClick={startCreate}>
                        {t("products.add")}
                    </button>

                    <button className="ml-btn" type="button" onClick={onExportCsv} disabled={exporting}>
                        {exporting ? "Експорт..." : "Експорт CSV"}
                    </button>
                </div>
            </div>

            {exportErr ? (
                <div className="ml-alert ml-alert-error">
                    {t("common.errorPrefix")} {exportErr}
                </div>
            ) : null}

            {err ? (
                <div className="ml-alert ml-alert-error">
                    {t("common.errorPrefix")} {err}
                </div>
            ) : null}

            <div className="ml-card prd-formCard">
                <div className="prd-formHead">
                    <div className="prd-formTitle">
                        {isEditing ? `${t("products.edit")} #${editingId}` : t("products.createTitle")}
                    </div>
                    <div className="prd-formHint">{t("products.formHint")}</div>
                </div>

                <form onSubmit={onSubmit} className="prd-form">
                    <label className="ml-field">
                        <span className="ml-label">{t("products.name")}</span>
                        <input className="ml-input" value={name} onChange={(e) => setName(e.target.value)} />
                    </label>

                    <label className="ml-field">
                        <span className="ml-label">{t("products.sku")}</span>
                        <input
                            className="ml-input"
                            value={sku}
                            onChange={(e) => setSku(e.target.value)}
                            placeholder={t("products.skuPlaceholder")}
                        />
                    </label>

                    <label className="ml-field">
                        <span className="ml-label">{t("products.price")}</span>
                        <input
                            className="ml-input"
                            value={priceAmount}
                            onChange={(e) => setPriceAmount(e.target.value)}
                            inputMode="decimal"
                            placeholder="100.00"
                        />
                    </label>

                    <label className="ml-field">
                        <span className="ml-label">{t("products.currency")}</span>
                        <select className="ml-select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                            <option value="UAH">UAH</option>
                            <option value="USD">USD</option>
                            <option value="EUR">EUR</option>
                        </select>
                    </label>

                    <label className="ml-field">
                        <span className="ml-label">{t("products.stock")}</span>
                        <input
                            className="ml-input"
                            value={stock}
                            onChange={(e) => setStock(e.target.value)}
                            inputMode="numeric"
                            placeholder="0"
                        />
                    </label>

                    <label className="ml-field">
                        <span className="ml-label">{t("products.status")}</span>
                        <select
                            className="ml-select"
                            value={isActive ? "active" : "hidden"}
                            onChange={(e) => setIsActive(e.target.value === "active")}
                        >
                            <option value="active">{t("products.active")}</option>
                            <option value="hidden">{t("products.hidden")}</option>
                        </select>
                    </label>

                    <label className="ml-field prd-wide">
                        <span className="ml-label">{t("products.description")}</span>
                        <textarea
                            className="ml-textarea"
                            rows={4}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder={t("products.descriptionPlaceholder")}
                        />
                    </label>

                    <div className="prd-imageRow prd-wide">
                        <div className="ml-field prd-imageField">
                            <span className="ml-label">{t("products.image")}</span>

                            <input
                                ref={fileInputRef}
                                className="prd-fileInput"
                                type="file"
                                accept="image/png,image/jpeg"
                                onChange={(e) => onPickImage(e.target.files?.[0] || null)}
                            />

                            <button
                                type="button"
                                className="prd-fileTrigger"
                                onClick={openFilePicker}
                            >
                                <UploadIcon />
                                <span>Вибрати фото</span>
                            </button>

                            <div className="prd-fileState">
                                {imageFile?.name ? imageFile.name : "Фото не вибрано"}
                            </div>
                            <div className="ml-note">{t("products.imageHint")}</div>
                        </div>

                        <div className="prd-previewCard">
                            <div className="prd-previewTitle">{t("products.imagePreview")}</div>
                            {effectivePreview ? (
                                <img className="prd-previewImg" alt="preview" src={effectivePreview} />
                            ) : (
                                <div className="prd-previewEmpty">{t("products.imagePreviewEmpty")}</div>
                            )}
                        </div>
                    </div>

                    <div className="prd-actions prd-wide">
                        <button className="ml-btn ml-btn-primary" type="submit" disabled={formSubmitting}>
                            {formSubmitting ? t("common.saving") : t("products.save")}
                        </button>
                        <button className="ml-btn ml-btn-ghost" type="button" onClick={resetForm} disabled={formSubmitting}>
                            {t("products.cancel")}
                        </button>
                    </div>
                </form>
            </div>

            <div className="ml-card">
                <div className="prd-listTitle">{t("products.listTitle")}</div>

                <div className="ml-tableWrap">
                    <table className="ml-table">
                        <thead>
                        <tr>
                            <th>{t("products.imageCol")}</th>
                            <th>{t("products.name")}</th>
                            <th>{t("products.sku")}</th>
                            <th>{t("products.status")}</th>
                            <th>{t("products.price")}</th>
                            <th>{t("products.currency")}</th>
                            <th>{t("products.stock")}</th>
                            <th>{t("products.rating")}</th>
                            <th>{t("products.actions")}</th>
                        </tr>
                        </thead>

                        <tbody>
                        {listLoading ? (
                            Array.from({ length: 6 }).map((_, i) => (
                                <tr key={`sk-${i}`}>
                                    <td><div className="prd-skel prd-skelImg" /></td>
                                    <td><div className="prd-skel prd-skelText" /></td>
                                    <td><div className="prd-skel prd-skelTextSm" /></td>
                                    <td><div className="prd-skel prd-skelBadge" /></td>
                                    <td><div className="prd-skel prd-skelTextSm" /></td>
                                    <td><div className="prd-skel prd-skelTextSm" /></td>
                                    <td><div className="prd-skel prd-skelTextSm" /></td>
                                    <td><div className="prd-skel prd-skelTextSm" /></td>
                                    <td><div className="prd-skel prd-skelActions" /></td>
                                </tr>
                            ))
                        ) : items.length === 0 ? (
                            <tr>
                                <td colSpan={9} className="ml-empty">
                                    {t("products.empty")}
                                </td>
                            </tr>
                        ) : (
                            items.map((p) => {
                                const busy = toggleBusyId === p.id || deleteBusyId === p.id;
                                return (
                                    <tr key={p.id}>
                                        <td className="prd-imgCell">
                                            {p.imageUrl ? (
                                                <img
                                                    alt="img"
                                                    src={`${BACKEND_ORIGIN}${p.imageUrl}`}
                                                    className="prd-img"
                                                />
                                            ) : (
                                                <div className="prd-imgPlaceholder" />
                                            )}
                                        </td>

                                        <td>{p.name}</td>

                                        <td className="prd-skuCell">{p.sku ? p.sku : "—"}</td>

                                        <td>
                                            <span className={`prd-statusBadge ${p.isActive ? "prd-statusActive" : "prd-statusHidden"}`}>
                                                {p.isActive ? t("products.active") : t("products.hidden")}
                                            </span>
                                        </td>

                                        <td>{String(p.priceAmount)}</td>
                                        <td>{p.currency}</td>
                                        <td>{p.stock}</td>

                                        <td className="prd-ratingCell">
                                            {formatRating(p.ratingAvg, p.ratingCount)}
                                        </td>

                                        <td className="prd-rowActions">
                                            <button
                                                className="ml-btn ml-btn-ghost"
                                                type="button"
                                                onClick={() => startEdit(p)}
                                                disabled={busy}
                                            >
                                                {t("products.edit")}
                                            </button>

                                            <button
                                                className="ml-btn"
                                                type="button"
                                                onClick={() => onToggleStatus(p)}
                                                disabled={busy}
                                            >
                                                {toggleBusyId === p.id
                                                    ? t("common.loading")
                                                    : p.isActive
                                                        ? t("products.hide")
                                                        : t("products.publish")}
                                            </button>

                                            <button
                                                className="ml-btn ml-btn-danger"
                                                type="button"
                                                onClick={() => onDelete(p.id)}
                                                disabled={busy}
                                            >
                                                {deleteBusyId === p.id ? t("common.loading") : t("products.delete")}
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                        </tbody>
                    </table>
                </div>

                <div className="prd-paging">
                    <button className="ml-btn" disabled={!canPrev || listLoading} onClick={() => load(meta.page - 1, q)}>
                        {t("products.prev")}
                    </button>

                    <div className="prd-pageInfo">
                        {t("products.page")} {meta.page} / {meta.totalPages || 1} · {t("products.total")} {meta.total}
                    </div>

                    <button className="ml-btn" disabled={!canNext || listLoading} onClick={() => load(meta.page + 1, q)}>
                        {t("products.next")}
                    </button>
                </div>
            </div>
        </div>
    );
}