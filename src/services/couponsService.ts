import type { ArtItem, CartItem, UserCoupon } from "../types/shop";
import { supabase } from "./supabaseClient";

export interface LevelCouponRewardSpec {
  level: number;
  discountAmount?: number;
  shippingAmount?: number;
  isSpecial?: boolean;
}

export const LEVEL_COUPON_REWARDS: Record<number, LevelCouponRewardSpec> = {
  1: { level: 1, discountAmount: 60 },
  2: { level: 2, discountAmount: 60, shippingAmount: 20 },
  3: { level: 3, discountAmount: 80 },
  4: { level: 4, discountAmount: 60, shippingAmount: 20 },
  5: { level: 5, discountAmount: 100 },
  6: { level: 6, discountAmount: 80, shippingAmount: 20 },
  7: { level: 7, discountAmount: 100, shippingAmount: 25 },
  8: { level: 8, discountAmount: 125 },
  9: { level: 9, discountAmount: 110, shippingAmount: 25 },
  10: { level: 10, discountAmount: 135 },
  11: { level: 11, discountAmount: 150 },
  12: { level: 12, discountAmount: 140, shippingAmount: 25 },
  13: { level: 13, discountAmount: 150, shippingAmount: 25 },
  14: { level: 14, discountAmount: 160, shippingAmount: 25 },
  15: { level: 15, discountAmount: 200, shippingAmount: 30, isSpecial: true },
};

export const SIGNUP_WELCOME_COUPON_AMOUNT = 100;
export const SIGNUP_WELCOME_COUPON_VALIDITY_DAYS = 30;
export const WELCOME_SIGNUP_SOURCE_KEY = "welcome_signup";

export const INSTAGRAM_FOLLOW_COUPON_AMOUNT = 60;
export const INSTAGRAM_FOLLOW_SOURCE_KEY = "instagram_follow_gioartes";

interface DbUserCouponRow {
  id: string;
  user_id: string;
  coupon_type: "discount" | "shipping";
  title: string;
  description: string;
  amount: number | string;
  source_key: string;
  first_purchase_only: boolean;
  min_level: number;
  status: "available" | "used";
  used_order_id?: string | null;
  used_at?: string | null;
  created_at: string;
}

function mapCouponRow(row: DbUserCouponRow): UserCoupon {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.coupon_type,
    title: row.title,
    description: row.description,
    amount: Number(row.amount ?? 0),
    sourceKey: row.source_key,
    firstPurchaseOnly: Boolean(row.first_purchase_only),
    minLevel: Number(row.min_level ?? 0),
    status: row.status,
    usedOrderId: row.used_order_id ?? null,
    usedAt: row.used_at ?? null,
    createdAt: row.created_at,
  };
}

export function isCouponExpired(
  coupon: UserCoupon,
  nowMs: number = Date.now()
): boolean {
  if (!coupon.createdAt) return false;
  const createdMs = new Date(coupon.createdAt).getTime();
  if (Number.isNaN(createdMs)) return false;

  const validityDays =
    coupon.sourceKey === WELCOME_SIGNUP_SOURCE_KEY
      ? SIGNUP_WELCOME_COUPON_VALIDITY_DAYS
      : 30;
  const validityMs = validityDays * 24 * 60 * 60 * 1000;

  return nowMs > createdMs + validityMs;
}

export function isArtEligibleForDiscountCoupon(
  category?: string | null
): boolean {
  const normalized = (category ?? "").trim().toLowerCase();
  return normalized === "mandalas" || normalized === "desenhos";
}

export function getEligibleSubtotalForDiscountCoupon(
  items: CartItem[],
  arts: ArtItem[]
): number {
  const categoryByArtId = new Map<number, string>();
  for (const art of arts) {
    categoryByArtId.set(Number(art.id), art.category);
  }

  const eligibleSum = items.reduce((sum, item) => {
    const category = item.category ?? categoryByArtId.get(Number(item.artId));
    if (!isArtEligibleForDiscountCoupon(category)) {
      return sum;
    }
    return sum + Number(item.priceValue ?? 0) * Number(item.quantity ?? 1);
  }, 0);

  return Number(Math.max(0, eligibleSum).toFixed(2));
}

