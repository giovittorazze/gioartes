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
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0, 0, 0, 0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1200,
        padding: 16,
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          background: "#fff",
          borderRadius: 12,
          width: "100%",
          maxWidth: 440,
          padding: 20,
          boxShadow: "0 12px 32px rgba(0,0,0,0.18)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 18 }}>Avaliar pedido</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            style={{
              background: "transparent",
              border: "none",
              fontSize: 20,
              cursor: "pointer",
            }}
            aria-label="Fechar"
          >
            ×
          </button>
        </div>

        <div
          style={{
            background: "#f8f6f2",
            padding: 10,
            borderRadius: 8,
            marginBottom: 14,
            fontSize: 13,
          }}
        >
          <div>
            <strong>{artworkTitle}</strong>
          </div>
          <div style={{ color: "#666", marginTop: 2 }}>
            Pedido #{orderId} • Compra verificada
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 13, marginBottom: 6, fontWeight: 500 }}>
            Como foi sua experiência?
          </div>
          <div style={{ display: "flex", gap: 6 }}>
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
                  padding: 0,
                }}
                aria-label={`${star} estrela${star > 1 ? "s" : ""}`}
              >
                ★
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label
            htmlFor="order-review-comment"
            style={{
              display: "block",
              fontSize: 13,
              marginBottom: 6,
              fontWeight: 500,
            }}
          >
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
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid #ccc",
              resize: "vertical",
              fontFamily: "inherit",
              fontSize: 14,
              boxSizing: "border-box",
            }}
          />
          <div style={{ textAlign: "right", fontSize: 11, color: "#777" }}>
            {comment.length}/600
          </div>
        </div>

        {errorMessage && (
          <div
            style={{
              background: "#fef2f2",
              color: "#b91c1c",
              padding: 10,
              borderRadius: 8,
              marginBottom: 12,
              fontSize: 13,
            }}
          >
            {errorMessage}
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            style={{
              flex: 1,
              padding: "10px 14px",
              borderRadius: 8,
              border: "1px solid #ccc",
              background: "#fff",
              cursor: "pointer",
            }}
          >
            Cancelar
          </button>

          <button
            type="submit"
            disabled={submitting}
            style={{
              flex: 2,
              padding: "10px 14px",
              borderRadius: 8,
              border: "none",
              background: "#166534",
              color: "#fff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {submitting ? "Enviando..." : "Enviar avaliação"}
          </button>
        </div>
      </form>
    </div>
  );
}
