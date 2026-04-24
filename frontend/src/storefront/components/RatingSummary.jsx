import RatingStars from "./RatingStars.jsx";
import "./RatingSummary.css";

export default function RatingSummary({ avg = 0, count = 0, size = "md" }) {
    const c = Number.isFinite(Number(count)) ? Number(count) : 0;
    const aRaw = Number.isFinite(Number(avg)) ? Number(avg) : 0;
    const a = c > 0 ? Math.max(0, Math.min(5, aRaw)) : 0;
    const avgText = a.toFixed(1);

    const cls = size === "sm" ? "rsm rsm-sm" : size === "lg" ? "rsm rsm-lg" : "rsm rsm-md";
    const muted = c === 0 ? "rsm-muted" : "";

    return (
        <div className={`${cls} ${muted}`.trim()}>
            <RatingStars value={a} size={size} />
            <span className="rsm-text">{avgText} ({c})</span>
        </div>
    );
}