export function calculateAppliedCoupons(params: {
  items: CartItem[];
  arts: ArtItem[];
  shippingValue: number;
  selectedDiscountCoupon?: UserCoupon | null;
  selectedShippingCoupon?: UserCoupon | null;
  hasCompletedFirstPurchase: boolean;
}): {
  eligibleSubtotal: number;
  discountCouponAppliedAmount: number;
  shippingCouponAppliedAmount: number;
  discountCouponError?: string;
  shippingCouponError?: string;
  finalSubtotal: number;
  finalShipping: number;
  finalTotal: number;
} {
  const {
    items,
    arts,
    shippingValue,
    selectedDiscountCoupon,
    selectedShippingCoupon,
    hasCompletedFirstPurchase,
  } = params;

  const rawSubtotal = Number(
    items
      .reduce(
        (sum, item) =>
          sum + Number(item.priceValue ?? 0) * Number(item.quantity ?? 1),
        0
      )
      .toFixed(2)
  );
  const rawShipping = Number(Math.max(0, shippingValue).toFixed(2));
  const eligibleSubtotal = getEligibleSubtotalForDiscountCoupon(items, arts);

  let discountCouponAppliedAmount = 0;
  let discountCouponError: string | undefined;

  if (selectedDiscountCoupon) {
    if (selectedDiscountCoupon.status !== "available") {
      discountCouponError = "Este cupom já foi utilizado.";
    } else if (isCouponExpired(selectedDiscountCoupon)) {
      discountCouponError = "Este cupom expirou (prazo de 30 dias).";
    } else if (
      selectedDiscountCoupon.firstPurchaseOnly &&
      hasCompletedFirstPurchase
    ) {
      discountCouponError =
        "Este cupom é válido apenas na sua primeira compra.";
    } else if (eligibleSubtotal <= 0) {
      discountCouponError =
        "Cupons de desconto valem apenas para mandalas e desenhos (não para móbiles).";
    } else {
      discountCouponAppliedAmount = Number(
        Math.min(eligibleSubtotal, selectedDiscountCoupon.amount).toFixed(2)
      );
    }
  }

  let shippingCouponAppliedAmount = 0;
  let shippingCouponError: string | undefined;

  if (selectedShippingCoupon) {
    if (selectedShippingCoupon.status !== "available") {
      shippingCouponError = "Este cupom de frete já foi utilizado.";
    } else if (isCouponExpired(selectedShippingCoupon)) {
      shippingCouponError = "Este cupom de frete expirou (prazo de 30 dias).";
    } else if (rawShipping <= 0) {
      shippingCouponError = "O frete já é grátis ou R$ 0,00 para este pedido.";
    } else {
      shippingCouponAppliedAmount = Number(
        Math.min(rawShipping, selectedShippingCoupon.amount).toFixed(2)
      );
    }
  }

  const finalSubtotal = Number(
    Math.max(0, rawSubtotal - discountCouponAppliedAmount).toFixed(2)
  );
  const finalShipping = Number(
    Math.max(0, rawShipping - shippingCouponAppliedAmount).toFixed(2)
  );
  const finalTotal = Number((finalSubtotal + finalShipping).toFixed(2));

  return {
    eligibleSubtotal,
    discountCouponAppliedAmount,
    shippingCouponAppliedAmount,
    discountCouponError,
    shippingCouponError,
    finalSubtotal,
    finalShipping,
    finalTotal,
  };
}

export async function fetchUserCoupons(
  userId: string | null
): Promise<UserCoupon[]> {
  if (!userId) return [];

  const { data, error } = await supabase
    .from("user_coupons")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return (data as DbUserCouponRow[]).map(mapCouponRow);
}

