import { useState } from "react";
import { calculateReviewSummary, type OrderReview } from "../services/reviews";

type ReviewsSectionProps = {
  reviews: OrderReview[];
  title?: string;
  subtitle?: string;
  emptyMessage?: string;
  compact?: boolean;
};

function renderStars(rating: number) {
  const safe = Math.max(1, Math.min(5, Math.round(rating)));
  return "★".repeat(safe) + "☆".repeat(5 - safe);
}

function formatShortDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR");
}

export function ReviewsSection({
  reviews,
  title = "Avaliações de Compras Verificadas",
  subtitle = "Experiências reais de quem adquiriu e recebeu obras do ateliê.",
  emptyMessage = "Ainda não há avaliações publicadas nesta seção.",
  compact = false,
}: ReviewsSectionProps) {
  const [onlyWithComment, setOnlyWithComment] = useState(false);

  const summary = calculateReviewSummary(reviews);
  const filteredReviews = onlyWithComment
    ? reviews.filter((r) => Boolean(r.comment && r.comment.trim()))
    : reviews;

  return (
    <section
      className={`store-reviews-section ${compact ? "compact" : ""}`}
      aria-label={title}
    >
      <div className="store-reviews-header">
        <div>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>

        <div className="store-reviews-summary-pill">
          <span className="store-reviews-stars" aria-hidden="true">
            ★
          </span>
          <strong>
            {summary.total > 0 ? summary.average.toFixed(1) : "—"}
          </strong>
          <span>
            ({summary.total}{" "}
            {summary.total === 1 ? "avaliação" : "avaliações"})
          </span>
        </div>
      </div>

      {reviews.length > 0 && (
        <div className="store-reviews-toolbar">
          <button
            type="button"
            className={`store-reviews-filter-btn ${
              !onlyWithComment ? "active" : ""
            }`}
            onClick={() => setOnlyWithComment(false)}
          >
            Todas ({reviews.length})
          </button>
          <button
            type="button"
            className={`store-reviews-filter-btn ${
              onlyWithComment ? "active" : ""
            }`}
            onClick={() => setOnlyWithComment(true)}
          >
            Com comentário
          </button>
        </div>
      )}

      {filteredReviews.length === 0 ? (
        <div className="store-reviews-empty">{emptyMessage}</div>
      ) : (
        <div className="store-reviews-grid">
          {filteredReviews.map((review) => (
            <article key={review.id} className="store-review-card">
              <div className="store-review-top">
                <div>
                  <strong className="store-review-author">
                    {review.author_name || "Cliente"}
                  </strong>
                  <div className="store-review-meta">
                    {review.verified_purchase && (
                      <span className="verified-purchase-badge">
                        ✓ Compra verificada
                      </span>
                    )}
                    {review.delivery_method && (
                      <span>
                        {review.delivery_method === "envio"
                          ? "Entrega"
                          : "Retirada"}
                      </span>
                    )}
                    {formatShortDate(review.created_at) && (
                      <span>• {formatShortDate(review.created_at)}</span>
                    )}
                  </div>
                </div>

                <span
                  className="store-review-stars"
                  aria-label={`${review.rating} de 5 estrelas`}
                >
                  {renderStars(review.rating)}
                </span>
              </div>

              {review.comment ? (
                <p className="store-review-comment">“{review.comment}”</p>
              ) : (
                <p className="store-review-comment muted">
                  Avaliação registrada com {review.rating}{" "}
                  {review.rating === 1 ? "estrela" : "estrelas"}.
                </p>
              )}

              {review.artist_reply && (
                <div className="store-review-reply">
                  <strong>Resposta de Giovanni Vittorazze:</strong>
                  <p>{review.artist_reply}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default ReviewsSection;
