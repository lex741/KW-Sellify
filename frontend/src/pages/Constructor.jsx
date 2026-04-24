import { useEffect, useMemo, useState } from "react";
import { api } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { t } from "../i18n/t.js";
import "./constructor.css";

const DEFAULT_FOOTER_TEXT = "© 2026 Sellify. Всі права захищено";

const THEME_PRESETS = {
    Classic: {
        colors: {
            background: "#e8eef7",
            text: "#10233f",
            accent: "#2563eb",
            surface: "#ffffff",
        },
        fonts: { base: "system-ui", heading: "system-ui" },
    },
    Dark: {
        colors: {
            background: "#0b1220",
            text: "#e5e7eb",
            accent: "#14b8a6",
            surface: "#111827",
        },
        fonts: { base: "system-ui", heading: "system-ui" },
    },
    Minimal: {
        colors: {
            background: "#eef2f6",
            text: "#1f2937",
            accent: "#64748b",
            surface: "#ffffff",
        },
        fonts: { base: "system-ui", heading: "system-ui" },
    },
    Bright: {
        colors: {
            background: "#fff1e6",
            text: "#1f2937",
            accent: "#ea580c",
            surface: "#ffffff",
        },
        fonts: { base: "system-ui", heading: "system-ui" },
    },
};

const defaultThemeConfig = {
    theme: {
        preset: null,
        colors: {
            background: "#0b1220",
            text: "#e5e7eb",
            accent: "#22c55e",
            surface: "#111827",
        },
        fonts: { base: "system-ui", heading: "system-ui" },
    },
    layout: [
        { type: "banner", enabled: true, props: { title: "Ласкаво просимо", subtitle: "Найкращі пропозиції" } },
        { type: "productGrid", enabled: true, props: { title: t("constructor.productsBlock"), columns: 3 } },
        { type: "footer", enabled: true, props: { text: DEFAULT_FOOTER_TEXT } },
    ],
    content: {
        headline: "Мій магазин",
        subtitle: "Live preview",
        footerText: DEFAULT_FOOTER_TEXT,
        links: [],
    },
};

function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
}

function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
}

function ensureRequiredBlocks(layout, defaults) {
    const out = Array.isArray(layout) ? [...layout] : [];

    for (const def of defaults) {
        if (!out.some((b) => b?.type === def.type)) {
            out.push(deepClone(def));
        }
    }

    return out;
}

function normalizeLayout(layout) {
    if (!Array.isArray(layout) || layout.length === 0) return null;

    return layout
        .filter((b) => b && typeof b === "object" && typeof b.type === "string")
        .map((b) => ({
            ...b,
            enabled: b.enabled === false ? false : true,
            props: isPlainObject(b.props) ? b.props : {},
        }));
}

function normalizeConfig(input) {
    const base = deepClone(defaultThemeConfig);
    const cfg = input && typeof input === "object" ? input : {};

    base.theme = base.theme || {};
    base.theme.preset = cfg.theme?.preset ?? base.theme.preset;
    base.theme.colors = { ...base.theme.colors, ...(cfg.theme?.colors || {}) };
    base.theme.fonts = { ...base.theme.fonts, ...(cfg.theme?.fonts || {}) };

    base.content = { ...base.content, ...(cfg.content || {}) };

    const normalizedIncomingLayout = normalizeLayout(cfg.layout);
    const layoutCandidate = normalizedIncomingLayout ?? deepClone(base.layout);
    const withAll = ensureRequiredBlocks(layoutCandidate, base.layout);

    base.layout = withAll;

    return base;
}

function hexToRgb(hex) {
    const h = String(hex || "").replace("#", "").trim();
    if (h.length === 3) {
        const r = parseInt(h[0] + h[0], 16);
        const g = parseInt(h[1] + h[1], 16);
        const b = parseInt(h[2] + h[2], 16);
        return { r, g, b };
    }
    if (h.length === 6) {
        const r = parseInt(h.slice(0, 2), 16);
        const g = parseInt(h.slice(2, 4), 16);
        const b = parseInt(h.slice(4, 6), 16);
        return { r, g, b };
    }
    return { r: 0, g: 0, b: 0 };
}

