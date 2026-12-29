import { useState } from "react";
import { createOrderReview } from "../services/reviews";

type OrderReviewModalProps = {
  orderId: string;
  artworkId?: string | number | null;
  artworkTitle: string;
  deliveryMethod?: "retirada" | "envio" | string;
  userId: string;
  authorName: string;
  onClose: () => void;
  onSubmitted: (orderId: string) => void;
};

export default function OrderReviewModal({
  orderId,
  artworkId,
  artworkTitle,
  deliveryMethod,
  userId,
  authorName,
  onClose,
  onSubmitted,
}: OrderReviewModalProps) {
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const activeRating = hoverRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!userId) {
      setErrorMessage("Faça login para enviar sua avaliação.");
      return;
    }

    try {
      setSubmitting(true);

      const result = await createOrderReview({
        orderId,
        artworkId,
        userId,
        authorName,
        rating,
        comment,
        deliveryMethod,
      });

      if (!result.ok) {
        setErrorMessage(result.message || "Erro ao enviar avaliação.");
        return;
      }

      onSubmitted(orderId);
    } catch (err: any) {
      setErrorMessage(err?.message || "Erro ao enviar avaliação.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="shop-modal-backdrop"
      style={{ zIndex: 1200 }}
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="shop-modal-card"
        style={{ maxWidth: 460 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shop-modal-header">
          <h2>Avaliar pedido</h2>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>

        <div className="shipping-address-card">
          <strong>{artworkTitle}</strong>
          <span>Pedido #{orderId} • Compra verificada</span>
        </div>

        <div className="form-field">
          <span>Como foi sua experiência?</span>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
                disabled={submitting}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  fontSize: 28,
                  lineHeight: 1,
                  color: star <= activeRating ? "#eab308" : "#d1d5db",
                  padding: 2,
                }}
                aria-label={`${star} estrela${star > 1 ? "s" : ""}`}
              >
                ★
              </button>
            ))}
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="order-review-comment">
            Conte o que achou da obra e do cuidado no envio/retirada (opcional)
          </label>
          <textarea
            id="order-review-comment"
            rows={4}
            maxLength={600}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            disabled={submitting}
            placeholder="Ex.: As cores ao vivo são lindas e chegou super bem embalado."
          />
          <div style={{ textAlign: "right", fontSize: 11, color: "var(--text-muted)" }}>
            {comment.length}/600
          </div>
        </div>

        {errorMessage && (
          <div className="form-feedback form-feedback-error">{errorMessage}</div>
        )}

        <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
          <button
            type="button"
            className="secondary-back-btn"
            style={{ flex: 1 }}
            onClick={onClose}
            disabled={submitting}
          >
            Cancelar
          </button>

          <button
            type="submit"
            className="cart-checkout-btn"
            style={{ flex: 2 }}
            disabled={submitting}
          >
            {submitting ? "Enviando..." : "Enviar avaliação"}
          </button>
        </div>
      </form>
    </div>
  );
}
