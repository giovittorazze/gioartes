import { useEffect, useMemo, useState } from "react";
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
  userFriendsCount?: number;
  userXp?: number;
  userLevel?: number;
  onClaimInstagramCoupon: () => Promise<void> | void;
  onRequireLogin?: () => void;
  onClose: () => void;
}

interface LockedCouponRequirement {
  id: string;
  type: "discount" | "shipping";
  category: "instagram" | "friends" | "level";
  title: string;
  description: string;
  amount: number;
  howToUnlock: string;
  progressLabel: string;
  remainingLabel: string;
  progressPercent: number;
}

const FRIEND_COUPON_MILESTONES: Array<{
  id: string;
  friendsRequired: number;
  type: "discount" | "shipping";
  amount: number;
  title: string;
  description: string;
  howToUnlock: string;
}> = [
  {
    id: "locked_friends_50_shipping",
    friendsRequired: 50,
    type: "shipping",
    amount: 25,
    title: "Cupom de Frete • 50 Amigos",
    description: "Desconto de R$ 25 no frete desbloqueado ao alcançar 50 amigos.",
    howToUnlock: "Tenha 50 amigos no site (ganha também +110 EXP).",
  },
  {
    id: "locked_friends_100_discount",
    friendsRequired: 100,
    type: "discount",
    amount: 40,
    title: "Cupom de Desconto • 100 Amigos",
    description: "Desconto de R$ 40 desbloqueado ao alcançar 100 amigos.",
    howToUnlock: "Tenha 100 amigos no site (ganha também +250 EXP).",
  },
  {
    id: "locked_friends_150_discount",
    friendsRequired: 150,
    type: "discount",
    amount: 50,
    title: "Cupom de Desconto • 150 Amigos",
    description: "Desconto de R$ 50 desbloqueado ao alcançar 150 amigos.",
    howToUnlock: "Tenha 150 amigos no site (ganha também +380 EXP).",
  },
  {
    id: "locked_friends_150_shipping",
    friendsRequired: 150,
    type: "shipping",
    amount: 25,
    title: "Cupom de Frete • 150 Amigos",
    description: "Desconto de R$ 25 no frete desbloqueado ao alcançar 150 amigos.",
    howToUnlock: "Tenha 150 amigos no site (ganha também +380 EXP).",
  },
  {
    id: "locked_friends_200_discount",
    friendsRequired: 200,
    type: "discount",
    amount: 60,
    title: "Cupom de Desconto • 200 Amigos",
    description: "Desconto de R$ 60 desbloqueado ao alcançar 200 amigos.",
    howToUnlock: "Tenha 200 amigos no site (ganha também +700 EXP).",
  },
  {
    id: "locked_friends_200_shipping",
    friendsRequired: 200,
    type: "shipping",
    amount: 25,
    title: "Cupom de Frete • 200 Amigos",
    description: "Desconto de R$ 25 no frete desbloqueado ao alcançar 200 amigos.",
    howToUnlock: "Tenha 200 amigos no site (ganha também +700 EXP).",
  },
  {
    id: "locked_friends_300_discount",
    friendsRequired: 300,
    type: "discount",
    amount: 80,
    title: "Cupom de Desconto • 300 Amigos",
    description: "Desconto de R$ 80 desbloqueado ao alcançar 300 amigos.",
    howToUnlock: "Tenha 300 amigos no site (ganha também +1.100 EXP).",
  },
  {
    id: "locked_friends_300_shipping",
    friendsRequired: 300,
    type: "shipping",
    amount: 30,
    title: "Cupom de Frete • 300 Amigos",
    description: "Desconto de R$ 30 no frete desbloqueado ao alcançar 300 amigos.",
    howToUnlock: "Tenha 300 amigos no site (ganha também +1.100 EXP).",
  },
];

