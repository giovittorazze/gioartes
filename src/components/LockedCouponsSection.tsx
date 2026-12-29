import React, { useMemo, useState } from "react";
import { evaluateCouponsForUser } from "../lib/couponCatalog";

interface LockedCouponsSectionProps {
  friendsCount: number;
  xp?: number;
  level?: number;
  onExploreFriends?: () => void;
}

export const LockedCouponsSection: React.FC<LockedCouponsSectionProps> = ({
  friendsCount,
  xp = 0,
  level,
  onExploreFriends,
}) => {
  const [filter, setFilter] = useState<"all" | "friends" | "level">("all");

  const evaluated = useMemo(
    () => evaluateCouponsForUser({ friendsCount, xp, level }),
    [friendsCount, xp, level]
  );

  const lockedCoupons = useMemo(() => {
    const onlyLocked = evaluated.filter((item) => !item.unlocked);
    if (filter === "all") return onlyLocked;
    return onlyLocked.filter((item) => item.unlockKind === filter);
  }, [evaluated, filter]);

  const totalLocked = evaluated.filter((item) => !item.unlocked).length;
  const unlockedCount = evaluated.length - totalLocked;

  return (
    <section
      aria-label="Cupons bloqueados"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        padding: "16px",
        borderRadius: "16px",
        backgroundColor: "#ffffff",
        border: "1px solid #e2e8f0",
        boxShadow: "0 6px 18px rgba(15, 23, 42, 0.05)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: "1rem",
              fontWeight: 800,
              color: "#0f172a",
            }}
          >
            Cupons bloqueados ({totalLocked})
          </h2>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: "0.78rem",
              color: "#64748b",
            }}
          >
            Você tem <strong>{unlockedCount}</strong>{" "}
            {unlockedCount === 1
              ? "cupom desbloqueado"
              : "cupons desbloqueados"}{" "}
            no site. Veja o que fazer para liberar os demais:
          </p>
        </div>

        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {(
            [
              { id: "all", label: "Todos" },
              { id: "level", label: "Por Nível/EXP" },
              { id: "friends", label: "Por Amigos" },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                style={{
                  padding: "5px 10px",
                  borderRadius: "999px",
                  border: active ? "1px solid #2563eb" : "1px solid #cbd5e1",
                  backgroundColor: active ? "#eff6ff" : "#ffffff",
                  color: active ? "#1d4ed8" : "#475569",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            );
          })}

          {onExploreFriends && (
            <button
              type="button"
              onClick={onExploreFriends}
              style={{
                padding: "5px 10px",
                borderRadius: "999px",
                border: "1px solid #bfdbfe",
                backgroundColor: "#2563eb",
                color: "#ffffff",
                fontSize: "0.72rem",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Conectar com amigos
            </button>
          )}
        </div>
      </div>

      {lockedCoupons.length === 0 ? (
        <div
          style={{
            padding: "14px",
            borderRadius: "12px",
            backgroundColor: "#f0fdf4",
            border: "1px solid #bbf7d0",
            color: "#15803d",
            fontSize: "0.82rem",
            fontWeight: 700,
          }}
        >
          Nenhum cupom bloqueado neste filtro.
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
            gap: "10px",
          }}
        >
          {lockedCoupons.map((coupon) => (
            <div
              key={coupon.id}
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "10px",
                padding: "12px 14px",
                borderRadius: "14px",
                border: "1px solid #e2e8f0",
                backgroundColor: "#f8fafc",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.7rem",
                      fontWeight: 800,
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                      padding: "2px 8px",
                      borderRadius: "999px",
                      backgroundColor:
                        coupon.type === "shipping" ? "#fef3c7" : "#dbeafe",
                      color:
                        coupon.type === "shipping" ? "#92400e" : "#1d4ed8",
                    }}
                  >
                    {coupon.type === "shipping" ? "Frete" : "Desconto"}
                  </span>

                  <span
                    style={{
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      color: "#64748b",
                    }}
                  >
                    🔒 Bloqueado
                  </span>
                </div>

                <div
                  style={{
                    fontSize: "0.88rem",
                    fontWeight: 800,
                    color: "#0f172a",
                  }}
                >
                  {coupon.title}
                </div>

                <p
                  style={{
                    margin: 0,
                    fontSize: "0.75rem",
                    color: "#475569",
                    lineHeight: 1.35,
                  }}
                >
                  {coupon.howToUnlock}
                </p>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color: "#334155",
                  }}
                >
                  <span>{coupon.remainingLabel}</span>
                  <span>{coupon.progressLabel}</span>
                </div>

                <div
                  role="progressbar"
                  aria-valuenow={coupon.progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  style={{
                    width: "100%",
                    height: "8px",
                    borderRadius: "999px",
                    backgroundColor: "#e2e8f0",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${coupon.progressPercent}%`,
                      height: "100%",
                      borderRadius: "999px",
                      backgroundColor: "#2563eb",
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
