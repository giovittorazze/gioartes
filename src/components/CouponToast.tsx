
import { useEffect } from "react";
import type { UserCoupon } from "../types/shop";

interface CouponToastProps {
  coupons: UserCoupon[];
  onDismiss: () => void;
  onOpenCouponsModal?: () => void;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function CouponToast({
  coupons,
  onDismiss,
  onOpenCouponsModal,
}: CouponToastProps) {
  useEffect(() => {
    if (coupons.length === 0) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [coupons, onDismiss]);

  if (coupons.length === 0) return null;

  return (
    <div
      className="coupon-toast-stack"
      role="status"
      aria-live="polite"
      aria-label="Novo cupom conquistado"
      style={{
        position: "fixed",
        right: "20px",
        bottom: "88px",
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        pointerEvents: "none",
      }}
    >
      {coupons.map((coupon) => {
        const isShipping = coupon.type === "shipping";

        return (
          <div
            key={coupon.id}
            className="coupon-gold-toast"
            onClick={() => {
              onDismiss();
              onOpenCouponsModal?.();
            }}
            style={{
              pointerEvents: "auto",
              cursor: onOpenCouponsModal ? "pointer" : "default",
              background:
                "linear-gradient(135deg, #fffbeb 0%, #fef3c7 52%, #fde68a 100%)",
              border: "1.5px solid #d97706",
              boxShadow:
                "0 14px 32px rgba(180, 83, 9, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.9)",
              color: "#451a03",
              borderRadius: "18px",
              padding: "14px 16px",
              width: "320px",
              maxWidth: "calc(100vw - 32px)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "999px",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background:
                      "linear-gradient(135deg, #f59e0b 0%, #b45309 100%)",
                    color: "#fffbeb",
                    fontSize: "1.05rem",
                    fontWeight: 700,
                    flexShrink: 0,
                    boxShadow: "0 4px 10px rgba(180, 83, 9, 0.28)",
                  }}
                >
                  {isShipping ? "🚚" : "✦"}
                </span>

                <div>
                  <span
                    style={{
                      display: "inline-block",
                      fontSize: "0.68rem",
                      fontWeight: 800,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: "#92400e",
                      background: "rgba(251, 191, 36, 0.38)",
                      padding: "2px 8px",
                      borderRadius: "999px",
                      marginBottom: "4px",
                    }}
                  >
                    {isShipping ? "Cupom de Frete" : "Cupom de Desconto"}
                  </span>

                  <div
                    style={{
                      fontSize: "0.95rem",
                      fontWeight: 800,
                      color: "#451a03",
                      lineHeight: 1.25,
                    }}
                  >
                    {coupon.title} • {formatCurrency(coupon.amount)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                aria-label="Fechar aviso de cupom"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss();
                }}
                style={{
                  background: "rgba(146, 64, 14, 0.1)",
                  border: "none",
                  color: "#78350f",
                  borderRadius: "8px",
                  width: "24px",
                  height: "24px",
                  cursor: "pointer",
                  fontWeight: 700,
                  lineHeight: 1,
                  flexShrink: 0,
                }}
              >
                ✕
              </button>
            </div>

            <p
              style={{
                margin: "8px 0 0",
                fontSize: "0.8rem",
                color: "#78350f",
                lineHeight: 1.35,
              }}
            >
              {coupon.description}
            </p>

            {onOpenCouponsModal && (
              <div
                style={{
                  marginTop: "8px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "#92400e",
                }}
              >
                Clique para ver seus cupons →
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}