const LEVEL_COUPON_MILESTONES: Array<{
  id: string;
  levelRequired: number;
  type: "discount" | "shipping";
  amount: number;
  title: string;
  description: string;
  howToUnlock: string;
}> = [
  {
    id: "locked_level_1_discount",
    levelRequired: 1,
    type: "discount",
    amount: 60,
    title: "Cupom Nível 1 • R$ 60,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 1.",
  },
  {
    id: "locked_level_2_discount",
    levelRequired: 2,
    type: "discount",
    amount: 60,
    title: "Cupom Nível 2 • R$ 60,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 2.",
  },
  {
    id: "locked_level_2_shipping",
    levelRequired: 2,
    type: "shipping",
    amount: 20,
    title: "Cupom Frete Nível 2 • R$ 20,00",
    description: "Válido no frete de qualquer compra.",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 2.",
  },
  {
    id: "locked_level_3_discount",
    levelRequired: 3,
    type: "discount",
    amount: 80,
    title: "Cupom Nível 3 • R$ 80,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 3.",
  },
  {
    id: "locked_level_4_discount",
    levelRequired: 4,
    type: "discount",
    amount: 60,
    title: "Cupom Nível 4 • R$ 60,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 4.",
  },
  {
    id: "locked_level_4_shipping",
    levelRequired: 4,
    type: "shipping",
    amount: 20,
    title: "Cupom Frete Nível 4 • R$ 20,00",
    description: "Válido no frete de qualquer compra.",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 4.",
  },
  {
    id: "locked_level_5_discount",
    levelRequired: 5,
    type: "discount",
    amount: 100,
    title: "Cupom Nível 5 • R$ 100,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 5.",
  },
  {
    id: "locked_level_6_discount",
    levelRequired: 6,
    type: "discount",
    amount: 80,
    title: "Cupom Nível 6 • R$ 80,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 6.",
  },
  {
    id: "locked_level_6_shipping",
    levelRequired: 6,
    type: "shipping",
    amount: 20,
    title: "Cupom Frete Nível 6 • R$ 20,00",
    description: "Válido no frete de qualquer compra.",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 6.",
  },
  {
    id: "locked_level_7_discount",
    levelRequired: 7,
    type: "discount",
    amount: 100,
    title: "Cupom Nível 7 • R$ 100,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 7.",
  },
  {
    id: "locked_level_7_shipping",
    levelRequired: 7,
    type: "shipping",
    amount: 25,
    title: "Cupom Frete Nível 7 • R$ 25,00",
    description: "Válido no frete de qualquer compra.",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 7.",
  },
  {
    id: "locked_level_8_discount",
    levelRequired: 8,
    type: "discount",
    amount: 125,
    title: "Cupom Nível 8 • R$ 125,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 8.",
  },
  {
    id: "locked_level_9_discount",
    levelRequired: 9,
    type: "discount",
    amount: 110,
    title: "Cupom Nível 9 • R$ 110,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 9.",
  },
  {
    id: "locked_level_9_shipping",
    levelRequired: 9,
    type: "shipping",
    amount: 25,
    title: "Cupom Frete Nível 9 • R$ 25,00",
    description: "Válido no frete de qualquer compra.",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 9.",
  },
  {
    id: "locked_level_10_discount",
    levelRequired: 10,
    type: "discount",
    amount: 135,
    title: "Cupom Nível 10 • R$ 135,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 10.",
  },
  {
    id: "locked_level_11_discount",
    levelRequired: 11,
    type: "discount",
    amount: 150,
    title: "Cupom Nível 11 • R$ 150,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 11.",
  },
  {
    id: "locked_level_12_discount",
    levelRequired: 12,
    type: "discount",
    amount: 140,
    title: "Cupom Nível 12 • R$ 140,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 12.",
  },
  {
    id: "locked_level_12_shipping",
    levelRequired: 12,
    type: "shipping",
    amount: 25,
    title: "Cupom Frete Nível 12 • R$ 25,00",
    description: "Válido no frete de qualquer compra.",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 12.",
  },
  {
    id: "locked_level_13_discount",
    levelRequired: 13,
    type: "discount",
    amount: 150,
    title: "Cupom Nível 13 • R$ 150,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 13.",
  },
  {
    id: "locked_level_13_shipping",
    levelRequired: 13,
    type: "shipping",
    amount: 25,
    title: "Cupom Frete Nível 13 • R$ 25,00",
    description: "Válido no frete de qualquer compra.",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 13.",
  },
  {
    id: "locked_level_14_discount",
    levelRequired: 14,
    type: "discount",
    amount: 160,
    title: "Cupom Nível 14 • R$ 160,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 14.",
  },
  {
    id: "locked_level_14_shipping",
    levelRequired: 14,
    type: "shipping",
    amount: 25,
    title: "Cupom Frete Nível 14 • R$ 25,00",
    description: "Válido no frete de qualquer compra.",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 14.",
  },
  {
    id: "locked_level_15_discount",
    levelRequired: 15,
    type: "discount",
    amount: 200,
    title: "Cupom Especial Nível 15 • R$ 200,00",
    description: "Válido para mandalas e desenhos (não se aplica a móbiles).",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 15.",
  },
  {
    id: "locked_level_15_shipping",
    levelRequired: 15,
    type: "shipping",
    amount: 30,
    title: "Cupom Frete Nível 15 • R$ 30,00",
    description: "Válido no frete de qualquer compra.",
    howToUnlock: "Acumule EXP no site até alcançar o Nível 15.",
  },
];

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

