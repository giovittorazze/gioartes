import { getXpProgress } from "./levelSystem";

export type CouponType = "discount" | "shipping";
export type CouponUnlockKind = "friends" | "level";

export interface CouponCatalogItem {
  id: string;
  codePreview: string;
  title: string;
  description: string;
  type: CouponType;
  unlockKind: CouponUnlockKind;
  valueLabel: string;
  requiredFriends?: number;
  requiredLevel?: number;
  bonusXp?: number;
  howToUnlock: string;
}

export const COUPON_CATALOG: CouponCatalogItem[] = [
  // Cupons vinculados a marcos de amigos (e bônus de EXP)
  {
    id: "coupon_friends_50_shipping_25",
    codePreview: "AMIGO-FRETE25",
    title: "Cupom de Frete de R$ 25",
    description: "Desconto de R$ 25 no frete em pedidos no site.",
    type: "shipping",
    unlockKind: "friends",
    valueLabel: "R$ 25 de frete",
    requiredFriends: 50,
    bonusXp: 110,
    howToUnlock: "Alcance 50 amigos aceitos no site (ganha também +110 EXP).",
  },
  {
    id: "coupon_friends_100_discount_40",
    codePreview: "AMIGO-40OFF",
    title: "Cupom de Desconto de R$ 40",
    description: "Desconto direto de R$ 40 em compras no site.",
    type: "discount",
    unlockKind: "friends",
    valueLabel: "R$ 40 de desconto",
    requiredFriends: 100,
    bonusXp: 250,
    howToUnlock: "Alcance 100 amigos aceitos no site (ganha também +250 EXP).",
  },
  {
    id: "coupon_friends_150_discount_50",
    codePreview: "AMIGO-50OFF",
    title: "Cupom de Desconto de R$ 50",
    description: "Desconto direto de R$ 50 em compras no site.",
    type: "discount",
    unlockKind: "friends",
    valueLabel: "R$ 50 de desconto",
    requiredFriends: 150,
    bonusXp: 380,
    howToUnlock: "Alcance 150 amigos aceitos no site (ganha também +380 EXP).",
  },
  {
    id: "coupon_friends_150_shipping_25",
    codePreview: "AMIGO150-FRETE25",
    title: "Cupom de Frete de R$ 25",
    description: "Desconto de R$ 25 no frete desbloqueado no marco de 150 amigos.",
    type: "shipping",
    unlockKind: "friends",
    valueLabel: "R$ 25 de frete",
    requiredFriends: 150,
    bonusXp: 380,
    howToUnlock: "Alcance 150 amigos aceitos no site (ganha também +380 EXP).",
  },
  {
    id: "coupon_friends_200_discount_60",
    codePreview: "AMIGO-60OFF",
    title: "Cupom de Desconto de R$ 60",
    description: "Desconto direto de R$ 60 em compras no site.",
    type: "discount",
    unlockKind: "friends",
    valueLabel: "R$ 60 de desconto",
    requiredFriends: 200,
    bonusXp: 700,
    howToUnlock: "Alcance 200 amigos aceitos no site (ganha também +700 EXP).",
  },
  {
    id: "coupon_friends_200_shipping_25",
    codePreview: "AMIGO200-FRETE25",
    title: "Cupom de Frete de R$ 25",
    description: "Desconto de R$ 25 no frete desbloqueado no marco de 200 amigos.",
    type: "shipping",
    unlockKind: "friends",
    valueLabel: "R$ 25 de frete",
    requiredFriends: 200,
    bonusXp: 700,
    howToUnlock: "Alcance 200 amigos aceitos no site (ganha também +700 EXP).",
  },
  {
    id: "coupon_friends_300_discount_80",
    codePreview: "AMIGO-80OFF",
    title: "Cupom de Desconto de R$ 80",
    description: "Desconto direto de R$ 80 em compras no site.",
    type: "discount",
    unlockKind: "friends",
    valueLabel: "R$ 80 de desconto",
    requiredFriends: 300,
    bonusXp: 1100,
    howToUnlock: "Alcance 300 amigos aceitos no site (ganha também +1.100 EXP).",
  },
  {
    id: "coupon_friends_300_shipping_30",
    codePreview: "AMIGO300-FRETE30",
    title: "Cupom de Frete de R$ 30",
    description: "Desconto de R$ 30 no frete desbloqueado no marco de 300 amigos.",
    type: "shipping",
    unlockKind: "friends",
    valueLabel: "R$ 30 de frete",
    requiredFriends: 300,
    bonusXp: 1100,
    howToUnlock: "Alcance 300 amigos aceitos no site (ganha também +1.100 EXP).",
  },

  // Cupons vinculados a marcos de Nível / EXP no site
  {
    id: "coupon_level_3_shipping_15",
    codePreview: "NIVEL3-FRETE15",
    title: "Cupom de Frete de R$ 15",
    description: "Desconto de R$ 15 no frete ao avançar no nível de EXP.",
    type: "shipping",
    unlockKind: "level",
    valueLabel: "R$ 15 de frete",
    requiredLevel: 3,
    howToUnlock: "Suba até o Nível 3 acumulando EXP no site.",
  },
  {
    id: "coupon_level_5_discount_20",
    codePreview: "NIVEL5-20OFF",
    title: "Cupom de Desconto de R$ 20",
    description: "Desconto de R$ 20 em compras no site.",
    type: "discount",
    unlockKind: "level",
    valueLabel: "R$ 20 de desconto",
    requiredLevel: 5,
    howToUnlock: "Suba até o Nível 5 acumulando EXP no site.",
  },
  {
    id: "coupon_level_8_shipping_25",
    codePreview: "NIVEL8-FRETE25",
    title: "Cupom de Frete de R$ 25",
    description: "Desconto de R$ 25 no frete para membros avançados.",
    type: "shipping",
    unlockKind: "level",
    valueLabel: "R$ 25 de frete",
    requiredLevel: 8,
    howToUnlock: "Suba até o Nível 8 acumulando EXP no site.",
  },
  {
    id: "coupon_level_10_discount_35",
    codePreview: "NIVEL10-35OFF",
    title: "Cupom de Desconto de R$ 35",
    description: "Desconto de R$ 35 em compras no site.",
    type: "discount",
    unlockKind: "level",
    valueLabel: "R$ 35 de desconto",
    requiredLevel: 10,
    howToUnlock: "Suba até o Nível 10 acumulando EXP no site.",
  },
  {
    id: "coupon_level_12_discount_50",
    codePreview: "NIVEL12-50OFF",
    title: "Cupom de Desconto de R$ 50",
    description: "Desconto de R$ 50 em compras no site.",
    type: "discount",
    unlockKind: "level",
    valueLabel: "R$ 50 de desconto",
    requiredLevel: 12,
    howToUnlock: "Suba até o Nível 12 acumulando EXP no site.",
  },
  {
    id: "coupon_level_15_discount_75",
    codePreview: "NIVEL15-75OFF",
    title: "Cupom de Desconto de R$ 75",
    description: "Cupom especial do nível máximo de EXP no site.",
    type: "discount",
    unlockKind: "level",
    valueLabel: "R$ 75 de desconto",
    requiredLevel: 15,
    howToUnlock: "Alcance o Nível 15 acumulando EXP no site.",
  },
];

