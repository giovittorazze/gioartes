import { useEffect, useMemo, useState } from "react";
import type { UserCoupon } from "../types/shop";

interface CouponsModalProps {
  isOpen: boolean;
  coupons: UserCoupon[];
  canClaimInstagramCoupon: boolean;
  claimingInstagramCoupon: boolean;
  userFriendsCount: number;
  userXp: number;
  userLevel: number;
  onClaimInstagramCoupon: () => void | Promise<void>;
  onRequireLogin: () => void;
  onClose: () => void;
}

type StatusTab = "available" | "used" | "locked";
type TypeFilter = "all" | "discount" | "shipping";

interface MilestonePreview {
  id: string;
  type: "discount" | "shipping";
  badgeCategory: string;
  amountLabel: string;
  title: string;
  description: string;
  isBirthday?: boolean;
  currentValue?: number;
  targetValue?: number;
  unitLabel?: string;
}

const FRIEND_MILESTONES: MilestonePreview[] = [
  {
    id: "friends_200_shipping",
    type: "shipping",
    badgeCategory: "Amizades",
    amountLabel: "R$ 25,00",
    title: "Cupom de Frete • 200 Amigos",
    description:
      "Desconto de R$ 25 no frete desbloqueado ao alcançar 200 amigos. Tenha 200 amigos no site (ganha também +700 EXP).",
    currentValue: 0,
    targetValue: 200,
    unitLabel: "amigos",
  },
  {
    id: "friends_300_discount",
    type: "discount",
    badgeCategory: "Amizades",
    amountLabel: "R$ 80,00",
    title: "Cupom de Desconto • 300 Amigos",
    description:
      "Desconto de R$ 80 desbloqueado ao alcançar 300 amigos. Tenha 300 amigos no site (ganha também +1.100 EXP).",
    currentValue: 0,
    targetValue: 300,
    unitLabel: "amigos",
  },
  {
    id: "friends_300_shipping",
    type: "shipping",
    badgeCategory: "Amizades",
    amountLabel: "R$ 30,00",
    title: "Cupom de Frete • 300 Amigos",
    description:
      "Desconto de R$ 30 no frete desbloqueado ao alcançar 300 amigos. Tenha 300 amigos no site (ganha também +1.100 EXP).",
    currentValue: 0,
    targetValue: 300,
    unitLabel: "amigos",
  },
];

const TEMPORARY_COUPON_VALIDITY_DAYS = 30;

function formatMoneyBr(value: number): string {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function isBirthdayCoupon(coupon: UserCoupon): boolean {
  const sourceKey = String(coupon.sourceKey || "").toLowerCase();
  const title = String(coupon.title || "").toLowerCase();
  return sourceKey.startsWith("birthday_") || title.includes("aniversário");
}

function isTemporaryCoupon(coupon: UserCoupon): boolean {
  const sourceKey = String(coupon.sourceKey || "").toLowerCase();
  const title = String(coupon.title || "").toLowerCase();
  const description = String(coupon.description || "").toLowerCase();

  return (
    sourceKey === "welcome_signup" ||
    sourceKey.startsWith("birthday_") ||
    title.includes("boas-vindas") ||
    title.includes("aniversário") ||
    description.includes("30 dias")
  );
}

function getTemporaryCouponExpirationMs(coupon: UserCoupon): number | null {
  const raw = coupon as unknown as {
    expiresAt?: string | null;
    expires_at?: string | null;
    createdAt?: string | null;
    created_at?: string | null;
  };

  const explicitExpiry = raw.expiresAt ?? raw.expires_at;
  if (explicitExpiry) {
    const expMs = new Date(String(explicitExpiry)).getTime();
    if (!Number.isNaN(expMs)) return expMs;
  }

  const createdRaw = raw.createdAt ?? raw.created_at;
  if (!createdRaw) return null;

  const createdMs = new Date(String(createdRaw)).getTime();
  if (Number.isNaN(createdMs)) return null;

  return createdMs + TEMPORARY_COUPON_VALIDITY_DAYS * 24 * 60 * 60 * 1000;
}

function formatRemainingTimeLabel(
  coupon: UserCoupon,
  nowMs: number
): string | null {
  if (!isTemporaryCoupon(coupon)) return null;

  const expiresMs = getTemporaryCouponExpirationMs(coupon);
  if (!expiresMs) return "Validade: 30 dias";

  const diffMs = expiresMs - nowMs;
  if (diffMs <= 0) {
    return "Expirado";
  }

  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0
      ? `Restam ${days}d ${hours}h`
      : `Restam ${days} ${days === 1 ? "dia" : "dias"}`;
  }

  if (hours > 0) {
    return minutes > 0
      ? `Restam ${hours}h ${minutes}min`
      : `Restam ${hours} ${hours === 1 ? "hora" : "horas"}`;
  }

  return `Restam ${Math.max(1, minutes)} min`;
}

