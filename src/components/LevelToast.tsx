import React from "react";
import type { AwardXpFeedback } from "../services/levelService";

interface LevelToastProps {
  feedback: AwardXpFeedback | null;
  onClose: () => void;
}

export const LevelToast: React.FC<LevelToastProps> = ({ feedback, onClose }) => {
  if (!feedback || !feedback.awarded) return null;

  return (
    <div className="level-toast" role="status" aria-live="polite">
      <div className="level-toast-content">
        <strong className="level-toast-xp">+{feedback.xpAdded} EXP</strong>
        {feedback.leveledUp && feedback.titleToastText ? (
          <span className="level-toast-title">{feedback.titleToastText}</span>
        ) : (
          <span className="level-toast-sub">
            Total: {feedback.newXp.toLocaleString("pt-BR")} EXP • Nível {feedback.newLevel}
          </span>
        )}
      </div>
      <button
        type="button"
        className="level-toast-close"
        onClick={onClose}
        aria-label="Fechar aviso de experiência"
      >
        ✕
      </button>
    </div>
  );
};
