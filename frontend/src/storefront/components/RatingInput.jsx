import { useState } from "react";
import "./RatingInput.css";

export default function RatingInput({ value = 0, onChange, disabled = false }) {
    const [hover, setHover] = useState(0);
    const active = hover || value || 0;

    return (
        <div className={`ri ${disabled ? "ri-disabled" : ""}`.trim()}>
            <div className="ri-stars" role="radiogroup" aria-label="Оцінка 1..5">
                {[1, 2, 3, 4, 5].map((n) => (
                    <button
                        key={n}
                        type="button"
                        className={`ri-star ${n <= active ? "ri-starActive" : ""}`.trim()}
                        onMouseEnter={() => !disabled && setHover(n)}
                        onMouseLeave={() => !disabled && setHover(0)}
                        onClick={() => !disabled && onChange?.(n)}
                        disabled={disabled}
                        aria-checked={value === n}
                        role="radio"
                    >
                        ★
                    </button>
                ))}
            </div>

            <div className="ri-caption">
                {value ? `${value} / 5` : "Оберіть оцінку"}
            </div>
        </div>
    );
}