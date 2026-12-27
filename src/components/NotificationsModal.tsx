import React, { useEffect, useState } from "react";
import {
  isPushSubscribedOnDevice,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
} from "../services/pushNotifications";

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId?: string | null;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  currentUserId = null,
}) => {
  const [subscribed, setSubscribed] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [checkingState, setCheckingState] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setFeedback(null);
    setCheckingState(true);

    isPushSubscribedOnDevice()
      .then((status) => {
        if (active) setSubscribed(status);
      })
      .finally(() => {
        if (active) setCheckingState(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTogglePush = async () => {
    if (loading) return;
    setLoading(true);
    setFeedback(null);

    try {
      if (subscribed) {
        const res = await unsubscribeDeviceFromPush();
        if (res.ok) {
          setSubscribed(false);
          setFeedback({
            type: "success",
            text: res.message || "Notificações desativadas neste aparelho.",
          });
        } else {
          setFeedback({
            type: "error",
            text: res.message || "Não foi possível desativar as notificações.",
          });
        }
      } else {
        const res = await subscribeDeviceToPush(currentUserId);
        if (res.ok) {
          setSubscribed(true);
          setFeedback({
            type: "success",
            text: res.message || "Notificações ativadas neste aparelho!",
          });
        } else {
          setFeedback({
            type: "error",
            text: res.message || "Não foi possível ativar as notificações.",
          });
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro inesperado ao atualizar notificações.";
      setFeedback({ type: "error", text: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="shop-modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="shop-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="shop-modal-header">
          <h2>Notificações</h2>
          <button type="button" className="shop-modal-close" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <p>
          {subscribed
            ? "As notificações estão ativadas neste aparelho."
            : "Ative as notificações para receber avisos quando novas obras ou novidades forem publicadas."}
        </p>

        {feedback && (
          <div
            className={feedback.type === "error" ? "form-feedback-error" : "form-feedback-success"}
            role="alert"
          >
            {feedback.text}
          </div>
        )}

        <button
          type="button"
          className="primary-submit-btn"
          disabled={loading || checkingState}
          onClick={handleTogglePush}
        >
          {loading
            ? "Aguarde..."
            : subscribed
              ? "Desativar notificações neste aparelho"
              : "Receber notificações no celular / computador"}
        </button>

        <button type="button" className="secondary-btn" onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  );
};
