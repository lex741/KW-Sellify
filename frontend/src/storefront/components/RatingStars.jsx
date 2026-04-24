import "./RatingStars.css";

export default function RatingStars({ value = 0, size = "md", title }) {
    const v = Number.isFinite(Number(value)) ? Number(value) : 0;
    const safe = Math.max(0, Math.min(5, v));
    const pct = `${(safe / 5) * 100}%`;

    const cls = size === "sm" ? "rs rs-sm" : size === "lg" ? "rs rs-lg" : "rs rs-md";

    return (
        <span
            className={cls}
            title={title || `${safe.toFixed(1)} / 5`}
            aria-label={title || `${safe.toFixed(1)} / 5`}
        >
            <span className="rs-base">★★★★★</span>
            <span className="rs-fill" style={{ width: pct }}>★★★★★</span>
        </span>
    );
}