function luminance({ r, g, b }) {
    const srgb = [r, g, b]
        .map((v) => v / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

function StorePreview({ config, previewStore }) {
    const vars = useMemo(() => {
        const c = config.theme.colors;
        const f = config.theme.fonts || {};
        const accentRgb = hexToRgb(c.accent);
        const lum = luminance(accentRgb);
        const btnText = lum < 0.45 ? "#fff" : "#000";

        return {
            "--bg": c.background,
            "--text": c.text,
            "--accent": c.accent,
            "--surface": c.surface,
            "--font-base": f.base || "system-ui",
            "--font-heading": f.heading || "system-ui",
            "--btn-text": btnText,
        };
    }, [config]);

    const blocks = (config.layout || []).filter((b) => b?.enabled !== false);

    return (
        <div className="previewRoot" style={vars}>
            <div className="previewFrame">
                <div className="previewHeader">
                    <div className="logoBox">
                        {previewStore?.logoUrl ? (
                            <img alt="logo" src={previewStore.logoUrl} className="logoImg" />
                        ) : (
                            <div className="logoPlaceholder">{t("constructor.logoPlaceholder")}</div>
                        )}
                    </div>

                    <div>
                        <div className="storeName">{previewStore?.name || "Магазин"}</div>
                        <div className="storeDesc">{previewStore?.description || ""}</div>
                    </div>
                </div>

                {blocks.map((block, idx) => {
                    if (block.type === "banner") {
                        return (
                            <div key={`${block.type}-${idx}`} className="card">
                                <h2 className="h">{block.props?.title || config.content.headline || "Заголовок"}</h2>
                                <p className="p">{block.props?.subtitle || config.content.subtitle || "Підзаголовок"}</p>
                                <button className="btn">{t("constructor.previewBtn")}</button>
                            </div>
                        );
                    }

                    if (block.type === "productGrid") {
                        const cols = Number(block.props?.columns || 3);
                        return (
                            <div key={`${block.type}-${idx}`} className="card">
                                <div className="gridTitle">{block.props?.title || t("constructor.productsBlock")}</div>
                                <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
                                    {Array.from({ length: cols * 2 }).map((_, i) => (
                                        <div key={i} className="productCard">
                                            <div className="productImg" />
                                            <div className="productName">
                                                {t("constructor.product")} {i + 1}
                                            </div>
                                            <div className="productPrice">{t("constructor.price")}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    }

                    if (block.type === "footer") {
                        return (
                            <div key={`${block.type}-${idx}`} className="footer">
                                {block.props?.text || config.content.footerText || DEFAULT_FOOTER_TEXT}
                            </div>
                        );
                    }

                    return null;
                })}
            </div>
        </div>
    );
}

export default function Constructor() {
    const { token } = useAuth();

    const [store, setStore] = useState(null);
    const [draft, setDraft] = useState(null);

    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState(null);
    const [err, setErr] = useState(null);

    const [storeName, setStoreName] = useState("");
    const [storeDesc, setStoreDesc] = useState("");
    const [storeLogo, setStoreLogo] = useState("");

    useEffect(() => {
        (async () => {
            try {
                setErr(null);
                const data = await api("/stores/me", { token });
                const s = data.store;

                setStore(s);
                setStoreName(s.name || "");
                setStoreDesc(s.description || "");
                setStoreLogo(s.logoUrl || "");

                const rawCfg = s.themeJson ?? s.themeConfig ?? defaultThemeConfig;
                setDraft(normalizeConfig(rawCfg));
            } catch (e2) {
                setErr(e2.message || "Невідома помилка");
            }
        })();
    }, [token]);

    function setColor(key, value) {
        setDraft((prev) => ({
            ...prev,
            theme: { ...prev.theme, colors: { ...prev.theme.colors, [key]: value } },
        }));
    }

    function applyPreset(presetName) {
        setDraft((prev) => {
            const p = THEME_PRESETS[presetName];
            if (!p) {
                return { ...prev, theme: { ...prev.theme, preset: null } };
            }
            return {
                ...prev,
                theme: {
                    ...prev.theme,
                    preset: presetName,
                    colors: { ...prev.theme.colors, ...p.colors },
                    fonts: { ...prev.theme.fonts, ...(p.fonts || {}) },
                },
            };
        });
    }

    function updateBlockProps(type, patch) {
        setDraft((prev) => ({
            ...prev,
            layout: prev.layout.map((b) => (b.type === type ? { ...b, props: { ...(b.props || {}), ...patch } } : b)),
        }));
    }

    function setBlockEnabled(type, enabled) {
        setDraft((prev) => ({
            ...prev,
            layout: prev.layout.map((b) => (b.type === type ? { ...b, enabled: Boolean(enabled) } : b)),
        }));
    }

    function moveBlock(index, dir) {
        setDraft((prev) => {
            const arr = [...prev.layout];
            const to = index + dir;
            if (to < 0 || to >= arr.length) return prev;
            const tmp = arr[index];
            arr[index] = arr[to];
            arr[to] = tmp;
            return { ...prev, layout: arr };
        });
    }

    async function onSave() {
        try {
            setSaving(true);
            setMsg(null);
            setErr(null);

            await api("/stores/me", {
                method: "PUT",
                token,
                body: {
                    name: storeName,
                    description: storeDesc || null,
                    logoUrl: storeLogo ? storeLogo : null,
                },
            });

            await api("/stores/me/theme", {
                method: "PUT",
                token,
                body: { themeJson: draft },
            });

            setMsg(t("common.saved"));
        } catch (e2) {
            setErr(e2.message || "Невідома помилка");
        } finally {
            setSaving(false);
        }
    }

    if (!draft) return <div>{t("common.loading")}</div>;

    const banner = draft.layout.find((b) => b.type === "banner") || {};
    const grid = draft.layout.find((b) => b.type === "productGrid") || {};
    const footer = draft.layout.find((b) => b.type === "footer") || {};

    const bannerProps = banner.props || {};
    const gridProps = grid.props || {};
    const cols = gridProps.columns || 3;

    const bannerEnabled = banner.enabled !== false;
    const footerEnabled = footer.enabled !== false;

    const presetValue = draft.theme.preset || "";

    const previewStore = {
        name: storeName || store?.name || "Магазин",
        description: storeDesc || store?.description || "",
        logoUrl: storeLogo || store?.logoUrl || "",
    };

    function blockLabel(type) {
        if (type === "banner") return t("constructor.blockBanner");
        if (type === "productGrid") return t("constructor.blockGrid");
        if (type === "footer") return t("constructor.blockFooter");
        return type;
    }

    return (
        <div className="constructorGrid">
            <div className="leftPanel">
                <h2 className="pageTitle">{t("constructor.title")}</h2>

                <div className="section">
                    <div className="sectionTitle">{t("constructor.storeInfo")}</div>

                    <label className="lbl">
                        {t("constructor.name")}
                        <input className="inp" value={storeName} onChange={(e) => setStoreName(e.target.value)} />
                    </label>

                    <label className="lbl">
                        {t("constructor.description")}
                        <textarea className="inp" rows={3} value={storeDesc} onChange={(e) => setStoreDesc(e.target.value)} />
                    </label>

                    <label className="lbl">
                        {t("constructor.logoUrl")}
                        <input className="inp" value={storeLogo} onChange={(e) => setStoreLogo(e.target.value)} />
                    </label>
                </div>

                <div className="section">
                    <div className="sectionTitle">{t("constructor.themeSection")}</div>

                    <label className="lbl">
                        {t("constructor.themePreset")}
                        <select
                            className="inp select"
                            value={presetValue}
                            onChange={(e) => applyPreset(e.target.value)}
                        >
                            <option value="">{t("constructor.presetCustom")}</option>
                            <option value="Classic">{t("constructor.presetClassic")}</option>
                            <option value="Dark">{t("constructor.presetDark")}</option>
                            <option value="Minimal">{t("constructor.presetMinimal")}</option>
                            <option value="Bright">{t("constructor.presetBright")}</option>
                        </select>
                    </label>

                    <div className="sectionSubTitle">{t("constructor.themeColors")}</div>

                    <div className="row">
                        <div>{t("constructor.background")}</div>
                        <input
                            type="color"
                            value={draft.theme.colors.background}
                            onChange={(e) => setColor("background", e.target.value)}
                        />
                    </div>

                    <div className="row">
                        <div>{t("constructor.text")}</div>
                        <input type="color" value={draft.theme.colors.text} onChange={(e) => setColor("text", e.target.value)} />
                    </div>

                    <div className="row">
                        <div>{t("constructor.accent")}</div>
                        <input
                            type="color"
                            value={draft.theme.colors.accent}
                            onChange={(e) => setColor("accent", e.target.value)}
                        />
                    </div>

                    <div className="row">
                        <div>{t("constructor.surface")}</div>
                        <input
                            type="color"
                            value={draft.theme.colors.surface}
                            onChange={(e) => setColor("surface", e.target.value)}
                        />
                    </div>
                </div>

                <div className="section">
                    <div className="sectionTitle">{t("constructor.layout")}</div>

                    <label className="lbl">
                        {t("constructor.bannerTitle")}
                        <input
                            className="inp"
                            value={bannerProps.title || ""}
                            onChange={(e) => updateBlockProps("banner", { title: e.target.value })}
                        />
                    </label>

                    <label className="lbl">
                        {t("constructor.bannerSubtitle")}
                        <input
                            className="inp"
                            value={bannerProps.subtitle || ""}
                            onChange={(e) => updateBlockProps("banner", { subtitle: e.target.value })}
                        />
                    </label>

                    <label className="lbl">
                        {t("constructor.gridColumns")}
                        <input
                            className="inp"
                            type="number"
                            min={2}
                            max={4}
                            value={cols}
                            onChange={(e) => {
                                const n = Number(e.target.value);
                                updateBlockProps("productGrid", { columns: Math.max(2, Math.min(4, n)) });
                            }}
                        />
                    </label>

                    <div className="checkRow">
                        <label className="checkLbl">
                            <input
                                type="checkbox"
                                checked={bannerEnabled}
                                onChange={(e) => setBlockEnabled("banner", e.target.checked)}
                            />
                            {t("constructor.showBanner")}
                        </label>

                        <label className="checkLbl">
                            <input
                                type="checkbox"
                                checked={footerEnabled}
                                onChange={(e) => setBlockEnabled("footer", e.target.checked)}
                            />
                            {t("constructor.showFooter")}
                        </label>
                    </div>

                    <div className="sectionSubTitle">{t("constructor.blocksOrder")}</div>

                    <div className="blockList">
                        {draft.layout.map((b, idx) => (
                            <div className="blockItem" key={`${b.type}-${idx}`}>
                                <div className="blockLeft">
                                    <div className="blockName">{blockLabel(b.type)}</div>
                                    <div className="blockMeta">
                                        {b.enabled === false ? t("constructor.blockHiddenHint") : t("constructor.blockVisibleHint")}
                                    </div>
                                </div>

                                <div className="blockBtns">
                                    <button
                                        className="miniBtn"
                                        type="button"
                                        onClick={() => moveBlock(idx, -1)}
                                        disabled={idx === 0}
                                    >
                                        {t("constructor.up")}
                                    </button>
                                    <button
                                        className="miniBtn"
                                        type="button"
                                        onClick={() => moveBlock(idx, +1)}
                                        disabled={idx === draft.layout.length - 1}
                                    >
                                        {t("constructor.down")}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="section">
                    <div className="sectionTitle">{t("constructor.saveSection")}</div>

                    <div className="consActions">
                        <button className="consSaveBtn" onClick={onSave} disabled={saving}>
                            {saving ? t("common.saving") : t("common.save")}
                        </button>

                        {msg ? <span className="consMsg">{msg}</span> : null}
                        {err ? (
                            <span className="consErr">
                                {t("common.errorPrefix")} {err}
                            </span>
                        ) : null}
                    </div>
                </div>
            </div>

            <div className="rightPanel">
                <div className="previewTitle">{t("constructor.preview")}</div>
                <StorePreview config={draft} previewStore={previewStore} />
            </div>
        </div>
    );
}