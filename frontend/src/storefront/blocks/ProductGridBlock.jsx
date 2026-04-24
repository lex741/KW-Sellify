import { Link, useParams } from "react-router-dom";
import RatingSummary from "../components/RatingSummary.jsx";
import "./ProductGridBlock.css";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";
const ORIGIN = API.replace(/\/api\/?$/, "");

export default function ProductGridBlock({ products, title, columns }) {
    const { slug } = useParams();

    const cols = Number(columns);
    const gridTemplateColumns =
        Number.isFinite(cols) && cols >= 2 && cols <= 4
            ? `repeat(${cols}, minmax(0, 1fr))`
            : "repeat(auto-fill, minmax(220px, 1fr))";

    return (
        <div className="pgb">
            <div className="pgb-title">{title || "Каталог"}</div>

            {products.length === 0 ? (
                <div className="pgb-empty">Немає товарів</div>
            ) : (
                <div className="pgb-grid" style={{ gridTemplateColumns }}>
                    {products.map((p) => (
                        <Link key={p.id} to={`/store/${slug}/product/${p.id}`} className="pgb-card">
                            <div className="pgb-imageWrap">
                                {p.imageUrl ? (
                                    <img className="pgb-image" alt={p.name} src={`${ORIGIN}${p.imageUrl}`} />
                                ) : null}
                            </div>

                            <div className="pgb-name">{p.name}</div>

                            <div className="pgb-priceRow">
                                <span className="pgb-price">{p.price_uah ?? "—"} грн</span>
                            </div>

                            <div className="pgb-ratingRow">
                                <RatingSummary
                                    avg={p.rating_avg ?? 0}
                                    count={p.rating_count ?? 0}
                                    size="sm"
                                />
                            </div>

                            <div className="pgb-original">
                                {p.original_price?.amount} {p.original_price?.currency}
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}