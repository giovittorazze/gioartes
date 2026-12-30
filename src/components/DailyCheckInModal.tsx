import { useMemo } from "react";
import {
  getNextCheckInPreview,
  type CheckInState,
} from "../services/checkInService";

interface DailyCheckInModalProps {
  isOpen: boolean;
  state: CheckInState | null;
  submitting?: boolean;
  feedbackMessage?: string | null;
  onCheckIn: () => Promise<void> | void;
  onClose: () => void;
}

export function DailyCheckInModal({
  isOpen,
  state,
  submitting = false,
  feedbackMessage = null,
  onCheckIn,
  onClose,
}: DailyCheckInModalProps) {
  const preview = useMemo(() => {
    if (!state) return null;
    return getNextCheckInPreview(state);
  }, [state]);

  if (!isOpen || !state || !preview) return null;

  const weekNumber = preview.nextWeekIndex + 1;
  const seventhDayBonus = 15 + preview.nextWeekIndex * 3;

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Check-in diário"
      onClick={onClose}
    >
      <div
        className="shop-modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: "520px",
          width: "100%",
          borderRadius: "20px",
          padding: "20px 18px",
        }}
      >
        <div className="shop-modal-header" style={{ marginBottom: "12px" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.25rem", color: "#0f172a" }}>
              Check-in Diário
            </h2>
            <p
              style={{
                margin: "3px 0 0",
                fontSize: "0.82rem",
                color: "#64748b",
              }}
            >
              Semana {weekNumber} • Sequência atual:{" "}
              <strong>
                {state.streakDays}{" "}
                {state.streakDays === 1 ? "dia" : "dias"}
              </strong>
            </p>
          </div>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar janela de check-in"
          >
            ✕
          </button>
        </div>

        <div
          style={{
            background: "linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)",
            border: "1.5px solid #f59e0b",
            borderRadius: "14px",
            padding: "10px 12px",
            marginBottom: "14px",
            fontSize: "0.8rem",
            color: "#78350f",
          }}
        >
          <strong>Bônus da Semana {weekNumber}:</strong> no 7º dia consecutivo
          você ganha <strong>+{seventhDayBonus} EXP</strong>. A cada semana
          completa, o prêmio do 7º dia sobe +3 EXP!
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(92px, 1fr))",
            gap: "8px",
            marginBottom: "16px",
          }}
        >
          {preview.days.map((item) => {
            const isClaimed = item.status === "claimed";
            const isToday = item.status === "today";

            return (
              <div
                key={item.day}
                style={{
                  borderRadius: "14px",
                  padding: "10px 8px",
                  textAlign: "center",
                  border: isToday
                    ? "2px solid #2563eb"
                    : item.isSeventhDay
                      ? "1.5px solid #f59e0b"
                      : isClaimed
                        ? "1.5px solid #16a34a"
                        : "1px solid #e2e8f0",
                  background: isToday
                    ? "#eff6ff"
                    : isClaimed
                      ? "#f0fdf4"
                      : item.isSeventhDay
                        ? "#fffbeb"
                        : "#f8fafc",
                }}
              >
                <div
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color: isToday
                      ? "#1d4ed8"
                      : isClaimed
                        ? "#15803d"
                        : "#475569",
                  }}
                >
                  Dia {item.day}
                </div>
                <div
                  style={{
                    marginTop: "4px",
                    fontSize: item.isSeventhDay ? "1rem" : "0.92rem",
                    fontWeight: 800,
                    color: item.isSeventhDay ? "#b45309" : "#0f172a",
                  }}
                >
                  +{item.xp} EXP
                </div>
                <div
                  style={{
                    marginTop: "3px",
                    fontSize: "0.66rem",
                    fontWeight: 700,
                    color: isClaimed
                      ? "#15803d"
                      : isToday
                        ? "#2563eb"
                        : "#64748b",
                  }}
                >
                  {isClaimed ? "✓ Feito" : isToday ? "Hoje" : "Aguardando"}
                </div>
              </div>
            );
          })}
        </div>

        {feedbackMessage && (
          <div
            style={{
              marginBottom: "12px",
              padding: "9px 12px",
              borderRadius: "10px",
              background: "#f0fdf4",
              border: "1px solid #86efac",
              color: "#166534",
              fontSize: "0.82rem",
              fontWeight: 700,
              textAlign: "center",
            }}
          >
            {feedbackMessage}
          </div>
        )}

        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="secondary-back-btn"
            onClick={onClose}
            style={{
              borderRadius: "999px",
              padding: "9px 16px",
              fontSize: "0.82rem",
              fontWeight: 700,
            }}
          >
            Fechar
          </button>

          <button
            type="button"
            className="category-btn active"
            disabled={preview.alreadyCheckedIn || submitting}
            onClick={() => void onCheckIn()}
            style={{
              borderRadius: "999px",
              padding: "9px 18px",
              fontSize: "0.84rem",
              fontWeight: 800,
              opacity: preview.alreadyCheckedIn ? 0.65 : 1,
              cursor: preview.alreadyCheckedIn ? "default" : "pointer",
            }}
          >
            {preview.alreadyCheckedIn
              ? "Check-in concluído hoje"
              : submitting
                ? "Registrando..."
                : `Fazer check-in (+${preview.nextXp} EXP)`}
          </button>
        </div>

        <p
          style={{
            margin: "12px 0 0",
            fontSize: "0.72rem",
            color: "#64748b",
            textAlign: "center",
          }}
        >
          O próximo check-in é liberado automaticamente todos os dias após as
          00:00. Se ficar um dia sem entrar, a sequência retorna ao Dia 1.
        </p>
      </div>
    </div>
  );
}
