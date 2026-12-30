import { useEffect, useState } from "react";

export const FIRST_VISIT_PROMO_KEY = "gv_first_visit_welcome_promo_seen_v1";
const USER_SESSION_KEY = "gv_db_current_user_v1";

export function markWelcomePromoAsSeen(): void {
  try {
    localStorage.setItem(FIRST_VISIT_PROMO_KEY, "true");
  } catch {
    // Ignora caso o localStorage esteja indisponível
  }
}

function hasStoredUserSession(): boolean {
  try {
    return Boolean(localStorage.getItem(USER_SESSION_KEY)?.trim());
  } catch {
    return false;
  }
}

interface FirstVisitPromoModalProps {
  imageSrc?: string;
  isLoggedIn?: boolean;
  onOpenRegister?: () => void;
}

export function FirstVisitPromoModal({
  imageSrc = "/FAÇA SEU CADASTRO.png",
  isLoggedIn = false,
  onOpenRegister,
}: FirstVisitPromoModalProps) {
  const [isOpen, setIsOpen] = useState(false);

  const userRegisteredOrLoggedIn = Boolean(isLoggedIn) || hasStoredUserSession();

  useEffect(() => {
    if (userRegisteredOrLoggedIn) {
      markWelcomePromoAsSeen();
      setIsOpen(false);
      return;
    }

    try {
      const alreadySeen = localStorage.getItem(FIRST_VISIT_PROMO_KEY);
      if (!alreadySeen) {
        setIsOpen(true);
      }
    } catch {
      setIsOpen(false);
    }
  }, [userRegisteredOrLoggedIn]);

  const handleClose = () => {
    markWelcomePromoAsSeen();
    setIsOpen(false);
  };

  const handleRegisterClick = () => {
    markWelcomePromoAsSeen();
    setIsOpen(false);
    onOpenRegister?.();
  };

  if (!isOpen || userRegisteredOrLoggedIn) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Promoção de cadastro — R$ 100,00 OFF"
      onClick={handleClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        backgroundColor: "rgba(15, 23, 42, 0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "relative",
          maxWidth: "420px",
          width: "100%",
          backgroundColor: "#141416",
          borderRadius: "20px",
          overflow: "hidden",
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.45)",
          border: "1px solid rgba(255, 255, 255, 0.12)",
        }}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Fechar promoção"
          style={{
            position: "absolute",
            top: "10px",
            right: "10px",
            zIndex: 2,
            width: "34px",
            height: "34px",
            borderRadius: "999px",
            border: "none",
            backgroundColor: "rgba(0, 0, 0, 0.65)",
            color: "#ffffff",
            fontSize: "1rem",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          ✕
        </button>

        <img
          src={imageSrc}
          alt="Faça seu cadastro e ganhe R$ 100,00 OFF na primeira compra"
          style={{
            display: "block",
            width: "100%",
            height: "auto",
          }}
        />

        <div
          style={{
            padding: "12px 14px 14px",
            display: "flex",
            gap: "8px",
            justifyContent: "flex-end",
            backgroundColor: "#141416",
          }}
        >
          <button
            type="button"
            onClick={handleClose}
            style={{
              padding: "9px 14px",
              borderRadius: "999px",
              border: "1px solid rgba(255, 255, 255, 0.2)",
              background: "transparent",
              color: "#e2e8f0",
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Agora não
          </button>

          {onOpenRegister && (
            <button
              type="button"
              onClick={handleRegisterClick}
              style={{
                padding: "9px 16px",
                borderRadius: "999px",
                border: "none",
                background: "#eab308",
                color: "#111827",
                fontSize: "0.82rem",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              Fazer cadastro
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