async function insertCouponIfMissing(
  row: Omit<DbUserCouponRow, "created_at">
): Promise<boolean> {
  const payload = {
    ...row,
    created_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from("user_coupons")
    .upsert(payload, { onConflict: "user_id,source_key", ignoreDuplicates: true });

  if (error) {
    // Fallback caso a tabela não tenha constraint UNIQUE(user_id, source_key)
    const { error: insertError } = await supabase
      .from("user_coupons")
      .insert(payload);

    if (insertError) {
      console.error("Erro ao conceder cupom:", { upsertError: error, insertError });
      return false;
    }
  }
  return true;
}

export async function grantWelcomeSignupCoupon(
  userId: string
): Promise<UserCoupon[]> {
  if (!userId) return [];

  const existingCoupons = await fetchUserCoupons(userId);
  const existingWelcome = existingCoupons.find(
    (c) => c.sourceKey === WELCOME_SIGNUP_SOURCE_KEY
  );

  if (!existingWelcome) {
    await insertCouponIfMissing({
      id: `cpn_welcome_${userId}`,
      user_id: userId,
      coupon_type: "discount",
      title: `Cupom Boas-Vindas • R$ ${SIGNUP_WELCOME_COUPON_AMOUNT},00`,
      description: `Válido por ${SIGNUP_WELCOME_COUPON_VALIDITY_DAYS} dias na sua 1ª compra para mandalas e desenhos (não se aplica a móbiles).`,
      amount: SIGNUP_WELCOME_COUPON_AMOUNT,
      source_key: WELCOME_SIGNUP_SOURCE_KEY,
      first_purchase_only: true,
      min_level: 0,
      status: "available",
      used_order_id: null,
      used_at: null,
    });
  } else if (
    existingWelcome.status === "available" &&
    (Number(existingWelcome.amount) !== SIGNUP_WELCOME_COUPON_AMOUNT ||
      !existingWelcome.description.includes("30 dias"))
  ) {
    // Atualiza o valor/descrição caso o usuário já tivesse recebido o cupom antigo de R$ 80
    await supabase
      .from("user_coupons")
      .update({
        amount: SIGNUP_WELCOME_COUPON_AMOUNT,
        title: `Cupom Boas-Vindas • R$ ${SIGNUP_WELCOME_COUPON_AMOUNT},00`,
        description: `Válido por ${SIGNUP_WELCOME_COUPON_VALIDITY_DAYS} dias na sua 1ª compra para mandalas e desenhos (não se aplica a móbiles).`,
      })
      .eq("id", existingWelcome.id)
      .eq("user_id", userId);
  }

  return fetchUserCoupons(userId);
}

export async function grantInstagramFollowCoupon(
  userId: string
): Promise<{
  coupons: UserCoupon[];
  grantedCoupon: UserCoupon | null;
  alreadyClaimed: boolean;
}> {
  if (!userId) {
    return { coupons: [], grantedCoupon: null, alreadyClaimed: false };
  }

  const before = await fetchUserCoupons(userId);
  const existing = before.find((c) => c.sourceKey === INSTAGRAM_FOLLOW_SOURCE_KEY);
  if (existing) {
    return {
      coupons: before,
      grantedCoupon: null,
      alreadyClaimed: true,
    };
  }

  const inserted = await insertCouponIfMissing({
    id: `cpn_ig_${userId}`,
    user_id: userId,
    coupon_type: "discount",
    title: `Cupom Instagram @gioartes.oficial • R$ ${INSTAGRAM_FOLLOW_COUPON_AMOUNT},00`,
    description:
      "1 cupom por conta ao seguir @gioartes.oficial no Instagram. Válido para mandalas e desenhos (não se aplica a móbiles).",
    amount: INSTAGRAM_FOLLOW_COUPON_AMOUNT,
    source_key: INSTAGRAM_FOLLOW_SOURCE_KEY,
    first_purchase_only: false,
    min_level: 0,
    status: "available",
    used_order_id: null,
    used_at: null,
  });

  const after = await fetchUserCoupons(userId);
  const grantedCoupon =
    after.find((c) => c.sourceKey === INSTAGRAM_FOLLOW_SOURCE_KEY) ?? null;

  return {
    coupons: after,
    grantedCoupon: inserted ? grantedCoupon : null,
    alreadyClaimed: Boolean(grantedCoupon && !inserted),
  };
}

export async function grantLevelCouponsUpTo(
  userId: string,
  level: number
): Promise<{ coupons: UserCoupon[]; newlyGranted: UserCoupon[] }> {
  if (!userId || level < 1) {
    return { coupons: await fetchUserCoupons(userId), newlyGranted: [] };
  }

  const before = await fetchUserCoupons(userId);
  const existingKeys = new Set(before.map((c) => c.sourceKey));

  const maxLevel = Math.min(level, 15);
  for (let lvl = 1; lvl <= maxLevel; lvl += 1) {
    const spec = LEVEL_COUPON_REWARDS[lvl];
    if (!spec) continue;

    if (spec.discountAmount && spec.discountAmount > 0) {
      const sourceKey = `level_${lvl}_discount`;
      if (!existingKeys.has(sourceKey)) {
        await insertCouponIfMissing({
          id: `cpn_${userId}_${sourceKey}`,
          user_id: userId,
          coupon_type: "discount",
          title: spec.isSpecial
            ? `Cupom Especial Nível ${lvl} • R$ ${spec.discountAmount},00`
            : `Cupom Nível ${lvl} • R$ ${spec.discountAmount},00`,
          description:
            "Válido para mandalas e desenhos (não se aplica a móbiles).",
          amount: spec.discountAmount,
          source_key: sourceKey,
          first_purchase_only: false,
          min_level: lvl,
          status: "available",
          used_order_id: null,
          used_at: null,
        });
      }
    }

    if (spec.shippingAmount && spec.shippingAmount > 0) {
      const sourceKey = `level_${lvl}_shipping`;
      if (!existingKeys.has(sourceKey)) {
        await insertCouponIfMissing({
          id: `cpn_${userId}_${sourceKey}`,
          user_id: userId,
          coupon_type: "shipping",
          title: `Cupom Frete Nível ${lvl} • R$ ${spec.shippingAmount},00`,
          description: "Válido no frete de qualquer compra.",
          amount: spec.shippingAmount,
          source_key: sourceKey,
          first_purchase_only: false,
          min_level: lvl,
          status: "available",
          used_order_id: null,
          used_at: null,
        });
      }
    }
  }

  const after = await fetchUserCoupons(userId);
  const newlyGranted = after.filter((c) => !existingKeys.has(c.sourceKey));
  return { coupons: after, newlyGranted };
}

export async function consumeCouponsForOrder(params: {
  userId: string;
  orderId: string;
  couponIds: string[];
}): Promise<UserCoupon[]> {
  const { userId, orderId, couponIds } = params;
  const cleanIds = Array.from(new Set(couponIds.filter(Boolean)));

  if (cleanIds.length > 0) {
    const { error } = await supabase
      .from("user_coupons")
      .update({
        status: "used",
        used_order_id: orderId,
        used_at: new Date().toISOString(),
      })
      .eq("user_id", userId)
      .in("id", cleanIds);

    if (error) {
      console.error("Erro ao marcar cupons como usados:", error);
    }
  }

  return fetchUserCoupons(userId);
}

export async function restoreCouponsForOrder(params: {
  userId: string;
  orderId: string;
}): Promise<UserCoupon[]> {
  const { userId, orderId } = params;

  const { error } = await supabase
    .from("user_coupons")
    .update({
      status: "available",
      used_order_id: null,
      used_at: null,
    })
    .eq("user_id", userId)
    .eq("used_order_id", orderId);

  if (error) {
    console.error("Erro ao devolver cupons do pedido cancelado:", error);
  }

  return fetchUserCoupons(userId);
}
