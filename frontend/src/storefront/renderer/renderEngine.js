export function applyThemeCssVars(themeJson) {
    const colors = themeJson?.theme?.colors || {};
    const fonts = themeJson?.theme?.fonts || {};

    const root = document.documentElement;

    const bg = colors.background ?? colors.bg;
    const text = colors.text;
    const accent = colors.accent ?? colors.primary;
    const surface = colors.surface;

    if (bg) root.style.setProperty("--bg", bg);
    if (text) root.style.setProperty("--text", text);

    if (accent) {
        root.style.setProperty("--primary", accent);
        root.style.setProperty("--accent", accent);
    }

    if (surface) root.style.setProperty("--surface", surface);

    const bodyFont = fonts.base ?? fonts.body;
    if (bodyFont) root.style.setProperty("--font-body", bodyFont);

    if (fonts.heading) root.style.setProperty("--font-heading", fonts.heading);
}

export function getBlocks(themeJson) {
    return Array.isArray(themeJson?.layout) ? themeJson.layout : [];
}
