export default function BannerBlock({ data }) {
    const title = data?.title ?? "Ласкаво просимо!";
    const subtitle = data?.subtitle ?? "Оберіть товари з каталогу";
    const ctaText = data?.ctaText ?? null;

    return (
        <div
            style={{
                borderRadius: 16,
                padding: 16,
                background: "var(--surface, rgba(0,0,0,0.06))",
                color: "var(--text, #111)",
                boxShadow: "0 10px 30px rgba(0,0,0,0.10)",
                border: "1px solid rgba(255,255,255,0.10)",
            }}
        >
            <h1 style={{ margin: 0, fontFamily: "var(--font-heading, system-ui)" }}>{title}</h1>
            <p style={{ marginTop: 8, opacity: 0.9 }}>{subtitle}</p>

            {ctaText && (
                <button
                    style={{
                        marginTop: 10,
                        border: "none",
                        padding: "10px 14px",
                        borderRadius: 12,
                        background: "var(--accent, var(--primary, #111))",
                        color: "#000",
                        cursor: "pointer",
                        fontWeight: 800,
                    }}
                >
                    {ctaText}
                </button>
            )}
        </div>
    );
}