export interface CouponStatusItem extends CouponCatalogItem {
  unlocked: boolean;
  progressLabel: string;
  remainingLabel: string;
  progressPercent: number;
}

export function evaluateCouponsForUser(input: {
  friendsCount: number;
  xp?: number;
  level?: number;
}): CouponStatusItem[] {
  const safeFriends = Math.max(0, Number(input.friendsCount || 0));
  const safeXp = Math.max(0, Number(input.xp ?? 0));
  const computedLevel =
    typeof input.level === "number" && !Number.isNaN(input.level)
      ? input.level
      : getXpProgress(safeXp).level;

  return COUPON_CATALOG.map((coupon) => {
    if (coupon.unlockKind === "friends") {
      const target = Math.max(1, Number(coupon.requiredFriends || 1));
      const unlocked = safeFriends >= target;
      const remaining = Math.max(0, target - safeFriends);
      const progressPercent = Math.min(
        100,
        Math.max(0, Math.round((safeFriends / target) * 100))
      );

      return {
        ...coupon,
        unlocked,
        progressLabel: `${safeFriends}/${target} amigos (${progressPercent}%)`,
        remainingLabel: unlocked
          ? "Desbloqueado"
          : `Faltam ${remaining} ${remaining === 1 ? "amigo" : "amigos"}`,
        progressPercent,
      };
    }

    const targetLevel = Math.max(1, Number(coupon.requiredLevel || 1));
    const unlocked = computedLevel >= targetLevel;
    const remainingLevels = Math.max(0, targetLevel - computedLevel);
    const progressPercent = Math.min(
      100,
      Math.max(0, Math.round((computedLevel / targetLevel) * 100))
    );

    return {
      ...coupon,
      unlocked,
      progressLabel: `Nível ${computedLevel}/${targetLevel} (${progressPercent}%)`,
      remainingLabel: unlocked
        ? "Desbloqueado"
        : `Faltam ${remainingLevels} ${
            remainingLevels === 1 ? "nível" : "níveis"
          } de EXP`,
      progressPercent,
    };
  });
}