function estimateLevelFromXp(xp: number): number {
  const safeXp = Math.max(0, Number(xp || 0));
  return Math.min(15, Math.max(0, Math.floor(safeXp / 1000)));
}

function useIsMobileScreen(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(max-width: 640px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(max-width: 640px)");
    const update = () => setIsMobile(mq.matches);
    update();

    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  return isMobile;
}

export function CouponsModal({
  isOpen,
  coupons,
  canClaimInstagramCoupon,
  claimingInstagramCoupon = false,
  userFriendsCount = 0,
  userXp = 0,
  userLevel,
  onClaimInstagramCoupon,
  onRequireLogin,
  onClose,
}: CouponsModalProps) {
  const isMobile = useIsMobileScreen();
  const [statusTab, setStatusTab] = useState<"available" | "used" | "locked">(
    "available"
  );
  const [typeFilter, setTypeFilter] = useState<"all" | "discount" | "shipping">(
    "all"
  );

  const couponFilterBtnStyle = useMemo(
    () =>
      ({
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        height: isMobile ? "26px" : "30px",
        padding: isMobile ? "0 8px" : "0 12px",
        fontSize: isMobile ? "0.66rem" : "0.75rem",
        fontWeight: 700,
        lineHeight: 1,
        borderRadius: "999px",
        whiteSpace: "nowrap" as const,
        flexShrink: 0,
      }) as const,
    [isMobile]
  );

  const hasInstagramCoupon = useMemo(
    () => coupons.some((c) => c.sourceKey === INSTAGRAM_FOLLOW_SOURCE_KEY),
    [coupons]
  );

  const effectiveLevel = useMemo(() => {
    if (typeof userLevel === "number" && !Number.isNaN(userLevel)) {
      return userLevel;
    }
    const maxCouponLevel = coupons.reduce(
      (max, c) => Math.max(max, Number(c.minLevel || 0)),
      0
    );
    return Math.max(estimateLevelFromXp(userXp), maxCouponLevel);
  }, [userLevel, userXp, coupons]);

  const lockedCoupons = useMemo<LockedCouponRequirement[]>(() => {
    const safeFriends = Math.max(0, Number(userFriendsCount || 0));
    const list: LockedCouponRequirement[] = [];

    if (!hasInstagramCoupon) {
      list.push({
        id: "locked_instagram_follow",
        type: "discount",
        category: "instagram",
        title: "Cupom Instagram @gioartes.oficial • R$ 60,00",
        description:
          "1 cupom por conta ao seguir @gioartes.oficial no Instagram. Válido para mandalas e desenhos (não se aplica a móbiles).",
        amount: INSTAGRAM_FOLLOW_COUPON_AMOUNT,
        howToUnlock:
          "Clique em 'Abrir Instagram' no card acima e resgate o cupom na sua conta.",
        progressLabel: "0/1 resgate (0%)",
        remainingLabel: "1 resgate pendente",
        progressPercent: 0,
      });
    }

    for (const milestone of FRIEND_COUPON_MILESTONES) {
      const alreadyOwned = coupons.some((c) => {
        const sameTypeAndAmount =
          c.type === milestone.type && Number(c.amount) === milestone.amount;
        const mentionsMilestone =
          String(c.title || "")
            .toLowerCase()
            .includes(`${milestone.friendsRequired} amigos`) ||
          String(c.description || "")
            .toLowerCase()
            .includes(`${milestone.friendsRequired} amigos`);
        return sameTypeAndAmount && mentionsMilestone;
      });

      if (!alreadyOwned) {
        const remaining = Math.max(0, milestone.friendsRequired - safeFriends);
        const pct = Math.min(
          100,
          Math.max(0, Math.round((safeFriends / milestone.friendsRequired) * 100))
        );
        list.push({
          id: milestone.id,
          type: milestone.type,
          category: "friends",
          title: milestone.title,
          description: milestone.description,
          amount: milestone.amount,
          howToUnlock: milestone.howToUnlock,
          progressLabel: `${safeFriends}/${milestone.friendsRequired} amigos (${pct}%)`,
          remainingLabel:
            remaining === 0
              ? "Meta atingida"
              : `Faltam ${remaining} ${remaining === 1 ? "amigo" : "amigos"}`,
          progressPercent: pct,
        });
      }
    }

    for (const milestone of LEVEL_COUPON_MILESTONES) {
      const alreadyOwned = coupons.some((c) => {
        const sameTypeAndAmount =
          c.type === milestone.type && Number(c.amount) === milestone.amount;
        const mentionsLevel =
          Number(c.minLevel || 0) === milestone.levelRequired ||
          String(c.title || "")
            .toLowerCase()
            .includes(`nível ${milestone.levelRequired}`);
        return sameTypeAndAmount && mentionsLevel;
      });

      if (!alreadyOwned) {
        const remainingLevels = Math.max(
          0,
          milestone.levelRequired - effectiveLevel
        );
        const pct = Math.min(
          100,
          Math.max(0, Math.round((effectiveLevel / milestone.levelRequired) * 100))
        );
        list.push({
          id: milestone.id,
          type: milestone.type,
          category: "level",
          title: milestone.title,
          description: milestone.description,
          amount: milestone.amount,
          howToUnlock: milestone.howToUnlock,
          progressLabel: `Nível ${effectiveLevel}/${milestone.levelRequired} (${pct}%)`,
          remainingLabel:
            remainingLevels === 0
              ? "Nível atingido"
              : `Faltam ${remainingLevels} ${
                  remainingLevels === 1 ? "nível" : "níveis"
                } de EXP`,
          progressPercent: pct,
        });
      }
    }

    return list;
  }, [coupons, hasInstagramCoupon, userFriendsCount, effectiveLevel]);

  const filteredCoupons = useMemo(() => {
    if (statusTab === "locked") return [];
    return coupons.filter((coupon) => {
      if (coupon.status !== statusTab) return false;
      if (typeFilter !== "all" && coupon.type !== typeFilter) return false;
      return true;
    });
  }, [coupons, statusTab, typeFilter]);

  const filteredLockedCoupons = useMemo(() => {
    if (typeFilter === "all") return lockedCoupons;
    return lockedCoupons.filter((item) => item.type === typeFilter);
  }, [lockedCoupons, typeFilter]);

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
        className="shop-modal-card coupons-modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: "560px",
          width: "100%",
          padding: isMobile ? "14px 12px" : undefined,
        }}
      >
        <div className="shop-modal-header">
          <div>
            <h2>Meus Cupons</h2>
            <p
              style={{
                margin: "2px 0 0",
                fontSize: isMobile ? "0.74rem" : "0.82rem",
                color: "#64748b",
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
            padding: isMobile ? "10px 12px" : "12px 14px",
            marginBottom: "12px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            <strong
              style={{
                fontSize: isMobile ? "0.84rem" : "0.92rem",
                color: "#451a03",
              }}
            >
              Cupom Instagram @gioartes.oficial •{" "}
              {formatCurrency(INSTAGRAM_FOLLOW_COUPON_AMOUNT)}
            </strong>
            <span
              style={{
                fontSize: isMobile ? "0.72rem" : "0.78rem",
                color: "#78350f",
              }}
            >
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
                  padding: isMobile ? "6px 12px" : "8px 14px",
                  fontSize: isMobile ? "0.74rem" : "0.82rem",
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
            gap: isMobile ? "5px" : "8px",
            marginBottom: "10px",
            flexWrap: "nowrap",
            overflowX: "auto",
            paddingBottom: "2px",
          }}
        >
          <button
            type="button"
            className={`category-btn ${statusTab === "available" ? "active" : ""}`}
            style={couponFilterBtnStyle}
            onClick={() => setStatusTab("available")}
          >
            Disponíveis ({availableCount})
          </button>
          <button
            type="button"
            className={`category-btn ${statusTab === "used" ? "active" : ""}`}
            style={couponFilterBtnStyle}
            onClick={() => setStatusTab("used")}
          >
            Utilizados ({usedCount})
          </button>
          <button
            type="button"
            className={`category-btn ${statusTab === "locked" ? "active" : ""}`}
            style={couponFilterBtnStyle}
            onClick={() => setStatusTab("locked")}
          >
            Bloqueados ({lockedCoupons.length})
          </button>
        </div>

        <div
          style={{
            display: "flex",
            gap: isMobile ? "5px" : "8px",
            marginBottom: "14px",
            flexWrap: "nowrap",
            overflowX: "auto",
            paddingBottom: "2px",
          }}
        >
          <button
            type="button"
            className={`secondary-back-btn ${typeFilter === "all" ? "active" : ""}`}
            style={couponFilterBtnStyle}
            onClick={() => setTypeFilter("all")}
          >
            Todos
          </button>
          <button
            type="button"
            className={`secondary-back-btn ${
              typeFilter === "discount" ? "active" : ""
            }`}
            style={couponFilterBtnStyle}
            onClick={() => setTypeFilter("discount")}
          >
            {isMobile ? "Desconto" : "Desconto (Mandalas/Desenhos)"}
          </button>
          <button
            type="button"
            className={`secondary-back-btn ${
              typeFilter === "shipping" ? "active" : ""
            }`}
            style={couponFilterBtnStyle}
            onClick={() => setTypeFilter("shipping")}
          >
            Frete
          </button>
        </div>

        {statusTab === "locked" ? (
          filteredLockedCoupons.length === 0 ? (
            <div className="cart-empty-state">
              <p>Nenhum cupom bloqueado nesse filtro.</p>
              <span>
                Você já desbloqueou todos os cupons disponíveis para esse
                critério.
              </span>
            </div>
          ) : (
            <div
              className="coupons-scroll-list"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                maxHeight: "55vh",
                overflowY: "auto",
                paddingRight: "2px",
              }}
            >
              {filteredLockedCoupons.map((item) => {
                const isShipping = item.type === "shipping";
                return (
                  <div
                    key={item.id}
                    style={{
                      border: "1px solid #e2e8f0",
                      background: "#f8fafc",
                      borderRadius: "14px",
                      padding: isMobile ? "10px 12px" : "12px 14px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: "10px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          flexWrap: "wrap",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.68rem",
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

                        <span
                          style={{
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: "999px",
                            background: "#e2e8f0",
                            color: "#334155",
                          }}
                        >
                          {item.category === "friends"
                            ? "Amizades"
                            : item.category === "level"
                              ? "Nível / EXP"
                              : "Instagram"}
                        </span>
                      </div>

                      <strong
                        style={{
                          fontSize: isMobile ? "0.86rem" : "0.95rem",
                          color: "#0f172a",
                        }}
                      >
                        {item.title}
                      </strong>

                      <span
                        style={{
                          fontSize: isMobile ? "0.74rem" : "0.8rem",
                          color: "#475569",
                        }}
                      >
                        {item.description}
                      </span>

                      <span
                        style={{
                          fontSize: isMobile ? "0.7rem" : "0.76rem",
                          color: "#64748b",
                        }}
                      >
                        {item.howToUnlock}
                      </span>

                      <div
                        style={{
                          marginTop: "4px",
                          display: "flex",
                          justifyContent: "space-between",
                          gap: "6px",
                          fontSize: isMobile ? "0.68rem" : "0.72rem",
                          fontWeight: 700,
                          color: "#334155",
                        }}
                      >
                        <span>{item.remainingLabel}</span>
                        <span>{item.progressLabel}</span>
                      </div>

                      <div
                        role="progressbar"
                        aria-valuenow={item.progressPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        style={{
                          width: "100%",
                          height: "7px",
                          borderRadius: "999px",
                          backgroundColor: "#e2e8f0",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${item.progressPercent}%`,
                            height: "100%",
                            borderRadius: "999px",
                            backgroundColor: "#2563eb",
                            transition: "width 0.3s ease",
                          }}
                        />
                      </div>
                    </div>

                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div
                        style={{
                          fontSize: isMobile ? "0.88rem" : "1rem",
                          fontWeight: 800,
                          color: "#475569",
                        }}
                      >
                        {formatCurrency(item.amount)}
                      </div>
                      <span
                        style={{
                          fontSize: isMobile ? "0.68rem" : "0.72rem",
                          fontWeight: 700,
                          color: "#64748b",
                        }}
                      >
                        🔒 Bloqueado
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : filteredCoupons.length === 0 ? (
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
            className="coupons-scroll-list"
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
                    padding: isMobile ? "10px 12px" : "12px 14px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "10px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "4px",
                    }}
                  >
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
                          fontSize: "0.68rem",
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
                            fontSize: "0.68rem",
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
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            color: "#64748b",
                          }}
                        >
                          Nível {coupon.minLevel}
                        </span>
                      )}
                    </div>

                    <strong
                      style={{
                        fontSize: isMobile ? "0.86rem" : "0.95rem",
                        color: "#0f172a",
                      }}
                    >
                      {coupon.title}
                    </strong>

                    <span
                      style={{
                        fontSize: isMobile ? "0.74rem" : "0.8rem",
                        color: "#475569",
                      }}
                    >
                      {coupon.description}
                    </span>

                    {!isAvailable && coupon.usedAt && (
                      <span style={{ fontSize: "0.74rem", color: "#64748b" }}>
                        Usado em {formatDateBr(coupon.usedAt)}
                        {coupon.usedOrderId
                          ? ` • Pedido ${coupon.usedOrderId}`
                          : ""}
                      </span>
                    )}
                  </div>

                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div
                      style={{
                        fontSize: isMobile ? "0.88rem" : "1rem",
                        fontWeight: 800,
                        color: isAvailable ? "#b45309" : "#64748b",
                      }}
                    >
                      {formatCurrency(coupon.amount)}
                    </div>
                    <span
                      style={{
                        fontSize: isMobile ? "0.68rem" : "0.72rem",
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
