import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useCart } from "./cart/CartContext.jsx";
import { useAuth } from "../auth/AuthContext.jsx";
import { getProductReviews, postProductReview } from "../api/client.js";
import RatingSummary from "./components/RatingSummary.jsx";
import RatingStars from "./components/RatingStars.jsx";
import RatingInput from "./components/RatingInput.jsx";
import { t } from "../i18n/t.js";
import "./ProductPage.css";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";
const ORIGIN = API.replace(/\/api\/?$/, "");

export default function ProductPage() {
    const { slug, productId } = useParams();
    const safeSlug = String(slug ?? "").trim();

    const navigate = useNavigate();
    const { addItem } = useCart();
    const { token } = useAuth();

    const [p, setP] = useState(null);
    const [err, setErr] = useState(null);
    const [adding, setAdding] = useState(false);

    const [reviews, setReviews] = useState([]);
    const [reviewsMeta, setReviewsMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
    const [reviewsLoading, setReviewsLoading] = useState(false);
    const [reviewsErr, setReviewsErr] = useState(null);

    const [rating, setRating] = useState(0);
    const [text, setText] = useState("");
    const [submitErr, setSubmitErr] = useState(null);
    const [submitOk, setSubmitOk] = useState(null);
    const [submitting, setSubmitting] = useState(false);

    async function loadProduct() {
        const res = await fetch(`${API}/store/${safeSlug}/products/${productId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        return data.product;
    }

    async function loadReviews(page = 1, { append = false } = {}) {
        setReviewsLoading(true);
        setReviewsErr(null);
        try {
            const data = await getProductReviews(safeSlug, productId, { page, limit: 20 });
            setReviewsMeta(data.meta);
            setReviews((prev) => (append ? [...prev, ...(data.items || [])] : (data.items || [])));
        } catch (e) {
            if (e?.status === 404) setReviewsErr("Не вдалося завантажити відгуки");
            else setReviewsErr(e?.message || "Не вдалося завантажити відгуки");
        } finally {
            setReviewsLoading(false);
        }
    }

    useEffect(() => {
        (async () => {
            setErr(null);
            try {
                const product = await loadProduct();
                setP(product);
                await loadReviews(1, { append: false });
            } catch (e) {
                setErr(e.message);
            }
        })();
    }, [safeSlug, productId]);

    const inStock = useMemo(() => {
        const s = Number(p?.stock ?? 0);
        return Number.isFinite(s) && s > 0;
    }, [p]);

    async function handleAddToCart() {
        if (!p) return;
        if (!inStock) return;

        setAdding(true);

        addItem(
            {
                productId: p.id,
                name: p.name,
                priceUah: p.price_uah ?? 0,
                qty: 1,
            },
            1
        );

        navigate(`/store/${safeSlug}/cart`);
        setAdding(false);
    }

    function formatDateIso(iso) {
        try {
            return new Date(iso).toLocaleDateString("uk-UA", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
            });
        } catch {
            return "";
        }
    }

    async function handleSubmitReview(e) {
        e.preventDefault();
        setSubmitErr(null);
        setSubmitOk(null);

        if (!token) {
            setSubmitErr("Щоб залишити відгук, потрібно увійти як покупець (CUSTOMER).");
            return;
        }

        if (!rating || rating < 1 || rating > 5) {
            setSubmitErr("Оцінка має бути від 1 до 5.");
            return;
        }

        setSubmitting(true);
        try {
            const payload = {
                rating,
                text: String(text || "").trim(),
            };

            await postProductReview(safeSlug, productId, payload, token);

            setRating(0);
            setText("");
            setSubmitOk("Дякуємо! Відгук збережено.");

            const product = await loadProduct();
            setP(product);
            await loadReviews(1, { append: false });
        } catch (e2) {
            if (e2?.status === 401 || e2?.status === 403) {
                setSubmitErr("Щоб залишити відгук, потрібно увійти як покупець (CUSTOMER).");
            } else if (e2?.status === 409) {
                setSubmitErr("Ви вже залишили відгук на цей товар.");
            } else if (e2?.status === 400) {
                setSubmitErr("Некоректні дані. Оцінка має бути 1..5, текст — до 2000 символів.");
            } else if (e2?.status === 404) {
                // UX fix: не показуємо "Not Found"
                setSubmitErr("Сервіс відгуків тимчасово недоступний");
            } else {
                setSubmitErr(e2?.message || "Помилка при відправці відгуку");
            }
        } finally {
            setSubmitting(false);
        }
    }

    if (err) return <div className="pp-error">Помилка: {err}</div>;
    if (!p) return <div>Завантаження...</div>;

    return (
        <div className="pp">
            <Link to={`/store/${safeSlug}`} className="pp-back">
                <span className="pp-backIcon">←</span>
                {t("common.back")}
            </Link>

            <div className="pp-grid">
                <div className="pp-imageCard">
                    {p.imageUrl ? (
                        <img className="pp-image" alt={p.name} src={`${ORIGIN}${p.imageUrl}`} />
                    ) : (
                        <div className="pp-imagePlaceholder" />
                    )}
                </div>

                <div className="pp-infoCard">
                    <div className="pp-titleRow">
                        <h1 className="pp-title">{p.name}</h1>
                        <div className="pp-ratingTop">
                            <RatingSummary avg={p.rating_avg ?? 0} count={p.rating_count ?? 0} size="md" />
                        </div>
                    </div>

                    <div className="pp-priceRow">
                        <div className="pp-price">{p.price_uah ?? "—"} грн</div>
                        <div className="pp-original">
                            {p.original_price?.amount} {p.original_price?.currency}
                        </div>
                    </div>

                    <div className="pp-stockRow">
                        <span className={`pp-stockBadge ${inStock ? "is-ok" : "is-bad"}`}>
                            {inStock ? t("storefront.inStock") : t("storefront.outOfStock")}
                        </span>
                        {Number.isFinite(Number(p.stock)) ? <span className="pp-stockQty">({p.stock})</span> : null}
                    </div>

                    {p.description ? <p className="pp-desc">{p.description}</p> : null}

                    <div className="pp-actions">
                        <button
                            type="button"
                            className="pp-primaryBtn"
                            onClick={handleAddToCart}
                            disabled={adding || !inStock}
                            title={!inStock ? t("storefront.outOfStock") : ""}
                        >
                            {adding ? "Додаю..." : inStock ? "До кошика" : t("storefront.outOfStock")}
                        </button>
                    </div>
                </div>
            </div>

            <div className="pp-reviewsCard">
                <div className="pp-sectionTitle">Відгуки</div>

                <div className="pp-reviewsSummary">
                    <div className="pp-reviewsAvg">
                        <div className="pp-reviewsAvgValue">{Number(p.rating_avg ?? 0).toFixed(1)}</div>
                        <RatingStars value={p.rating_avg ?? 0} size="lg" />
                        <div className="pp-reviewsAvgCount">
                            {Number(p.rating_count ?? 0) > 0 ? `${p.rating_count} відгуків` : "Поки немає відгуків"}
                        </div>
                    </div>

                    {p.rating_histogram && Number(p.rating_count ?? 0) > 0 ? (
                        <div className="pp-hist">
                            {[5, 4, 3, 2, 1].map((k) => {
                                const total = Number(p.rating_count ?? 0) || 0;
                                const cnt = Number(p.rating_histogram?.[String(k)] ?? 0) || 0;
                                const pct = total ? Math.round((cnt / total) * 100) : 0;
                                return (
                                    <div key={k} className="pp-histRow">
                                        <div className="pp-histLabel">{k}</div>
                                        <div className="pp-histBar">
                                            <div className="pp-histFill" style={{ width: `${pct}%` }} />
                                        </div>
                                        <div className="pp-histCount">{cnt}</div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : null}
                </div>

                {reviewsErr ? <div className="pp-reviewsErr">{reviewsErr}</div> : null}

                <div className="pp-reviewList">
                    {reviews.map((r) => (
                        <div key={r.id} className="pp-reviewItem">
                            <div className="pp-reviewHead">
                                <div className="pp-reviewStars">
                                    <RatingStars value={r.rating ?? 0} size="sm" />
                                    <span className="pp-reviewStarsNum">{r.rating} / 5</span>
                                </div>

                                <div className="pp-reviewMeta">
                                    <span className="pp-reviewDate">{formatDateIso(r.createdAt)}</span>
                                    {r.isVerifiedPurchase ? <span className="pp-verified">Підтверджена покупка</span> : null}
                                </div>
                            </div>

                            <div className="pp-reviewText">{r.text ? r.text : "Без коментаря"}</div>
                        </div>
                    ))}

                    {!reviewsLoading && reviews.length === 0 ? <div className="pp-reviewsEmpty">Поки немає відгуків</div> : null}
                    {reviewsLoading ? <div className="pp-reviewsLoading">Завантаження...</div> : null}

                    {!reviewsLoading && reviewsMeta.page < reviewsMeta.totalPages ? (
                        <button
                            type="button"
                            className="pp-moreBtn"
                            onClick={() => loadReviews(reviewsMeta.page + 1, { append: true })}
                        >
                            Показати ще
                        </button>
                    ) : null}
                </div>

                <div className="pp-formTitle">Залишити відгук</div>

                <form className="pp-reviewForm" onSubmit={handleSubmitReview}>
                    <div className="pp-formRow">
                        <label className="pp-formLabel">Оцінка</label>
                        <RatingInput value={rating} onChange={setRating} disabled={submitting} />
                    </div>

                    <div className="pp-formRow">
                        <label className="pp-formLabel">Коментар (опційно)</label>
                        <textarea
                            className="pp-textarea"
                            rows={4}
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder="Що сподобалось / не сподобалось..."
                            disabled={submitting}
                        />
                    </div>

                    {submitErr ? <div className="pp-formErr">{submitErr}</div> : null}
                    {submitOk ? <div className="pp-formOk">{submitOk}</div> : null}

                    <button type="submit" className="pp-submitBtn" disabled={submitting || rating < 1 || rating > 5}>
                        {submitting ? "Відправляю..." : "Надіслати"}
                    </button>
                </form>
            </div>
        </div>
    );
}