import { useMemo, useState } from "react";
import {
  INSTAGRAM_FOLLOW_COUPON_AMOUNT,
  INSTAGRAM_FOLLOW_SOURCE_KEY,
} from "../services/couponsService";
import type { UserCoupon } from "../types/shop";

interface CouponsModalProps {
  isOpen: boolean;
  coupons: UserCoupon[];
  canClaimInstagramCoupon: boolean;
  claimingInstagramCoupon?: boolean;
  onClaimInstagramCoupon: () => Promise<void> | void;
  onRequireLogin?: () => void;
  onClose: () => void;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDateBr(isoDate?: string | null): string {
  if (!isoDate) return "";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("pt-BR");
}

export function CouponsModal({
  isOpen,
  coupons,
  canClaimInstagramCoupon,
  claimingInstagramCoupon = false,
  onClaimInstagramCoupon,
  onRequireLogin,
  onClose,
}: CouponsModalProps) {
  const [statusTab, setStatusTab] = useState<"available" | "used">("available");
  const [typeFilter, setTypeFilter] = useState<"all" | "discount" | "shipping">(
    "all"
  );

  const hasInstagramCoupon = useMemo(
    () => coupons.some((c) => c.sourceKey === INSTAGRAM_FOLLOW_SOURCE_KEY),
    [coupons]
  );

  const filteredCoupons = useMemo(() => {
    return coupons.filter((coupon) => {
      if (coupon.status !== statusTab) return false;
      if (typeFilter !== "all" && coupon.type !== typeFilter) return false;
      return true;
    });
  }, [coupons, statusTab, typeFilter]);

  const availableCount = useMemo(
    () => coupons.filter((c) => c.status === "available").length,
    [coupons]
  );

  const usedCount = useMemo(
    () => coupons.filter((c) => c.status === "used").length,
    [coupons]
  );

  if (!isOpen) return null;

  const handleOpenInstagramAndClaim = () => {
    if (hasInstagramCoupon) return;

    if (!canClaimInstagramCoupon) {
      onRequireLogin?.();
      return;
    }

    if (!claimingInstagramCoupon) {
      void onClaimInstagramCoupon();
    }

    window.open(
      "https://instagram.com/gioartes.oficial",
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Meus cupons"
      onClick={onClose}
    >
      <div
        className="shop-modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: "560px", width: "100%" }}
      >
        <div className="shop-modal-header">
          <div>
            <h2>Meus Cupons</h2>
            <p style={{ margin: "2px 0 0", fontSize: "0.82rem", color: "#64748b" }}>
              Você pode combinar 1 cupom de desconto (mandalas e desenhos) + 1
              cupom de frete por pedido.
            </p>
          </div>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar janela de cupons"
          >
            ✕
          </button>
        </div>

        <div
          style={{
            border: "1.5px solid #f59e0b",
            background: "linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)",
            borderRadius: "14px",
            padding: "12px 14px",
            marginBottom: "14px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            <strong style={{ fontSize: "0.92rem", color: "#451a03" }}>
              Cupom Instagram @gioartes.oficial •{" "}
              {formatCurrency(INSTAGRAM_FOLLOW_COUPON_AMOUNT)}
            </strong>
            <span style={{ fontSize: "0.78rem", color: "#78350f" }}>
              Ao clicar em Abrir Instagram, o cupom único por conta é resgatado
              automaticamente para mandalas e desenhos.
            </span>
          </div>

          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            {hasInstagramCoupon ? (
              <button
                type="button"
                disabled
                style={{
                  background: "#e2e8f0",
                  color: "#475569",
                  border: "1px solid #cbd5e1",
                  borderRadius: "999px",
                  padding: "8px 14px",
                  fontSize: "0.82rem",
                  fontWeight: 700,
                  cursor: "default",
                }}
              >
                Resgatado
              </button>
            ) : (
              <button
                type="button"
                className="category-btn active"
                disabled={claimingInstagramCoupon}
                onClick={handleOpenInstagramAndClaim}
              >
                {claimingInstagramCoupon ? "Resgatando..." : "Abrir Instagram"}
              </button>
            )}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "8px",
            marginBottom: "12px",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            className={`category-btn ${statusTab === "available" ? "active" : ""}`}
            onClick={() => setStatusTab("available")}
          >
            Disponíveis ({availableCount})
          </button>
          <button
            type="button"
            className={`category-btn ${statusTab === "used" ? "active" : ""}`}
            onClick={() => setStatusTab("used")}
          >
            Utilizados ({usedCount})
          </button>
        </div>

        <div
          style={{
            display: "flex",
            gap: "6px",
            marginBottom: "14px",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            className={`secondary-back-btn ${typeFilter === "all" ? "active" : ""}`}
            onClick={() => setTypeFilter("all")}
          >
            Todos
          </button>
          <button
            type="button"
            className={`secondary-back-btn ${
              typeFilter === "discount" ? "active" : ""
            }`}
            onClick={() => setTypeFilter("discount")}
          >
            Desconto (Mandalas/Desenhos)
          </button>
          <button
            type="button"
            className={`secondary-back-btn ${
              typeFilter === "shipping" ? "active" : ""
            }`}
            onClick={() => setTypeFilter("shipping")}
          >
            Frete
          </button>
        </div>

        {filteredCoupons.length === 0 ? (
          <div className="cart-empty-state">
            <p>
              {statusTab === "available"
                ? "Nenhum cupom disponível nesse filtro no momento."
                : "Você ainda não utilizou nenhum cupom nesse filtro."}
            </p>
            <span>
              Ganhe cupons ao se cadastrar na loja, seguir no Instagram e
              avançar de nível interagindo no site.
            </span>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              maxHeight: "55vh",
              overflowY: "auto",
              paddingRight: "2px",
            }}
          >
            {filteredCoupons.map((coupon) => {
              const isShipping = coupon.type === "shipping";
              const isAvailable = coupon.status === "available";

              return (
                <div
                  key={coupon.id}
                  style={{
                    border: isAvailable
                      ? "1.5px solid #f59e0b"
                      : "1px solid #e2e8f0",
                    background: isAvailable
                      ? "linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)"
                      : "#f8fafc",
                    borderRadius: "14px",
                    padding: "12px 14px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.7rem",
                          fontWeight: 800,
                          textTransform: "uppercase",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          background: isShipping ? "#e0f2fe" : "#fde68a",
                          color: isShipping ? "#075985" : "#92400e",
                        }}
                      >
                        {isShipping ? "Frete" : "Desconto"}
                      </span>

                      {coupon.firstPurchaseOnly && (
                        <span
                          style={{
                            fontSize: "0.7rem",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: "999px",
                            background: "#ede9fe",
                            color: "#5b21b6",
                          }}
                        >
                          1ª compra
                        </span>
                      )}

                      {coupon.minLevel > 0 && (
                        <span
                          style={{
                            fontSize: "0.7rem",
                            fontWeight: 700,
                            color: "#64748b",
                          }}
                        >
                          Nível {coupon.minLevel}
                        </span>
                      )}
                    </div>

                    <strong style={{ fontSize: "0.95rem", color: "#0f172a" }}>
                      {coupon.title}
                    </strong>

                    <span style={{ fontSize: "0.8rem", color: "#475569" }}>
                      {coupon.description}
                    </span>

                    {!isAvailable && coupon.usedAt && (
                      <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
                        Usado em {formatDateBr(coupon.usedAt)}
                        {coupon.usedOrderId ? ` • Pedido ${coupon.usedOrderId}` : ""}
                      </span>
                    )}
                  </div>

                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div
                      style={{
                        fontSize: "1rem",
                        fontWeight: 800,
                        color: isAvailable ? "#b45309" : "#64748b",
                      }}
                    >
                      {formatCurrency(coupon.amount)}
                    </div>
                    <span
                      style={{
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        color: isAvailable ? "#15803d" : "#64748b",
                      }}
                    >
                      {isAvailable ? "Disponível" : "Utilizado"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
