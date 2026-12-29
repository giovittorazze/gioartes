import { useEffect, useState } from "react";
import type { XpToastPayload } from "../services/xpReward";

interface RightXpToastProps {
  toast: XpToastPayload | null;
  onDismiss: () => void;
  durationMs?: number;
}

export function RightXpToast({
  toast,
  onDismiss,
  durationMs = 3600,
}: RightXpToastProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!toast) {
      setVisible(false);
      return;
    }

    const enterTimer = window.setTimeout(() => {
      setVisible(true);
    }, 20);

    const exitTimer = window.setTimeout(() => {
      setVisible(false);
    }, durationMs);

    const clearTimer = window.setTimeout(() => {
      onDismiss();
    }, durationMs + 320);

    return () => {
      window.clearTimeout(enterTimer);
      window.clearTimeout(exitTimer);
      window.clearTimeout(clearTimer);
    };
  }, [toast, durationMs, onDismiss]);

  if (!toast) return null;

  return (
    <div
      className={`right-xp-toast-container ${visible ? "is-visible" : ""}`}
      role="status"
      aria-live="polite"
    >
      <div className="right-xp-bubble">
        <div className="right-xp-bubble-badge">
          {toast.xpGained > 0 ? `+${toast.xpGained}` : toast.xpGained} EXP
        </div>
        <div className="right-xp-bubble-content">
          <strong className="right-xp-bubble-title">{toast.reason}</strong>
          <span className="right-xp-bubble-meta">
            Nível {toast.newLevel} • {toast.newXp} EXP
          </span>
        </div>
        <button
          type="button"
          className="right-xp-bubble-close"
          onClick={() => {
            setVisible(false);
            window.setTimeout(onDismiss, 180);
          }}
          aria-label="Fechar notificação de EXP"
        >
          ×
        </button>
      </div>
    </div>
  );
}