export function CouponsModal({
  isOpen,
  coupons,
  canClaimInstagramCoupon,
  claimingInstagramCoupon,
  userFriendsCount,
  onClaimInstagramCoupon,
  onRequireLogin,
  onClose,
}: CouponsModalProps) {
  const [statusTab, setStatusTab] = useState<StatusTab>("available");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  const availableCoupons = useMemo(
    () => coupons.filter((c) => c.status === "available"),
    [coupons]
  );

  const usedCoupons = useMemo(
    () => coupons.filter((c) => c.status === "used"),
    [coupons]
  );

  const hasCurrentYearBirthdayCoupon = useMemo(() => {
    const currentYear = new Date(nowMs).getFullYear();
    const currentYearKey = `birthday_${currentYear}`;
    return coupons.some(
      (c) =>
        String(c.sourceKey || "").toLowerCase() === currentYearKey ||
        (isBirthdayCoupon(c) &&
          c.createdAt &&
          new Date(c.createdAt).getFullYear() === currentYear)
    );
  }, [coupons, nowMs]);

  const lockedMilestones = useMemo(() => {
    const items: MilestonePreview[] = [];

    if (!hasCurrentYearBirthdayCoupon) {
      items.push({
        id: "birthday_annual_discount",
        type: "discount",
        badgeCategory: "Aniversário",
        amountLabel: "R$ 100,00",
        title: "Cupom de Aniversário • R$ 100,00",
        description:
          "Liberado todo ano no dia do seu aniversário (válido por 30 dias após a concessão) para mandalas e desenhos (não se aplica a móbiles).",
        isBirthday: true,
      });
    }

    const unlockedByFriends = FRIEND_MILESTONES.filter(
      (m) => userFriendsCount >= (m.targetValue ?? 0)
    );
    const unlockedIds = new Set(unlockedByFriends.map((m) => m.id));
    for (const m of FRIEND_MILESTONES) {
      if (!unlockedIds.has(m.id)) {
        items.push({
          ...m,
          currentValue: Math.max(0, userFriendsCount),
        });
      }
    }

    return items;
  }, [hasCurrentYearBirthdayCoupon, userFriendsCount]);

  const hasInstagramCoupon = useMemo(
    () => coupons.some((c) => c.sourceKey === "instagram_follow_gioartes"),
    [coupons]
  );

  const filteredCoupons = useMemo(() => {
    const baseList =
      statusTab === "available"
        ? availableCoupons
        : statusTab === "used"
        ? usedCoupons
        : [];

    if (typeFilter === "all") return baseList;
    return baseList.filter((c) => c.type === typeFilter);
  }, [statusTab, typeFilter, availableCoupons, usedCoupons]);

  const filteredLocked = useMemo(() => {
    if (typeFilter === "all") return lockedMilestones;
    return lockedMilestones.filter((m) => m.type === typeFilter);
  }, [lockedMilestones, typeFilter]);

  if (!isOpen) return null;

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Meus Cupons"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "12px",
        backgroundColor: "rgba(15, 23, 42, 0.55)",
      }}
    >
      <div
        className="shop-modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "560px",
          maxHeight: "88vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          borderRadius: "18px",
          backgroundColor: "#ffffff",
        }}
      >
        {/* Cabeçalho fixo */}
        <div
          className="shop-modal-header"
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "12px",
            padding: "18px 20px 12px",
            flexShrink: 0,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: "1.25rem", lineHeight: 1.25 }}>
              Meus Cupons
            </h2>
            <p
              style={{
                margin: "6px 0 0",
                fontSize: "0.86rem",
                color: "#64748b",
                lineHeight: 1.4,
              }}
            >
              Você pode combinar 1 cupom de desconto (mandalas e desenhos) + 1
              cupom de frete por pedido.
            </p>
          </div>

          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar Meus Cupons"
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "999px",
              border: "1px solid #e2e8f0",
              background: "#f8fafc",
              color: "#0f172a",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              cursor: "pointer",
              fontSize: "1rem",
            }}
          >
            ✕
          </button>
        </div>

        {/* Bloco fixo do Instagram + Abas + Filtros */}
        <div
          style={{
            padding: "0 20px 12px",
            borderBottom: "1px solid #e2e8f0",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              backgroundColor: "#fefce8",
              border: "1px solid #fde047",
              borderRadius: "14px",
              padding: "14px",
              marginBottom: "14px",
            }}
          >
            <div
              style={{
                fontWeight: 700,
                fontSize: "0.96rem",
                color: "#1e293b",
              }}
            >
              Cupom Instagram @gioartes.oficial • R$ 60,00
            </div>
            <p
              style={{
                margin: "4px 0 10px",
                fontSize: "0.84rem",
                color: "#475569",
                lineHeight: 1.4,
              }}
            >
              Ao clicar em Abrir Instagram, o cupom único por conta é resgatado
              automaticamente para mandalas e desenhos.
            </p>

            {canClaimInstagramCoupon ? (
              <button
                type="button"
                disabled={claimingInstagramCoupon || hasInstagramCoupon}
                onClick={onClaimInstagramCoupon}
                style={{
                  padding: "8px 14px",
                  borderRadius: "10px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: hasInstagramCoupon ? "#e2e8f0" : "#0f172a",
                  color: hasInstagramCoupon ? "#475569" : "#ffffff",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  cursor:
                    claimingInstagramCoupon || hasInstagramCoupon
                      ? "default"
                      : "pointer",
                }}
              >
                {hasInstagramCoupon
                  ? "Resgatado"
                  : claimingInstagramCoupon
                  ? "Resgatando..."
                  : "Abrir Instagram"}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireLogin}
                style={{
                  padding: "8px 14px",
                  borderRadius: "10px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: "#0f172a",
                  color: "#ffffff",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                Entrar para resgatar
              </button>
            )}
          </div>

          {/* Abas de status */}
          <div
            role="tablist"
            aria-label="Status dos cupons"
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
              marginBottom: "10px",
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={statusTab === "available"}
              onClick={() => setStatusTab("available")}
              style={{
                width: "auto",
                maxWidth: "fit-content",
                flex: "0 0 auto",
                flexShrink: 0,
                whiteSpace: "nowrap",
                padding: "6px 14px",
                borderRadius: "999px",
                border:
                  statusTab === "available"
                    ? "1px solid #0f172a"
                    : "1px solid #cbd5e1",
                backgroundColor:
                  statusTab === "available" ? "#0f172a" : "#f8fafc",
                color: statusTab === "available" ? "#ffffff" : "#334155",
                fontWeight: 600,
                fontSize: "0.82rem",
                lineHeight: 1.2,
                cursor: "pointer",
              }}
            >
              Disponíveis ({availableCoupons.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={statusTab === "used"}
              onClick={() => setStatusTab("used")}
              style={{
                width: "auto",
                maxWidth: "fit-content",
                flex: "0 0 auto",
                flexShrink: 0,
                whiteSpace: "nowrap",
                padding: "6px 14px",
                borderRadius: "999px",
                border:
                  statusTab === "used"
                    ? "1px solid #0f172a"
                    : "1px solid #cbd5e1",
                backgroundColor: statusTab === "used" ? "#0f172a" : "#f8fafc",
                color: statusTab === "used" ? "#ffffff" : "#334155",
                fontWeight: 600,
                fontSize: "0.82rem",
                lineHeight: 1.2,
                cursor: "pointer",
              }}
            >
              Utilizados ({usedCoupons.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={statusTab === "locked"}
              onClick={() => setStatusTab("locked")}
              style={{
                width: "auto",
                maxWidth: "fit-content",
                flex: "0 0 auto",
                flexShrink: 0,
                whiteSpace: "nowrap",
                padding: "6px 14px",
                borderRadius: "999px",
                border:
                  statusTab === "locked"
                    ? "1px solid #0f172a"
                    : "1px solid #cbd5e1",
                backgroundColor:
                  statusTab === "locked" ? "#0f172a" : "#f8fafc",
                color: statusTab === "locked" ? "#ffffff" : "#334155",
                fontWeight: 600,
                fontSize: "0.82rem",
                lineHeight: 1.2,
                cursor: "pointer",
              }}
            >
              Bloqueados ({lockedMilestones.length})
            </button>
          </div>

          {/* Filtros por tipo */}
          <div
            role="group"
            aria-label="Filtrar por tipo de cupom"
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
            }}
          >
            <button
              type="button"
              onClick={() => setTypeFilter("all")}
              style={{
                width: "auto",
                maxWidth: "fit-content",
                flex: "0 0 auto",
                flexShrink: 0,
                whiteSpace: "nowrap",
                padding: "6px 12px",
                borderRadius: "999px",
                border: "1px solid #cbd5e1",
                backgroundColor: typeFilter === "all" ? "#0f172a" : "#f8fafc",
                color: typeFilter === "all" ? "#ffffff" : "#334155",
                fontWeight: 600,
                fontSize: "0.8rem",
                lineHeight: 1.2,
                cursor: "pointer",
              }}
            >
              Todos
            </button>

            <button
              type="button"
              onClick={() => setTypeFilter("discount")}
              style={{
                width: "auto",
                maxWidth: "fit-content",
                flex: "0 0 auto",
                flexShrink: 0,
                whiteSpace: "nowrap",
                padding: "6px 12px",
                borderRadius: "999px",
                border: "1px solid #cbd5e1",
                backgroundColor:
                  typeFilter === "discount" ? "#0f172a" : "#f8fafc",
                color: typeFilter === "discount" ? "#ffffff" : "#334155",
                fontWeight: 600,
                fontSize: "0.8rem",
                lineHeight: 1.2,
                cursor: "pointer",
              }}
            >
              Desconto (Mandalas/Desenhos)
            </button>

            <button
              type="button"
              onClick={() => setTypeFilter("shipping")}
              style={{
                width: "auto",
                maxWidth: "fit-content",
                flex: "0 0 auto",
                flexShrink: 0,
                whiteSpace: "nowrap",
                padding: "6px 12px",
                borderRadius: "999px",
                border: "1px solid #cbd5e1",
                backgroundColor:
                  typeFilter === "shipping" ? "#0f172a" : "#f8fafc",
                color: typeFilter === "shipping" ? "#ffffff" : "#334155",
                fontWeight: 600,
                fontSize: "0.8rem",
                lineHeight: 1.2,
                cursor: "pointer",
              }}
            >
              Frete
            </button>
          </div>
        </div>

        {/* Lista rolável de cupons / bloqueados */}
        <div
          style={{
            padding: "14px 20px 20px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            flex: 1,
          }}
        >
          {statusTab === "locked" ? (
            filteredLocked.length > 0 ? (
              filteredLocked.map((item) => {
                const isBirthdayCard = Boolean(item.isBirthday);
                const hasProgress =
                  typeof item.currentValue === "number" &&
                  typeof item.targetValue === "number" &&
                  item.targetValue > 0 &&
                  Boolean(item.unitLabel);

                const pct = hasProgress
                  ? Math.min(
                      100,
                      Math.round(
                        ((item.currentValue ?? 0) / (item.targetValue ?? 1)) *
                          100
                      )
                    )
                  : 0;
                const remaining = hasProgress
                  ? Math.max(
                      0,
                      (item.targetValue ?? 0) - (item.currentValue ?? 0)
                    )
                  : 0;

                return (
                  <div
                    key={item.id}
                    style={{
                      border: isBirthdayCard
                        ? "1px solid #f59e0b"
                        : "1px solid #e2e8f0",
                      borderRadius: "14px",
                      padding: "14px",
                      background: isBirthdayCard
                        ? "linear-gradient(135deg, #fffbeb 0%, #fdf2f8 100%)"
                        : "#ffffff",
                      boxShadow: isBirthdayCard
                        ? "0 4px 14px rgba(245, 158, 11, 0.12)"
                        : "none",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "10px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          gap: "6px",
                          flexWrap: "wrap",
                          alignItems: "center",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: "999px",
                            backgroundColor:
                              item.type === "shipping" ? "#e0f2fe" : "#fef3c7",
                            color:
                              item.type === "shipping" ? "#0369a1" : "#b45309",
                          }}
                        >
                          {item.type === "shipping" ? "FRETE" : "DESCONTO"}
                        </span>
                        <span
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: "999px",
                            backgroundColor: isBirthdayCard
                              ? "#fce7f3"
                              : "#f1f5f9",
                            color: isBirthdayCard ? "#9d174d" : "#475569",
                          }}
                        >
                          {isBirthdayCard
                            ? `🎂 ${item.badgeCategory}`
                            : item.badgeCategory}
                        </span>
                      </div>

                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div style={{ fontWeight: 700, color: "#0f172a" }}>
                          {item.amountLabel}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "#64748b" }}>
                          🔒 Bloqueado
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        marginTop: "8px",
                        fontWeight: 700,
                        fontSize: "0.98rem",
                        color: "#0f172a",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <span>{item.title}</span>
                    </div>
                    <p
                      style={{
                        margin: "4px 0 0",
                        fontSize: "0.84rem",
                        color: "#475569",
                        lineHeight: 1.4,
                      }}
                    >
                      {item.description}
                    </p>

                    {isBirthdayCard && (
                      <div
                        style={{
                          marginTop: "10px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "8px",
                          flexWrap: "wrap",
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          color: "#9d174d",
                        }}
                      >
                        <span>🎉 Presente anual de aniversário</span>
                        <span>Validade: 30 dias após liberação</span>
                      </div>
                    )}

                    {hasProgress && (
                      <>
                        <div
                          style={{
                            marginTop: "10px",
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: "0.8rem",
                            fontWeight: 600,
                            color: "#1e293b",
                            marginBottom: "6px",
                          }}
                        >
                          <span>
                            Faltam {remaining} {item.unitLabel}
                          </span>
                          <span>
                            {item.currentValue}/{item.targetValue}{" "}
                            {item.unitLabel} ({pct}%)
                          </span>
                        </div>

                        <div
                          style={{
                            height: "6px",
                            borderRadius: "999px",
                            backgroundColor: "#e2e8f0",
                            overflow: "hidden",
                          }}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              height: "100%",
                              backgroundColor: "#2563eb",
                            }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            ) : (
              <p
                style={{
                  color: "#64748b",
                  textAlign: "center",
                  margin: "16px 0",
                }}
              >
                Nenhum cupom bloqueado neste filtro.
              </p>
            )
          ) : filteredCoupons.length > 0 ? (
            filteredCoupons.map((coupon) => {
              const isTemp = isTemporaryCoupon(coupon);
              const isBirthdayItem = isBirthdayCoupon(coupon);
              const remainingLabel = formatRemainingTimeLabel(coupon, nowMs);

              return (
                <div
                  key={coupon.id}
                  style={{
                    border: isBirthdayItem
                      ? "1px solid #f59e0b"
                      : "1px solid #e2e8f0",
                    borderRadius: "14px",
                    padding: "14px",
                    background: isBirthdayItem
                      ? "linear-gradient(135deg, #fffbeb 0%, #fdf2f8 100%)"
                      : "#ffffff",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: "10px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: "6px",
                        flexWrap: "wrap",
                        alignItems: "center",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: "999px",
                          backgroundColor:
                            coupon.type === "shipping" ? "#e0f2fe" : "#dcfce7",
                          color:
                            coupon.type === "shipping" ? "#0369a1" : "#15803d",
                        }}
                      >
                        {coupon.type === "shipping" ? "FRETE" : "DESCONTO"}
                      </span>
                      {isBirthdayItem && (
                        <span
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: "999px",
                            backgroundColor: "#fce7f3",
                            color: "#9d174d",
                          }}
                        >
                          🎂 Aniversário
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-end",
                        gap: "4px",
                        flexShrink: 0,
                      }}
                    >
                      {isTemp && (
                        <span
                          style={{
                            fontSize: "0.7rem",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: "999px",
                            backgroundColor: "#fef3c7",
                            color: "#92400e",
                            border: "1px solid #fde68a",
                          }}
                        >
                          Temporário
                        </span>
                      )}
                      <strong style={{ color: "#0f172a" }}>
                        {formatMoneyBr(coupon.amount)}
                      </strong>
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: "8px",
                      fontWeight: 700,
                      fontSize: "0.98rem",
                      color: "#0f172a",
                    }}
                  >
                    {coupon.title}
                  </div>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: "0.84rem",
                      color: "#475569",
                      lineHeight: 1.4,
                    }}
                  >
                    {coupon.description}
                  </p>

                  {isTemp && remainingLabel && (
                    <div
                      style={{
                        marginTop: "10px",
                        display: "flex",
                        justifyContent: "flex-end",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.78rem",
                          fontWeight: 600,
                          color:
                            remainingLabel === "Expirado"
                              ? "#b91c1c"
                              : "#475569",
                        }}
                      >
                        {remainingLabel}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <p
              style={{
                color: "#64748b",
                textAlign: "center",
                margin: "16px 0",
              }}
            >
              {statusTab === "available"
                ? "Nenhum cupom disponível nesta categoria no momento."
                : "Nenhum cupom utilizado nesta categoria."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
