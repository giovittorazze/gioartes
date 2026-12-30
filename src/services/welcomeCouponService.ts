import { supabase } from "./supabase";

export interface WelcomeCoupon {
  id: string;
  userId: string;
  code: string;
  discountAmount: number; // R$ 100,00
  firstPurchaseOnly: boolean;
  allowedCategories: Array<"mandalas" | "desenhos">;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  orderId: string | null;
}

const WELCOME_COUPON_DISCOUNT_BRL = 100;
const WELCOME_COUPON_VALID_DAYS = 30;
const ALLOWED_CATEGORIES: Array<"mandalas" | "desenhos"> = [
  "mandalas",
  "desenhos",
];

function getStorageKey(userId: string): string {
  return `gioartes_welcome_coupon_${userId}`;
}

function normalizeCategory(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function isAllowedArtworkCategory(item: {
  category?: string | null;
  categories?: string[] | null;
  type?: string | null;
  title?: string | null;
}): boolean {
  const candidates: string[] = [];

  if (item.category) candidates.push(normalizeCategory(item.category));
  if (item.type) candidates.push(normalizeCategory(item.type));
  if (Array.isArray(item.categories)) {
    for (const c of item.categories) {
      if (c) candidates.push(normalizeCategory(c));
    }
  }

  const matchesCategory = candidates.some(
    (cat) =>
      cat === "mandala" ||
      cat === "mandalas" ||
      cat === "desenho" ||
      cat === "desenhos"
  );

  if (matchesCategory) return true;

  // Fallback caso o item tenha categoria genérica mas título/tipo indique mandala ou desenho
  const titleNorm = normalizeCategory(item.title);
  return titleNorm.includes("mandala") || titleNorm.includes("desenho");
}

function generateCouponCode(userId: string): string {
  const suffix = String(userId || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(-4)
    .toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BEMVINDO100-${suffix || "ART"}-${rand}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(baseIso);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

export function isWelcomeCouponExpired(
  coupon: WelcomeCoupon,
  nowMs: number = Date.now()
): boolean {
  const expMs = new Date(coupon.expiresAt).getTime();
  if (Number.isNaN(expMs)) return true;
  return nowMs > expMs;
}

export function isWelcomeCouponAvailable(
  coupon: WelcomeCoupon | null | undefined,
  hasCompletedOrders: boolean,
  nowMs: number = Date.now()
): { valid: boolean; reason?: string } {
  if (!coupon) {
    return { valid: false, reason: "Cupom não encontrado." };
  }
  if (coupon.usedAt) {
    return { valid: false, reason: "Este cupom já foi utilizado." };
  }
  if (coupon.firstPurchaseOnly && hasCompletedOrders) {
    return {
      valid: false,
      reason: "Este cupom é válido apenas na primeira compra.",
    };
  }
  if (isWelcomeCouponExpired(coupon, nowMs)) {
    return {
      valid: false,
      reason: "Este cupom expirou após o prazo de 30 dias.",
    };
  }
  return { valid: true };
}

/**
 * Calcula o desconto (até R$ 100,00) aplicando-se APENAS ao subtotal
 * dos itens que sejam mandalas ou desenhos.
 */
export function calculateWelcomeCouponDiscount(params: {
  coupon: WelcomeCoupon | null | undefined;
  hasCompletedOrders: boolean;
  items: Array<{
    price: number;
    quantity: number;
    category?: string | null;
    categories?: string[] | null;
    type?: string | null;
    title?: string | null;
  }>;
}): {
  applied: boolean;
  discountAmount: number;
  eligibleSubtotal: number;
  reason?: string;
} {
  const check = isWelcomeCouponAvailable(
    params.coupon,
    params.hasCompletedOrders
  );
  if (!check.valid || !params.coupon) {
    return {
      applied: false,
      discountAmount: 0,
      eligibleSubtotal: 0,
      reason: check.reason,
    };
  }

  const eligibleSubtotal = params.items.reduce((sum, item) => {
    if (!isAllowedArtworkCategory(item)) return sum;
    const unitPrice = Math.max(0, Number(item.price) || 0);
    const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
    return sum + unitPrice * qty;
  }, 0);

  if (eligibleSubtotal <= 0) {
    return {
      applied: false,
      discountAmount: 0,
      eligibleSubtotal: 0,
      reason: "Cupom válido apenas para mandalas e desenhos.",
    };
  }

  const discountAmount = Math.min(
    params.coupon.discountAmount,
    eligibleSubtotal
  );

  return {
    applied: discountAmount > 0,
    discountAmount: Number(discountAmount.toFixed(2)),
    eligibleSubtotal: Number(eligibleSubtotal.toFixed(2)),
  };
}

/**
 * Emite e salva o cupom de boas-vindas no cadastro do usuário (idempotente por userId).
 */
export async function issueWelcomeCouponOnRegister(
  userId: string
): Promise<WelcomeCoupon | null> {
  const cleanUserId = String(userId || "").trim();
  if (!cleanUserId) return null;

  const existing = await getWelcomeCouponForUser(cleanUserId);
  if (existing) return existing;

  const nowIso = new Date().toISOString();
  const coupon: WelcomeCoupon = {
    id: `cpn_welcome_${cleanUserId}`,
    userId: cleanUserId,
    code: generateCouponCode(cleanUserId),
    discountAmount: WELCOME_COUPON_DISCOUNT_BRL,
    firstPurchaseOnly: true,
    allowedCategories: ALLOWED_CATEGORIES,
    createdAt: nowIso,
    expiresAt: addDaysIso(nowIso, WELCOME_COUPON_VALID_DAYS),
    usedAt: null,
    orderId: null,
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        getStorageKey(cleanUserId),
        JSON.stringify(coupon)
      );
    } catch {
      // ignora erro de storage
    }
  }

  try {
    await supabase.from("user_coupons").upsert(
      {
        id: coupon.id,
        user_id: coupon.userId,
        code: coupon.code,
        discount_amount: coupon.discountAmount,
        first_purchase_only: coupon.firstPurchaseOnly,
        allowed_categories: coupon.allowedCategories,
        created_at: coupon.createdAt,
        expires_at: coupon.expiresAt,
        used_at: coupon.usedAt,
        order_id: coupon.orderId,
      },
      { onConflict: "id" }
    );
  } catch {
    // caso a tabela não exista no Supabase, mantém no localStorage
  }

  return coupon;
}

export async function getWelcomeCouponForUser(
  userId: string
): Promise<WelcomeCoupon | null> {
  const cleanUserId = String(userId || "").trim();
  if (!cleanUserId) return null;

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(getStorageKey(cleanUserId));
      if (raw) {
        return JSON.parse(raw) as WelcomeCoupon;
      }
    } catch {
      // ignora erro de parse
    }
  }

  try {
    const { data } = await supabase
      .from("user_coupons")
      .select("*")
      .eq("user_id", cleanUserId)
      .eq("first_purchase_only", true)
      .maybeSingle();

    if (data) {
      const mapped: WelcomeCoupon = {
        id: String(data.id),
        userId: String(data.user_id),
        code: String(data.code),
        discountAmount: Number(data.discount_amount ?? WELCOME_COUPON_DISCOUNT_BRL),
        firstPurchaseOnly: Boolean(data.first_purchase_only ?? true),
        allowedCategories: Array.isArray(data.allowed_categories)
          ? (data.allowed_categories as Array<"mandalas" | "desenhos">)
          : ALLOWED_CATEGORIES,
        createdAt: String(data.created_at),
        expiresAt: String(data.expires_at),
        usedAt: data.used_at ? String(data.used_at) : null,
        orderId: data.order_id ? String(data.order_id) : null,
      };

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          getStorageKey(cleanUserId),
          JSON.stringify(mapped)
        );
      }
      return mapped;
    }
  } catch {
    // ignora erro de rede/tabela
  }

  return null;
}

export async function markWelcomeCouponAsUsed(
  userId: string,
  orderId: string
): Promise<void> {
  const cleanUserId = String(userId || "").trim();
  const coupon = await getWelcomeCouponForUser(cleanUserId);
  if (!coupon || coupon.usedAt) return;

  const updated: WelcomeCoupon = {
    ...coupon,
    usedAt: new Date().toISOString(),
    orderId,
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        getStorageKey(cleanUserId),
        JSON.stringify(updated)
      );
    } catch {
      // ignora erro de storage
    }
  }

  try {
    await supabase
      .from("user_coupons")
      .update({
        used_at: updated.usedAt,
        order_id: updated.orderId,
      })
      .eq("id", coupon.id);
  } catch {
    // ignora erro de rede/tabela
  }
}
