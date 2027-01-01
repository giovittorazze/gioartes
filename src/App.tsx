import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./App.css";
import { AccountModal, type AccountModalMode } from "./components/AccountModal";
import { AdminNotifyModal } from "./components/AdminNotifyModal";
import { AdminOrdersModal } from "./components/AdminOrdersModal";
import { AdminShippingSpecsModal } from "./components/AdminShippingSpecsModal";
import { ArtLikesModal } from "./components/ArtLikesModal";
import {
  AtelierFeed,
  type AtelierCommentFocusTarget,
} from "./components/AtelierFeed";
import { AvatarWithFrame } from "./components/AvatarWithFrame";
import { CardInstallmentNotice } from "./components/CardInstallmentNotice";
import {
  CartDrawerModal,
  type CheckoutShippingSelection,
} from "./components/CartDrawerModal";
import { CouponToast } from "./components/CouponToast";
import { CouponsModal } from "./components/CouponsModal";
import { DailyCheckInModal } from "./components/DailyCheckInModal";
import { LevelToast } from "./components/LevelToast";
import { OrdersModal } from "./components/OrdersModal";
import { PostCommentsSection } from "./components/PostCommentsSection";
import { ReviewsSection } from "./components/ReviewsSection";
import { RightXpToast } from "./components/RightXpToast";
import { UpdatePopupModal } from "./components/UpdatePopupModal";
import {
  notifyProfileUpdated,
  VisitedUserProfilePage,
} from "./pages/VisitedUserProfilePage";
import {
  canCheckInToday,
  fetchCheckInState,
  getLocalDateKey,
  performDailyCheckIn,
  type CheckInState,
} from "./services/checkInService";
import { resolveArtShippingSpec } from "./services/correiosShipping";
import {
  calculateAppliedCoupons,
  consumeCouponsForOrder,
  grantBirthdayCouponIfEligible,
  grantInstagramFollowCoupon,
  grantLevelCouponsUpTo,
  grantWelcomeSignupCoupon,
  restoreCouponsForOrder,
} from "./services/couponsService";
import { db, DEFAULT_USER_AVATAR } from "./services/database";
import {
  grantXpForAction,
  type AwardXpFeedback,
} from "./services/levelService";
import {
  fetchUnreadStoreNotifications,
  markNotificationsAsSeen,
  type StoreNotificationItem,
} from "./services/notifications";
import {
  ensureServiceWorkerRegistration,
  isPushSubscribedOnDevice,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
} from "./services/pushNotifications";
import {
  calculateReviewSummary,
  fetchStoreReviews,
  type OrderReview,
} from "./services/reviews";
import { supabase } from "./services/supabase";
import type { XpToastPayload } from "./services/xpReward";
import type { AtelierPost } from "./types/atelier";
import type {
  AppliedCouponsSummary,
  ArtComment,
  ArtEngagementState,
  ArtItem,
  ArtShippingSpec,
  CategoryFilter,
  CartItem,
  OrderRecord,
  PaymentMethod,
  UserAccount,
  UserCoupon,
  UserProfileUpdateInput,
  UserRegistrationInput,
} from "./types/shop";
import {
  FirstVisitPromoModal,
  markWelcomePromoAsSeen,
} from "./components/FirstVisitPromoModal";

const assetUrl = (path: string) =>
  `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;

type MediaEntry =
  | { type: "image"; src: string }
  | { type: "video"; src: string; mobileSrc?: string }
  | { type: "vimeo"; src: string; hash?: string };

type ArtItemWithMobileMedia = Omit<ArtItem, "media"> & {
  media: MediaEntry[];
};

interface LikesModalTarget {
  source: "art" | "atelier";
  id: string | number;
  title: string;
}

type AppNotificationItem = StoreNotificationItem & {
  source?: "store" | "comment_notification" | "friend_request";
  commentNotificationId?: string;
  commentId?: string | null;
  replyId?: string | null;
  friendshipId?: string;
  requesterId?: string;
  actionLabel?: string;
};

interface FriendRequestRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted";
  created_at?: string;
}

const MOBILE_MEDIA_QUERY = "(max-width: 768px)";
const WELCOME_COUPON_TOAST_SEEN_PREFIX = "gioartes_welcome_coupon_toast_v1_";

function getInitialPageFromUrl(): "gallery" | "atelier" {
  if (typeof window === "undefined") return "gallery";
  const params = new URLSearchParams(window.location.search);
  const pageParam = params.get("page");
  if (pageParam === "atelier") return "atelier";
  if (window.location.hash.includes("atelier")) return "atelier";
  return "gallery";
}

function getInitialPostIdFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const postParam = params.get("post");
  return postParam && postParam.trim() ? postParam.trim() : null;
}

export function extractVimeoId(urlOrId: string): string | null {
  const trimmed = String(urlOrId || "").trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return trimmed;

  const match = trimmed.match(
    /(?:vimeo\.com\/(?:video\/|channels\/[^/]+\/|groups\/[^/]+\/videos\/|album\/\d+\/video\/|ondemand\/[^/]+\/)?)(\d+)/i
  );
  return match?.[1] ?? null;
}

export function getVimeoEmbedUrl(
  urlOrId: string,
  options?: { hash?: string; autoplay?: boolean }
): string | null {
  const trimmed = String(urlOrId || "").trim();
  const id = extractVimeoId(trimmed);
  if (!id) return null;

  let hash = options?.hash?.trim() || "";
  if (!hash && trimmed.includes("?")) {
    try {
      const parsed = new URL(trimmed);
      hash = parsed.searchParams.get("h") || "";
    } catch {
      // ignora URL inválida ao ler query
    }
  }

  const params = new URLSearchParams();
  if (hash) params.set("h", hash);
  params.set("dnt", "1");
  if (options?.autoplay) {
    params.set("autoplay", "1");
  }

  const queryString = params.toString();
  return `https://player.vimeo.com/video/${id}${queryString ? `?${queryString}` : ""
    }`;
}

function getIsMobileViewport(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    getIsMobileViewport()
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const mediaQueryList = window.matchMedia(MOBILE_MEDIA_QUERY);
    const handleChange = () => {
      setIsMobile(mediaQueryList.matches);
    };

    handleChange();

    if (typeof mediaQueryList.addEventListener === "function") {
      mediaQueryList.addEventListener("change", handleChange);
      return () => mediaQueryList.removeEventListener("change", handleChange);
    }

    mediaQueryList.addListener(handleChange);
    return () => mediaQueryList.removeListener(handleChange);
  }, []);

  return isMobile;
}

function resolveVideoSrc(media: MediaEntry, isMobile: boolean): string {
  if (media.type === "video" && isMobile && media.mobileSrc) {
    return media.mobileSrc;
  }
  return media.src;
}

function isCouponExpiredByDays(
  coupon: UserCoupon,
  nowMs: number = Date.now()
): boolean {
  const raw = coupon as unknown as {
    expiresAt?: string | null;
    expires_at?: string | null;
    createdAt?: string | null;
    created_at?: string | null;
  };

  if (raw.expiresAt || raw.expires_at) {
    const expMs = new Date(String(raw.expiresAt ?? raw.expires_at)).getTime();
    if (!Number.isNaN(expMs)) {
      return nowMs > expMs;
    }
  }

  const baseDate = raw.createdAt ?? raw.created_at;
  if (baseDate) {
    const createdMs = new Date(String(baseDate)).getTime();
    if (!Number.isNaN(createdMs)) {
      const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
      return nowMs > createdMs + thirtyDaysMs;
    }
  }

  return false;
}

function hasSeenWelcomeCouponToast(userId: string): boolean {
  if (typeof window === "undefined" || !userId) return false;
  try {
    return (
      window.localStorage.getItem(`${WELCOME_COUPON_TOAST_SEEN_PREFIX}${userId}`) ===
      "1"
    );
  } catch {
    return false;
  }
}

function markWelcomeCouponToastSeen(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(
      `${WELCOME_COUPON_TOAST_SEEN_PREFIX}${userId}`,
      "1"
    );
  } catch {
    // ignora erro de storage
  }
}

function getOrderTotalAmount(order: OrderRecord | undefined): number {
  if (!order) return 0;
  const candidate =
    (
      order as unknown as {
        totalValue?: number;
        total?: number;
        totalAmount?: number;
      }
    ).totalValue ??
    (order as unknown as { total?: number }).total ??
    (order as unknown as { totalAmount?: number }).totalAmount;

  if (
    typeof candidate === "number" &&
    Number.isFinite(candidate) &&
    candidate > 0
  ) {
    return candidate;
  }

  const itemsSum = Array.isArray(order.items)
    ? order.items.reduce(
      (sum, item) =>
        sum + Number(item.priceValue ?? 0) * Number(item.quantity ?? 1),
      0
    )
    : 0;
  const shippingValue = Number(
    (order as unknown as { shippingValue?: number }).shippingValue ?? 0
  );
  return Math.max(0, itemsSum + shippingValue);
}

function getXpMultiplierByPaymentMethod(order: OrderRecord | undefined): number {
  if (!order) return 1;
  const rawMethod = String(
    (
      order as unknown as {
        paymentMethod?: string;
        payment_method?: string;
      }
    ).paymentMethod ??
    (
      order as unknown as {
        paymentMethod?: string;
        payment_method?: string;
      }
    ).payment_method ??
    ""
  )
    .trim()
    .toLowerCase();

  if (rawMethod === "pix") {
    return 2;
  }

  return 1;
}

function calculateOrderXp(order: OrderRecord | undefined): number {
  const total = getOrderTotalAmount(order);
  if (!Number.isFinite(total) || total <= 0) return 0;
  const multiplier = getXpMultiplierByPaymentMethod(order);
  return Math.round(total * multiplier);
}

function isOrderPaid(order: OrderRecord | undefined): boolean {
  if (!order) return false;
  const status = String(order.status ?? "").toLowerCase();
  return status === "pago" || status === "paid" || status === "aprovado";
}

const categoryOptions: { key: CategoryFilter; label: string }[] = [
  { key: "todas", label: "Todos" },
  { key: "desenhos", label: "Desenhos" },
  { key: "mandalas", label: "Mandalas" },
  { key: "mobiles", label: "Mobiles" },
];

const initialArtItems: ArtItemWithMobileMedia[] = [
  {
    id: 12,
    title: "Desenho - Goku Super Saiyajin 3 (Emoldurado)",
    category: "desenhos",
    measures: "(A3) 29,7 cm x 42 cm",
    description:
      "Representação da ascensão energética e do despertar da força interior do personagem Goku em sua forma de Super Saiyajin 3. Cada traço e detalhe da obra simboliza a determinação, coragem e superação de limites, uma obra única para quem gosta do tema!",
    price: "R$ 780,00",
    priceValue: 780,
    status: "disponivel",
    cover: assetUrl("/artes/gokussj3.JPEG"),
    shippingSpec: {
      weightKg: 1.4,
      widthCm: 36,
      heightCm: 5,
      lengthCm: 48,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/gokussj3.JPEG") },
      { type: "image", src: assetUrl("/artes/gokussj3_2.JPEG") },
      { type: "image", src: assetUrl("/artes/gokussj3_emoldurado.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/gokussj3_video.MP4"),
        mobileSrc: assetUrl("/artes/gokussj3_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 1,
    title: "Mandala - Nossa Senhora Aparecida",
    category: "mandalas",
    measures: "80x80cm x 3mm",
    description:
      "Portal circular de fé, acolhimento e proteção espiritual pintado ponto a ponto com intenção sagrada. Nossa Senhora de Aparecida é o espelho da ternura de Deus que caminha e abraça cada filho e transforma a nossa realidade social. Ela é a mais bela inspiração para o nosso compromisso com a justiça e com a fraternidade.",
    price: "R$ 900,00",
    priceValue: 900,
    status: "disponivel",
    cover: assetUrl("/artes/nsaparecida.JPEG"),
    shippingSpec: {
      weightKg: 2.6,
      widthCm: 84,
      heightCm: 5,
      lengthCm: 84,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/nsaparecida.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/nsaparecida_video.MP4"),
        mobileSrc: assetUrl("/artes/nsaparecida_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 2,
    title: "Mandala - Iemanjá",
    category: "mandalas",
    measures: "60x60cm x 3mm",
    description:
      "Sintonizada com as águas sagradas do mar, esta mandala evoca limpeza emocional, cura profunda e proteção materna. Seus tons e formas conduzem a energia da calmaria, renovando os sentimentos e equilibrando o lar. Iemanjá rege a maternidade, a família, a proteção dos lares e o equilíbrio emocional. É a senhora que cuida, que zela, que defende os seus como uma mãe defende a cria.",
    price: "R$ 600,00",
    priceValue: 600,
    status: "disponivel",
    cover: assetUrl("/artes/iemanja.JPEG"),
    shippingSpec: {
      weightKg: 1.7,
      widthCm: 64,
      heightCm: 5,
      lengthCm: 64,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/iemanja.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/iemanja_video.MP4"),
        mobileSrc: assetUrl("/artes/iemanja_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 3,
    title: "Mandala - Mamãe Oxum",
    category: "mandalas",
    measures: "60x60cm x 3mm",
    description:
      "Canalização das águas doces que trazem prosperidade, amor-próprio e doçura para o caminho. Seu brilho simbólico desperta a abundância, a beleza interior e a delicadeza das energias que nutrem a alma. Oxum, a senhora das cachoeiras, da maternidade e da doçura, é a mãe que protege, que acalenta e que ensina com amor.",
    price: "R$ 600,00",
    priceValue: 600,
    status: "vendida",
    cover: assetUrl("/artes/mamaeoxum.JPEG"),
    shippingSpec: {
      weightKg: 1.7,
      widthCm: 64,
      heightCm: 5,
      lengthCm: 64,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/mamaeoxum.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/mamaeoxum_video.MP4"),
        mobileSrc: assetUrl("/artes/mamaeoxum_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 4,
    title: "Mandala - Maria Madalena",
    category: "mandalas",
    measures: "60x60cm x 3mm",
    description:
      "Obra inspirada no sagrado feminino, na sabedoria ancestral e no poder da transformação interior. Irradia coragem, compaixão e verdade espiritual, acolhendo quem busca conexão profunda com a própria essência. Maria Madalena é símbolo de fé inabalável, arrependimento e missão, mostrando que a graça de Deus pode transformar completamente a vida, independentemente do passado",
    price: "R$ 600,00",
    priceValue: 600,
    status: "disponivel",
    cover: assetUrl("/artes/mariamadalena.JPEG"),
    shippingSpec: {
      weightKg: 1.7,
      widthCm: 64,
      heightCm: 5,
      lengthCm: 64,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/mariamadalena.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/mariamadalena_video.MP4"),
        mobileSrc: assetUrl("/artes/mariamadalena_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 5,
    title: "Mandala - Exú Tranca Ruas",
    category: "mandalas",
    measures: "55x55cm x 3mm",
    description:
      "Guardião dos caminhos e da proteção firme, esta mandala simboliza abertura de estradas e firmeza espiritual. Sua vibração atua como escudo energético, trazendo clareza, justiça e direcionamento seguro.",
    price: "R$ 580,00",
    priceValue: 580,
    status: "disponivel",
    cover: assetUrl("/artes/exutrancaruas.JPEG"),
    shippingSpec: {
      weightKg: 1.5,
      widthCm: 59,
      heightCm: 5,
      lengthCm: 59,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/exutrancaruas.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/exutrancaruas_video.MP4"),
        mobileSrc: assetUrl("/artes/exutrancaruas_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 6,
    title: "Mobile - Orixás & Elementos da Natureza",
    category: "mobiles",
    measures: "80cm de altura - 10x10cm cada peça",
    description:
      "Um elo sutil entre o céu e a terra que movimenta as forças da natureza e a energia dos Orixás. Cada face honra o equilíbrio elemental, purificando o ambiente com leveza, movimento e ancestralidade.",
    price: "R$ 480,00",
    priceValue: 480,
    status: "disponivel",
    cover: assetUrl("/artes/mobileorixas_frente.JPEG"),
    shippingSpec: {
      weightKg: 0.9,
      widthCm: 24,
      heightCm: 14,
      lengthCm: 32,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/mobileorixas_frente.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/mobileorixas_frente_video.MP4"),
        mobileSrc: assetUrl("/artes/mobileorixas_frente_video_mobile.mp4"),
      },
      { type: "image", src: assetUrl("/artes/mobileorixas_verso.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/mobileorixas_verso_video.MP4"),
        mobileSrc: assetUrl("/artes/mobileorixas_verso_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 7,
    title: "Mobile - Fraternidade Branca & os 7 Chakras",
    category: "mobiles",
    measures: "110cm de altura - 9x9cm cada peça",
    description:
      "Instrumento de alinhamento energético que integra os sete centros de força à luz dos Mestres Ascensionados. Ao girar suavemente, harmoniza os corpos sutis e favorece a elevação espiritual e a meditação.",
    price: "R$ 800,00",
    priceValue: 800,
    status: "vendida",
    cover: assetUrl("/artes/mobilefraternidadebranca_frente.JPEG"),
    shippingSpec: {
      weightKg: 1.1,
      widthCm: 26,
      heightCm: 16,
      lengthCm: 36,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      {
        type: "image",
        src: assetUrl("/artes/mobilefraternidadebranca_frente.JPEG"),
      },
      {
        type: "video",
        src: assetUrl("/artes/mobilefraternidadebranca_frente_video.MP4"),
        mobileSrc: assetUrl(
          "/artes/mobilefraternidadebranca_frente_video_mobile.mp4"
        ),
      },
      {
        type: "image",
        src: assetUrl("/artes/mobilefraternidadebranca_verso.JPEG"),
      },
      {
        type: "video",
        src: assetUrl("/artes/mobilefraternidadebranca_verso_video.MP4"),
        mobileSrc: assetUrl(
          "/artes/mobilefraternidadebranca_verso_video_mobile.mp4"
        ),
      },
    ],
  },
  {
    id: 8,
    title: "Desenho - Cavalo (Emoldurado)",
    category: "desenhos",
    measures: "(A4) 21 cm x 29,7 cm",
    description:
      "Arquétipo de liberdade, nobreza e força em movimento contínuo. Cada linha captura o espírito indomável do animal de poder, inspirando coragem, determinação e confiança para seguir o próprio destino.",
    price: "R$ 520,00",
    priceValue: 520,
    status: "disponivel",
    cover: assetUrl("/artes/cavalo.JPEG"),
    shippingSpec: {
      weightKg: 0.95,
      widthCm: 27,
      heightCm: 5,
      lengthCm: 36,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/cavalo.JPEG") },
      { type: "image", src: assetUrl("/artes/cavalo_emoldurado.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/cavalo_video.MP4"),
        mobileSrc: assetUrl("/artes/cavalo_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 9,
    title: "Desenho - Canarinho (Emoldurado)",
    category: "desenhos",
    measures: "(A3) 29,7 cm x 42 cm",
    description:
      "Mensageiro da alegria, da leveza e das boas vibrações que anunciam um novo ciclo. Sua energia solar ilumina o ambiente, despertando criatividade, esperança e a harmonia da expressão verdadeira.",
    price: "R$ 420,00",
    priceValue: 420,
    status: "disponivel",
    cover: assetUrl("/artes/canarinho.JPEG"),
    shippingSpec: {
      weightKg: 1.35,
      widthCm: 36,
      heightCm: 5,
      lengthCm: 48,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/canarinho.JPEG") },
      { type: "image", src: assetUrl("/artes/canarinho_emoldurado.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/canarinho_video.MP4"),
        mobileSrc: assetUrl("/artes/canarinho_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 10,
    title: "Desenho - Águia (Emoldurado)",
    category: "desenhos",
    measures: "(A3) 29,7 cm x 42 cm",
    description:
      "Símbolo da visão elevada e da conexão direta com o plano espiritual. A águia convida a enxergar além das ilusões do cotidiano, trazendo clareza mental, foco e coragem para alçar voos maiores.",
    price: "R$ 600,00",
    priceValue: 600,
    status: "disponivel",
    cover: assetUrl("/artes/aguia.JPEG"),
    shippingSpec: {
      weightKg: 1.35,
      widthCm: 36,
      heightCm: 5,
      lengthCm: 48,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/aguia.JPEG") },
      { type: "image", src: assetUrl("/artes/aguia_emoldurada.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/aguia_video.MP4"),
        mobileSrc: assetUrl("/artes/aguia_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 11,
    title: "Desenho - Ganesha (Emoldurado)",
    category: "desenhos",
    measures: "(A3) 29,7 cm x 42 cm",
    description:
      "Invocação de sabedoria, prosperidade e remoção de obstáculos nos caminhos materiais e espirituais. Uma obra que ancora proteção, inteligência intuitiva e boas energias para novos começos.",
    price: "R$ 900,00",
    priceValue: 900,
    status: "vendida",
    cover: assetUrl("/artes/ganesha.JPEG"),
    shippingSpec: {
      weightKg: 1.4,
      widthCm: 36,
      heightCm: 5,
      lengthCm: 48,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [
      { type: "image", src: assetUrl("/artes/ganesha.JPEG") },
      {
        type: "video",
        src: assetUrl("/artes/ganesha_video.MP4"),
        mobileSrc: assetUrl("/artes/ganesha_video_mobile.mp4"),
      },
    ],
  },
  {
    id: 13,
    title: "Mandala - Arcanjo Miguel",
    category: "mandalas",
    measures: "60x60cm x 3mm",
    description:
      "Símbolo de proteção, coragem e direção espiritual, esta mandala irradia firmeza e equilíbrio para o espaço. O Arcanjo Miguel representa a defesa das energias, o discernimento nos caminhos e a força serena que afasta o que não soma. Uma obra criada para ancorar paz, firmeza e proteção no ambiente.",
    price: "R$ 600,00",
    priceValue: 600,
    status: "vendida",
    cover: assetUrl("/artes/arcanjo_miguel.JPEG"),
    shippingSpec: {
      weightKg: 1.7,
      widthCm: 64,
      heightCm: 5,
      lengthCm: 64,
      format: "box",
      declaredValue: true,
      isFragile: true,
    },
    media: [{ type: "image", src: assetUrl("/artes/arcanjo_miguel.JPEG") }],
  },
];

type AtelierPostWithAuthor = AtelierPost & {
  userId?: string;
};

const initialAtelierPosts: AtelierPostWithAuthor[] = [
  {
    id: "2",
    title: "Finalizando o Chico Xavier (falta só o fundo agora!)",
    userId: "usr_1798133597018_e8yxz",
    description: "Terminei o Chico Xavier, agora só falta o fundo. Assista o processo da continuação do desenho do Chico neste vídeo inédito =D.",
    publishedAt: "01/01/2027",
    author: "Giovanni Vittorazze",
    media: [
      {
        id: "m-vimeo-1",
        type: "vimeo" as const,
        src: "https://vimeo.com/1259146801?share=copy",
        alt: "Vídeo do processo no Vimeo",
      },
    ],
  },
  {
    id: "1",
    title: "Novo desenho em andamento do nosso amado Chico Xavier",
    userId: "usr_1798133597018_e8yxz",
    description:
      "Comecei esta nova obra, do nosso amado Chico Xavier, e estou muito animado com o processo. Cada traço é feito com muito carinho e dedicação, buscando capturar a essência do espírito de Chico Xavier. Em breve mais detalhes e imagens do progresso desta obra incrível. Fiquem ligados para acompanhar cada etapa deste trabalho especial.",
    publishedAt: "24/12/2026",
    author: "Giovanni Vittorazze",
    media: [
      {
        id: "m-1",
        type: "image",
        src: assetUrl("/artes/chico_1.JPEG"),
        alt: "Esboço e início do sombreamento",
      },
      {
        id: "m-2",
        type: "image",
        src: assetUrl("/artes/chico_2.JPEG"),
        alt: "Finalizado o rosto do Chico",
      },
      {
        id: "m-3",
        type: "image",
        src: assetUrl("/artes/chico_3.JPEG"),
        alt: "Começando o terno",
      },
    ],
  }
];

function CartIconSvg() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="9" cy="21" r="1.5" />
      <circle cx="20" cy="21" r="1.5" />
      <path d="M2.5 3h3l2.2 11.2a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
    </svg>
  );
}

function BellIconSvg() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function CommentBubbleIconSvg() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

interface CommentNotificationRow {
  id: string;
  recipient_user_id: string;
  actor_user_id: string;
  actor_name: string;
  actor_avatar?: string | null;
  type: "like" | "reply";
  post_id: string;
  comment_id: string;
  reply_id?: string | null;
  preview_text?: string | null;
  is_read: boolean;
  created_at: string;
}

function mapCommentNotificationRow(
  row: CommentNotificationRow
): AppNotificationItem {
  const isReply = row.type === "reply";
  const actor = String(row.actor_name || "Alguém").trim();
  const preview = String(row.preview_text || "").trim();

  return {
    id: `cnotif_${String(row.id)}`,
    type: "atelier",
    title: isReply
      ? `${actor} respondeu ao seu comentário`
      : `${actor} curtiu seu comentário`,
    message: isReply
      ? preview || "Clique para abrir e visualizar a resposta."
      : "Clique para abrir o comentário.",
    targetPage: "atelier",
    artId: null,
    postId: String(row.post_id),
    createdAt: row.created_at || new Date().toISOString(),
    source: "comment_notification",
    commentNotificationId: String(row.id),
    commentId: String(row.comment_id),
    replyId: row.reply_id ? String(row.reply_id) : null,
  };
}

async function mapPendingFriendRequestsToNotifications(
  userId: string
): Promise<AppNotificationItem[]> {
  const { data, error } = await supabase
    .from("friendships")
    .select("id, requester_id, addressee_id, status, created_at")
    .eq("addressee_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (error || !Array.isArray(data) || data.length === 0) {
    return [];
  }

  const rows = data as FriendRequestRow[];
  const requesterIds = Array.from(
    new Set(rows.map((r) => String(r.requester_id)).filter(Boolean))
  );

  let namesById: Record<string, string> = {};
  if (requesterIds.length > 0) {
    const { data: profilesData } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", requesterIds);

    if (Array.isArray(profilesData)) {
      for (const p of profilesData) {
        namesById[String(p.id)] =
          String(p.full_name || "Membro").trim() || "Membro";
      }
    }
  }

  return rows.map((row) => {
    const reqId = String(row.requester_id);
    const actorName = namesById[reqId] || "Um membro";
    return {
      id: `freq_${String(row.id)}`,
      type: "atelier",
      title: `${actorName} enviou uma solicitação de amizade`,
      message: "Clique para abrir o Perfil de usuário e aceitar ou recusar.",
      targetPage: "gallery",
      artId: null,
      postId: null,
      createdAt: row.created_at || new Date().toISOString(),
      source: "friend_request",
      friendshipId: String(row.id),
      requesterId: reqId,
      actionLabel: "Perfil de usuário",
    };
  });
}

export function App() {
  const [checkInState, setCheckInState] = useState<CheckInState | null>(null);
  const [checkInModalOpen, setCheckInModalOpen] = useState(false);
  const [checkInSubmitting, setCheckInSubmitting] = useState(false);
  const [checkInFeedback, setCheckInFeedback] = useState<string | null>(null);

  const [adminNotifyModalOpen, setAdminNotifyModalOpen] = useState(false);
  const [adminShippingModalOpen, setAdminShippingModalOpen] = useState(false);

  const isMobileViewport = useIsMobileViewport();
  const [activePage, setActivePage] = useState<"gallery" | "atelier">(() =>
    getInitialPageFromUrl()
  );
  const [atelierFocusTarget, setAtelierFocusTarget] =
    useState<AtelierCommentFocusTarget | null>(null);
  const [hamburgerOpen, setHamburgerOpen] = useState(false);
  const hamburgerRef = useRef<HTMLDivElement | null>(null);

  const [artistInfoOpen, setArtistInfoOpen] = useState(false);
  const [sidebarReviewsExpanded, setSidebarReviewsExpanded] = useState(false);

  const [arts, setArts] = useState<ArtItemWithMobileMedia[]>(initialArtItems);
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("todas");
  const [selectedArt, setSelectedArt] = useState<ArtItemWithMobileMedia | null>(
    null
  );
  const [mediaIndex, setMediaIndex] = useState<number>(0);

  const [isAdmin, setIsAdmin] = useState<boolean>(() => db.isAdminLoggedIn());
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [userCoupons, setUserCoupons] = useState<UserCoupon[]>([]);
  const [acceptedFriendsCount, setAcceptedFriendsCount] = useState<number>(0);
  const [selectedDiscountCouponId, setSelectedDiscountCouponId] =
    useState<string>("");
  const [selectedShippingCouponId, setSelectedShippingCouponId] =
    useState<string>("");
  const [couponsModalOpen, setCouponsModalOpen] = useState(false);
  const [claimingInstagramCoupon, setClaimingInstagramCoupon] = useState(false);
  const [couponToastQueue, setCouponToastQueue] = useState<UserCoupon[]>([]);
  const [paidEntriesForAdmin, setPaidEntriesForAdmin] = useState<
    Array<{ order: OrderRecord; buyer: UserAccount | null }>
  >([]);

  const [likesCountByArt, setLikesCountByArt] = useState<Record<number, number>>(
    {}
  );
  const [likedArtIds, setLikedArtIds] = useState<number[]>([]);
  const [commentsByArt, setCommentsByArt] = useState<
    Record<number, ArtComment[]>
  >({});
  const [commentsArt, setCommentsArt] = useState<ArtItem | null>(null);
  const [likesModalTarget, setLikesModalTarget] = useState<LikesModalTarget | null>(
    null
  );

  const [userXp, setUserXp] = useState<number>(0);
  const [userLevel, setUserLevel] = useState<number>(0);
  const [visitedProfileUserId, setVisitedProfileUserId] = useState<
    string | null
  >(null);
  const [xpToast, setXpToast] = useState<AwardXpFeedback | null>(null);
  const [rightXpToast, setRightXpToast] = useState<XpToastPayload | null>(null);

  const [storeReviews, setStoreReviews] = useState<OrderReview[]>([]);
  const [reviewsModalArt, setReviewsModalArt] = useState<ArtItem | null>(null);

  const [unreadNotifications, setUnreadNotifications] = useState<
    AppNotificationItem[]
  >([]);
  const [updatePopupOpen, setUpdatePopupOpen] = useState(false);
  const [pushStatusMessage, setPushStatusMessage] = useState<string | null>(
    null
  );
  const [isPushEnabled, setIsPushEnabled] = useState(false);

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalMode, setAccountModalMode] =
    useState<AccountModalMode>("login");
  const [cartModalOpen, setCartModalOpen] = useState(false);
  const [ordersModalOpen, setOrdersModalOpen] = useState(false);
  const [adminOrdersModalOpen, setAdminOrdersModalOpen] = useState(false);

  useEffect(() => {
    const targetPostId = getInitialPostIdFromUrl();
    if (!targetPostId) return;

    setActivePage("atelier");

    const timer = window.setTimeout(() => {
      const targetEl =
        document.querySelector(`[data-post-id="${targetPostId}"]`) ||
        document.getElementById(`atelier-post-${targetPostId}`);
      if (targetEl instanceof HTMLElement) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setAccountModalMode("reset");
        setAccountModalOpen(true);
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  const refreshAcceptedFriendsCount = useCallback(async (userId: string) => {
    const cleanId = String(userId || "").trim();
    if (!cleanId) {
      setAcceptedFriendsCount(0);
      return;
    }

    try {
      const { data } = await supabase
        .from("friendships")
        .select("id")
        .eq("status", "accepted")
        .or(`requester_id.eq.${cleanId},addressee_id.eq.${cleanId}`);

      setAcceptedFriendsCount(Array.isArray(data) ? data.length : 0);
    } catch {
      // mantém contagem atual em caso de falha transitória
    }
  }, []);

  const fetchAllUnreadNotifications = async (
    userId: string
  ): Promise<AppNotificationItem[]> => {
    const [storeList, commentRes, friendRequestsList] = await Promise.all([
      fetchUnreadStoreNotifications(userId),
      supabase
        .from("comment_notifications")
        .select(
          "id, recipient_user_id, actor_user_id, actor_name, actor_avatar, type, post_id, comment_id, reply_id, preview_text, is_read, created_at"
        )
        .eq("recipient_user_id", userId)
        .eq("is_read", false)
        .order("created_at", { ascending: false }),
      mapPendingFriendRequestsToNotifications(userId),
    ]);

    const friendRequestIds = new Set(
      friendRequestsList.map((f) => String(f.friendshipId || ""))
    );

    const mappedStore: AppNotificationItem[] = storeList
      .filter((n) => {
        const msg = String(n.message || "");
        const match = msg.match(/\((fr_[a-zA-Z0-9_-]+)\)/);
        if (match && friendRequestIds.has(match[1])) {
          return false;
        }
        return true;
      })
      .map((n) => ({
        ...n,
        source: "store",
      }));

    const mappedComments: AppNotificationItem[] =
      !commentRes.error && Array.isArray(commentRes.data)
        ? (commentRes.data as CommentNotificationRow[]).map(
          mapCommentNotificationRow
        )
        : [];

    return [...friendRequestsList, ...mappedComments, ...mappedStore].sort(
      (a, b) =>
        String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );
  };

  useEffect(() => {
    if (!currentUser || isAdmin) {
      setCheckInState(null);
      setCheckInModalOpen(false);
      return;
    }

    let active = true;
    const checkNow = async (openIfAvailable: boolean) => {
      const state = await fetchCheckInState(currentUser.id);
      if (!active) return;
      setCheckInState(state);
      if (openIfAvailable && canCheckInToday(state)) {
        setCheckInFeedback(null);
        setCheckInModalOpen(true);
      }
    };

    void checkNow(true);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkNow(true);
      }
    }, 60_000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [currentUser, isAdmin]);

  const handlePerformCheckIn = async () => {
    if (!currentUser || checkInSubmitting) return;
    setCheckInSubmitting(true);
    try {
      const res = await performDailyCheckIn(currentUser.id);
      setCheckInState(res.state);
      if (res.ok && res.xpEarned > 0) {
        setCheckInFeedback(
          `Check-in feito! Você ganhou +${res.xpEarned} EXP (sequência: ${res.state.streakDays
          } ${res.state.streakDays === 1 ? "dia" : "dias"}).`
        );
        const todayKey = getLocalDateKey();
        const xpRes = await grantXpForAction(
          currentUser.id,
          "daily_checkin",
          `checkin_${currentUser.id}_${todayKey}`,
          res.xpEarned
        );
        handleXpFeedback(xpRes);
      } else if (res.message) {
        setCheckInFeedback(res.message);
      }
    } finally {
      setCheckInSubmitting(false);
    }
  };

  useEffect(() => {
    if (!updatePopupOpen || typeof document === "undefined") return;

    const relabelFriendRequestButtons = () => {
      const dialog = document.querySelector('[role="dialog"]');
      if (!dialog) return;
      const buttons = dialog.querySelectorAll("button");
      buttons.forEach((btn) => {
        const txt = (btn.textContent || "").trim();
        if (txt === "Abrir atelier") {
          const cardText = (
            btn.parentElement?.parentElement?.textContent || ""
          ).toLowerCase();
          if (cardText.includes("solicitação de amizade")) {
            btn.textContent = "Perfil de usuário";
          }
        }
      });
    };

    const timer = window.setTimeout(relabelFriendRequestButtons, 0);
    const observer = new MutationObserver(relabelFriendRequestButtons);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [updatePopupOpen, unreadNotifications]);

  const hasCompletedFirstPurchase = useMemo(
    () => orders.some((order) => isOrderPaid(order)),
    [orders]
  );

  const availableDiscountCoupons = useMemo(() => {
    return userCoupons.filter(
      (c) =>
        c.status === "available" &&
        c.type === "discount" &&
        !isCouponExpiredByDays(c) &&
        (!c.firstPurchaseOnly || !hasCompletedFirstPurchase)
    );
  }, [userCoupons, hasCompletedFirstPurchase]);

  const availableShippingCoupons = useMemo(
    () =>
      userCoupons.filter(
        (c) =>
          c.status === "available" &&
          c.type === "shipping" &&
          !isCouponExpiredByDays(c)
      ),
    [userCoupons]
  );

  const applyEngagementState = (state: ArtEngagementState) => {
    setLikesCountByArt(state.likesCountByArt);
    setLikedArtIds(state.likedArtIds);
    setCommentsByArt(state.commentsByArt);
  };

  const refreshStoreReviews = async () => {
    const loadedReviews = await fetchStoreReviews(30);
    setStoreReviews(loadedReviews);
  };

  const syncCouponsForUser = useCallback(
    async (
      userId: string,
      options?: {
        showWelcomeToastIfAvailable?: boolean;
        birthDate?: string | null;
      }
    ) => {
      const cleanId = String(userId || "").trim();
      if (!cleanId) return [] as UserCoupon[];

      const listAfterWelcome = await grantWelcomeSignupCoupon(cleanId);
      const { coupons: listAfterBirthday, grantedCoupon: birthdayCoupon } =
        await grantBirthdayCouponIfEligible({
          userId: cleanId,
          birthDate: options?.birthDate,
        });

      const list = listAfterBirthday.length > 0 ? listAfterBirthday : listAfterWelcome;

      setUserCoupons((prev) => {
        if (list.length === 0) return prev;
        const byId = new Map<string, UserCoupon>();
        for (const item of prev) byId.set(item.id, item);
        for (const item of list) byId.set(item.id, item);
        return Array.from(byId.values());
      });

      const validWelcomeCoupons = list.filter(
        (c) =>
          c.status === "available" &&
          c.type === "discount" &&
          c.sourceKey === "welcome_signup" &&
          !isCouponExpiredByDays(c)
      );

      if (
        options?.showWelcomeToastIfAvailable &&
        validWelcomeCoupons.length > 0 &&
        !hasSeenWelcomeCouponToast(cleanId)
      ) {
        markWelcomeCouponToastSeen(cleanId);
        setCouponToastQueue((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          const fresh = validWelcomeCoupons.filter(
            (c) => !existingIds.has(c.id)
          );
          return fresh.length > 0 ? [...prev, ...fresh] : prev;
        });
      }

      if (birthdayCoupon && !isCouponExpiredByDays(birthdayCoupon)) {
        setCouponToastQueue((prev) => {
          if (prev.some((x) => x.id === birthdayCoupon.id)) return prev;
          return [...prev, birthdayCoupon];
        });
      }

      return list;
    },
    []
  );

  const syncUserCouponsForLevel = async (
    userId: string,
    levelValue: number
  ) => {
    const { coupons, newlyGranted } = await grantLevelCouponsUpTo(
      userId,
      levelValue
    );
    setUserCoupons((prev) => {
      const byId = new Map<string, UserCoupon>();
      for (const item of prev) byId.set(item.id, item);
      for (const item of coupons) byId.set(item.id, item);
      return Array.from(byId.values());
    });
    const validNewlyGranted = newlyGranted.filter(
      (c) => !isCouponExpiredByDays(c)
    );
    if (validNewlyGranted.length > 0) {
      setCouponToastQueue((prev) => [...prev, ...validNewlyGranted]);
    }
  };

  const handleClaimInstagramCoupon = async () => {
    if (!currentUser || claimingInstagramCoupon) return;
    setClaimingInstagramCoupon(true);
    try {
      const result = await grantInstagramFollowCoupon(currentUser.id);
      setUserCoupons(result.coupons);
      if (result.grantedCoupon && !isCouponExpiredByDays(result.grantedCoupon)) {
        setCouponToastQueue((prev) => [...prev, result.grantedCoupon!]);
      }
    } finally {
      setClaimingInstagramCoupon(false);
    }
  };

  const fetchMyLevelProfile = async (userId: string) => {
    const { data } = await supabase
      .from("profiles")
      .select("xp, level")
      .eq("id", userId)
      .maybeSingle();

    if (data) {
      const nextXp = Math.max(0, Number(data.xp ?? 0));
      const nextLevel = Math.max(0, Number(data.level ?? 0));
      setUserXp(nextXp);
      setUserLevel(nextLevel);
      await syncUserCouponsForLevel(userId, nextLevel);
    }
  };

  const handleXpFeedback = (feedback: AwardXpFeedback) => {
    if (!feedback.awarded) return;
    const normalizedXpAdded = Number(feedback.xpAdded ?? 0);
    const normalizedNewXp = Math.max(0, Number(feedback.newXp ?? 0));
    const normalizedNewLevel = Math.max(0, Number(feedback.newLevel ?? 0));

    setUserXp(normalizedNewXp);
    setUserLevel(normalizedNewLevel);

    if (currentUser && normalizedNewLevel > 0) {
      void syncUserCouponsForLevel(currentUser.id, normalizedNewLevel);
    }

    if (normalizedXpAdded > 0) {
      setXpToast({
        ...feedback,
        xpAdded: normalizedXpAdded,
        newXp: normalizedNewXp,
        newLevel: normalizedNewLevel,
      });
    }

    setRightXpToast({
      id: `xp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      xpGained: normalizedXpAdded,
      newXp: normalizedNewXp,
      newLevel: normalizedNewLevel,
      reason:
        feedback.titleToastText ||
        (normalizedXpAdded < 0 ? "Perdeu EXP" : "Ganhou EXP"),
    });
  };

  const grantPurchaseXp = async (order: OrderRecord | undefined) => {
    if (!currentUser || !order) return;
    const xpAmount = calculateOrderXp(order);
    if (xpAmount <= 0) return;

    const xpRes = await grantXpForAction(
      currentUser.id,
      "purchase_approved",
      `order_${order.id}`,
      xpAmount
    );
    handleXpFeedback(xpRes);
  };

  const refundPurchaseXp = async (order: OrderRecord | undefined) => {
    if (!currentUser || !order || !isOrderPaid(order)) return;
    const xpAmount = calculateOrderXp(order);
    if (xpAmount <= 0) return;

    const xpRes = await grantXpForAction(
      currentUser.id,
      "purchase_refunded",
      `order_${order.id}`,
      xpAmount
    );
    handleXpFeedback(xpRes);
  };

  const handleAtelierProfileXpUpdated = (nextXp: number, nextLevel: number) => {
    const cleanXp = Math.max(0, Number(nextXp ?? 0));
    const cleanLevel = Math.max(0, Number(nextLevel ?? 0));
    setUserXp(cleanXp);
    setUserLevel(cleanLevel);
    if (currentUser && cleanLevel > 0) {
      void syncUserCouponsForLevel(currentUser.id, cleanLevel);
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleExternalLevelToast = (event: Event) => {
      const detail = (event as CustomEvent<AwardXpFeedback | null>).detail;
      if (detail?.awarded && Number(detail.xpAdded ?? 0) > 0) {
        setXpToast(detail);
      }
    };
    window.addEventListener("gioartes:level-toast", handleExternalLevelToast);
    return () => {
      window.removeEventListener(
        "gioartes:level-toast",
        handleExternalLevelToast
      );
    };
  }, []);

  useEffect(() => {
    if (!currentUser || typeof window === "undefined") return;
    const handleXpChanged = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          userId?: string;
          xp?: number;
          level?: number;
          deltaXp?: number;
        }>
      ).detail;
      if (detail?.userId === currentUser.id && typeof detail.xp === "number") {
        setUserXp(detail.xp);
        setUserLevel(
          typeof detail.level === "number"
            ? detail.level
            : Math.max(0, Number(detail.level ?? 0))
        );
        if (typeof detail.deltaXp === "number" && detail.deltaXp !== 0) {
          setRightXpToast({
            id: `friend_xp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            xpGained: detail.deltaXp,
            newXp: detail.xp,
            newLevel: detail.level ?? userLevel,
            reason: detail.deltaXp > 0 ? "Amizade aceita" : "Amizade desfeita",
          });
        }
      }
    };
    window.addEventListener("gioartes:xp-changed", handleXpChanged);
    return () => {
      window.removeEventListener("gioartes:xp-changed", handleXpChanged);
    };
  }, [currentUser, userLevel]);

  useEffect(() => {
    if (!xpToast) return;
    const timer = window.setTimeout(() => setXpToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [xpToast]);

  useEffect(() => {
    ensureServiceWorkerRegistration().catch(() => { });
    isPushSubscribedOnDevice().then(setIsPushEnabled);
  }, []);

  useEffect(() => {
    let active = true;

    (async () => {
      const loadedArts = await db.getArts(initialArtItems as ArtItem[]);
      const loadedUser = await db.getCurrentUser();
      const loadedCart = loadedUser ? await db.getCart(loadedUser.id) : [];
      const loadedOrders = loadedUser
        ? await db.getOrdersByUser(loadedUser.id)
        : [];
      const loadedAdminOrders = db.isAdminLoggedIn()
        ? await db.getAllPaidOrdersWithUsers()
        : [];
      const engagement = await db.getArtsEngagement(loadedUser?.id ?? null);
      const loadedReviews = await fetchStoreReviews(30);

      if (!active) return;

      const mobileSrcByArtMedia = new Map<string, string>();
      for (const art of initialArtItems) {
        for (const m of art.media) {
          if (m.type === "video" && m.mobileSrc) {
            mobileSrcByArtMedia.set(`${art.id}:${m.src}`, m.mobileSrc);
          }
        }
      }

      const mergedArts: ArtItemWithMobileMedia[] = (
        loadedArts as ArtItemWithMobileMedia[]
      ).map((art) => ({
        ...art,
        shippingSpec: resolveArtShippingSpec(art.shippingSpec),
        media: art.media.map((m) => {
          if (m.type === "video") {
            return {
              ...m,
              mobileSrc:
                m.mobileSrc ?? mobileSrcByArtMedia.get(`${art.id}:${m.src}`),
            };
          }
          return m;
        }),
      }));

      setArts(mergedArts);
      setCurrentUser(loadedUser);
      setCartItems(loadedCart);
      setOrders(loadedOrders);
      setPaidEntriesForAdmin(loadedAdminOrders);
      applyEngagementState(engagement);
      setStoreReviews(loadedReviews);

      if (loadedUser) {
        const [unread, subscribed] = await Promise.all([
          fetchAllUnreadNotifications(loadedUser.id),
          isPushSubscribedOnDevice(),
          syncCouponsForUser(loadedUser.id, {
            showWelcomeToastIfAvailable: true,
            birthDate: loadedUser.birthDate,
          }),
          fetchMyLevelProfile(loadedUser.id),
          refreshAcceptedFriendsCount(loadedUser.id),
        ]);
        if (!active) return;
        setUnreadNotifications(unread);
        setIsPushEnabled(subscribed);
        if (unread.length > 0) {
          setPushStatusMessage(null);
          setUpdatePopupOpen(true);
        }
      } else {
        setAcceptedFriendsCount(0);
        const subscribed = await isPushSubscribedOnDevice();
        if (active) setIsPushEnabled(subscribed);
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshAcceptedFriendsCount, syncCouponsForUser]);

  useEffect(() => {
    if (!currentUser || isAdmin || typeof window === "undefined") return;

    const refreshFriendNotifs = () => {
      void fetchAllUnreadNotifications(currentUser.id).then((updatedList) => {
        setUnreadNotifications(updatedList);
      });
      void refreshAcceptedFriendsCount(currentUser.id);
    };

    window.addEventListener("gioartes:friend-request-sent", refreshFriendNotifs);
    window.addEventListener("gioartes:friendships-updated", refreshFriendNotifs);

    return () => {
      window.removeEventListener(
        "gioartes:friend-request-sent",
        refreshFriendNotifs
      );
      window.removeEventListener(
        "gioartes:friendships-updated",
        refreshFriendNotifs
      );
    };
  }, [currentUser, isAdmin, refreshAcceptedFriendsCount]);

  useEffect(() => {
    if (!currentUser || isAdmin) return;

    const channel = supabase.channel(`store-notifs-${currentUser.id}`);

    channel.on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "store_notifications",
      },
      (payload) => {
        const row = (payload as {
          new?: {
            id?: string;
            type?: "artwork" | "atelier";
            title?: string;
            message?: string;
            target_page?: "gallery" | "atelier";
            art_id?: number | null;
            post_id?: string | null;
            created_at?: string;
          };
        }).new;
        if (!row?.id || !row?.title) return;

        const msg = String(row.message || "");
        if (msg.includes("(fr_")) return;

        const newItem: AppNotificationItem = {
          id: row.id,
          type: row.type === "atelier" ? "atelier" : "artwork",
          title: row.title,
          message: row.message || "",
          targetPage: row.target_page === "atelier" ? "atelier" : "gallery",
          artId: row.art_id ?? null,
          postId: row.post_id ?? null,
          createdAt: row.created_at || new Date().toISOString(),
          source: "store",
        };

        setUnreadNotifications((prev) => {
          if (prev.some((item) => item.id === newItem.id)) return prev;
          return [newItem, ...prev];
        });
        setPushStatusMessage(null);
        setUpdatePopupOpen(true);
      }
    );

    channel.on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "comment_notifications",
        filter: `recipient_user_id=eq.${currentUser.id}`,
      },
      (payload) => {
        const row = (payload as unknown as { new?: CommentNotificationRow }).new;
        if (!row?.id || row.is_read) return;

        const mapped = mapCommentNotificationRow(row);
        setUnreadNotifications((prev) => {
          if (prev.some((item) => item.id === mapped.id)) return prev;
          return [mapped, ...prev];
        });
      }
    );

    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "friendships",
        filter: `addressee_id=eq.${currentUser.id}`,
      },
      async (payload) => {
        const eventType = String(
          (payload as { eventType?: string }).eventType || ""
        );
        const [updatedList] = await Promise.all([
          fetchAllUnreadNotifications(currentUser.id),
          refreshAcceptedFriendsCount(currentUser.id),
        ]);
        setUnreadNotifications(updatedList);

        if (eventType === "INSERT") {
          setPushStatusMessage(null);
          setUpdatePopupOpen(true);
        }

        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("gioartes:friendships-updated"));
        }
      }
    );

    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "friendships",
        filter: `requester_id=eq.${currentUser.id}`,
      },
      async () => {
        await refreshAcceptedFriendsCount(currentUser.id);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("gioartes:friendships-updated"));
        }
      }
    );

    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser, isAdmin, refreshAcceptedFriendsCount]);

  const atelierPostsWithAuthor = useMemo<AtelierPostWithAuthor[]>(
    () =>
      initialAtelierPosts.map((post) => {
        if (post.userId) return post;
        const sameNameAsCurrentUser =
          currentUser &&
          post.author.trim().toLowerCase() ===
          currentUser.fullName.trim().toLowerCase();
        return {
          ...post,
          userId: sameNameAsCurrentUser ? currentUser.id : undefined,
        };
      }),
    [currentUser]
  );

  const reviewsByArtId = useMemo(() => {
    const map: Record<string, OrderReview[]> = {};
    for (const review of storeReviews) {
      if (!review.artwork_id) continue;
      const key = String(review.artwork_id);
      if (!map[key]) map[key] = [];
      map[key].push(review);
    }
    return map;
  }, [storeReviews]);

  const storeReviewSummary = useMemo(
    () => calculateReviewSummary(storeReviews),
    [storeReviews]
  );

  const visibleArts =
    selectedCategory === "todas"
      ? arts
      : arts.filter((art) => art.category === selectedCategory);

  const totalCartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const openArt = (art: ArtItemWithMobileMedia) => {
    setSelectedArt(art);
    setMediaIndex(0);
  };

  const closeViewer = () => {
    setSelectedArt(null);
    setMediaIndex(0);
  };

  const goNext = () => {
    if (!selectedArt) return;
    setMediaIndex((prev) =>
      prev < selectedArt.media.length - 1 ? prev + 1 : 0
    );
  };

  const goPrev = () => {
    if (!selectedArt) return;
    setMediaIndex((prev) =>
      prev > 0 ? prev - 1 : selectedArt.media.length - 1
    );
  };

  useEffect(() => {
    if (!selectedArt) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeViewer();
      if (event.key === "ArrowRight") goNext();
      if (event.key === "ArrowLeft") goPrev();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedArt]);

  useEffect(() => {
    if (!artistInfoOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setArtistInfoOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [artistInfoOpen]);

  useEffect(() => {
    if (!userMenuOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setUserMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    if (!hamburgerOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        hamburgerRef.current &&
        !hamburgerRef.current.contains(event.target as Node)
      ) {
        setHamburgerOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setHamburgerOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [hamburgerOpen]);

  const handleSaveArtShippingSpec = async (
    artId: number,
    spec: ArtShippingSpec
  ) => {
    const res = await db.updateArtShippingSpec(artId, spec);
    if (res.ok && res.spec) {
      setArts((prev) =>
        prev.map((item) =>
          item.id === artId ? { ...item, shippingSpec: res.spec } : item
        )
      );
      setCartItems((prev) =>
        prev.map((cItem) =>
          cItem.artId === artId ? { ...cItem, shippingSpec: res.spec } : cItem
        )
      );
    }
    return { ok: res.ok, message: res.message };
  };

  const handleDismissNotifications = async () => {
    setUpdatePopupOpen(false);
    setUnreadNotifications((prev) =>
      prev.filter((item) => item.source === "friend_request")
    );
    if (currentUser) {
      await Promise.all([
        markNotificationsAsSeen(currentUser.id),
        supabase
          .from("comment_notifications")
          .update({ is_read: true })
          .eq("recipient_user_id", currentUser.id)
          .eq("is_read", false),
      ]);
    }
  };

  const handleNavigateNotification = async (item: AppNotificationItem) => {
    if (item.source === "friend_request") {
      setUpdatePopupOpen(false);
      if (item.requesterId) {
        setVisitedProfileUserId(String(item.requesterId));
      } else if (currentUser) {
        setVisitedProfileUserId(currentUser.id);
      }
      return;
    }

    if (item.source === "comment_notification" && item.commentId) {
      setActivePage("atelier");
      setAtelierFocusTarget({
        postId: String(item.postId || "1"),
        commentId: String(item.commentId),
        replyId: item.replyId ? String(item.replyId) : null,
        nonce: Date.now(),
      });
      setUpdatePopupOpen(false);
      setUnreadNotifications((prev) => prev.filter((n) => n.id !== item.id));
      if (item.commentNotificationId) {
        await supabase
          .from("comment_notifications")
          .update({ is_read: true })
          .eq("id", item.commentNotificationId);
      }
      return;
    }

    setActivePage(item.targetPage);
    if (item.targetPage === "gallery" && item.artId) {
      const targetArt = arts.find((a) => a.id === item.artId);
      if (targetArt) {
        openArt(targetArt);
      }
    }
    setUpdatePopupOpen(false);
    setUnreadNotifications((prev) => prev.filter((n) => n.id !== item.id));
    if (currentUser) {
      await markNotificationsAsSeen(currentUser.id);
    }
  };

  const handleEnablePushNotifications = async () => {
    setUpdatePopupOpen(true);
    setPushStatusMessage("Ativando notificações neste aparelho...");

    try {
      const res = await subscribeDeviceToPush(currentUser?.id ?? null);
      setPushStatusMessage(
        res.message ??
        (res.ok
          ? "Notificações ativadas neste aparelho!"
          : "Não foi possível ativar as notificações.")
      );
      if (res.ok) {
        setIsPushEnabled(true);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro ao ativar notificações no aparelho.";
      setPushStatusMessage(msg);
    }
  };

  const handleDisablePushNotifications = async () => {
    const res = await unsubscribeDeviceFromPush();
    setPushStatusMessage(
      res.message ??
      (res.ok
        ? "Notificações desativadas neste aparelho."
        : "Não foi possível desativar as notificações.")
    );
    if (res.ok) {
      setIsPushEnabled(false);
    }
  };

  const handleBellClick = async () => {
    const [subscribed, allUnread] = await Promise.all([
      isPushSubscribedOnDevice(),
      currentUser
        ? fetchAllUnreadNotifications(currentUser.id)
        : Promise.resolve(unreadNotifications),
    ]);
    if (currentUser) {
      setUnreadNotifications(allUnread);
    }
    setIsPushEnabled(subscribed);
    setPushStatusMessage(null);
    setUpdatePopupOpen(true);
  };

  const handleAddToCart = async (art: ArtItemWithMobileMedia) => {
    if (!currentUser) {
      setAccountModalMode("login");
      setAccountModalOpen(true);
      return;
    }

    if (art.status !== "disponivel") return;

    const spec = resolveArtShippingSpec(art.shippingSpec);
    const exists = cartItems.some((item) => item.artId === art.id);
    const updatedCart = exists
      ? cartItems.map((item) =>
        item.artId === art.id
          ? { ...item, category: art.category, shippingSpec: spec }
          : item
      )
      : [
        ...cartItems,
        {
          artId: art.id,
          title: art.title,
          price: art.price,
          priceValue: art.priceValue,
          cover: art.cover,
          measures: art.measures,
          quantity: 1,
          category: art.category,
          shippingSpec: spec,
        },
      ];

    setCartItems(updatedCart);
    await db.saveCart(currentUser.id, updatedCart);
  };

  const handleRemoveFromCart = async (artId: number) => {
    if (!currentUser) return;
    const updatedCart = cartItems.filter((item) => item.artId !== artId);
    setCartItems(updatedCart);
    await db.saveCart(currentUser.id, updatedCart);
  };

  const handleCheckout = async (
    shippingDetails: CheckoutShippingSelection,
    paymentMethod: PaymentMethod = "pix",
    couponSelection?: {
      discountCouponId?: string;
      shippingCouponId?: string;
    }
  ) => {
    if (!currentUser || cartItems.length === 0) return null;

    const chosenDiscount =
      availableDiscountCoupons.find(
        (c) => c.id === couponSelection?.discountCouponId
      ) ?? null;
    const chosenShipping =
      availableShippingCoupons.find(
        (c) => c.id === couponSelection?.shippingCouponId
      ) ?? null;

    const calc = calculateAppliedCoupons({
      items: cartItems,
      arts: arts as ArtItem[],
      shippingValue: shippingDetails.shippingValue,
      selectedDiscountCoupon: chosenDiscount,
      selectedShippingCoupon: chosenShipping,
      hasCompletedFirstPurchase,
    });

    const order = await db.createOrder(
      currentUser.id,
      cartItems,
      {
        ...shippingDetails,
        shippingValue: calc.finalShipping,
      },
      paymentMethod
    );

    if (order) {
      const couponIdsToConsume: string[] = [];
      if (chosenDiscount && calc.discountCouponAppliedAmount > 0) {
        couponIdsToConsume.push(chosenDiscount.id);
      }
      if (chosenShipping && calc.shippingCouponAppliedAmount > 0) {
        couponIdsToConsume.push(chosenShipping.id);
      }

      if (couponIdsToConsume.length > 0) {
        const updatedCoupons = await consumeCouponsForOrder({
          userId: currentUser.id,
          orderId: order.id,
          couponIds: couponIdsToConsume,
        });
        setUserCoupons(updatedCoupons);
      }

      setSelectedDiscountCouponId("");
      setSelectedShippingCouponId("");
      setCartItems([]);
      const userOrders = await db.getOrdersByUser(currentUser.id);
      setOrders(userOrders);

      const couponsSummary: AppliedCouponsSummary = {
        discountCouponId:
          calc.discountCouponAppliedAmount > 0 ? chosenDiscount?.id ?? null : null,
        shippingCouponId:
          calc.shippingCouponAppliedAmount > 0 ? chosenShipping?.id ?? null : null,
        discountCouponAmount: calc.discountCouponAppliedAmount,
        shippingCouponAmount: calc.shippingCouponAppliedAmount,
        eligibleSubtotal: calc.eligibleSubtotal,
      };

      return {
        ...order,
        totalValue: calc.finalTotal,
        appliedDiscountCouponId: couponsSummary.discountCouponId,
        appliedShippingCouponId: couponsSummary.shippingCouponId,
        discountCouponAmount: couponsSummary.discountCouponAmount,
        shippingCouponAmount: couponsSummary.shippingCouponAmount,
      };
    }
    return null;
  };

  const handleConfirmOrderPayment = async (orderId: string) => {
    if (!currentUser) return;
    const result = await db.markOrderAsPaid(
      currentUser.id,
      orderId,
      arts as ArtItem[]
    );
    setOrders(result.orders);
    setArts(result.arts as ArtItemWithMobileMedia[]);

    const paidOrder = result.orders.find((o) => o.id === orderId);
    const paidIds = new Set(paidOrder?.items.map((item) => item.artId) ?? []);
    if (paidIds.size > 0) {
      const nextCart = cartItems.filter((item) => !paidIds.has(item.artId));
      setCartItems(nextCart);
      await db.saveCart(currentUser.id, nextCart);
    }

    await grantPurchaseXp(paidOrder);
  };

  const handleCardPaymentSuccess = async (
    orderId: string,
    paymentId: string,
    installments: number,
    installmentValue: number
  ) => {
    if (!currentUser) return;
    const result = await db.markOrderAsPaid(
      currentUser.id,
      orderId,
      arts as ArtItem[],
      {
        paymentMethod: "credit_card",
        installments,
        installmentValue,
        mpPaymentId: paymentId,
      }
    );
    setOrders(result.orders);
    setArts(result.arts as ArtItemWithMobileMedia[]);

    const paidOrder = result.orders.find((o) => o.id === orderId);
    const paidIds = new Set(paidOrder?.items.map((item) => item.artId) ?? []);
    if (paidIds.size > 0) {
      const nextCart = cartItems.filter((item) => !paidIds.has(item.artId));
      setCartItems(nextCart);
      await db.saveCart(currentUser.id, nextCart);
    }

    await grantPurchaseXp(paidOrder);
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!currentUser) return;
    const targetOrder = orders.find((o) => o.id === orderId);
    const result = await db.deleteOrder(
      currentUser.id,
      orderId,
      arts as ArtItem[]
    );
    setOrders(result.orders);
    setArts(result.arts as ArtItemWithMobileMedia[]);

    const restoredCoupons = await restoreCouponsForOrder({
      userId: currentUser.id,
      orderId,
    });
    setUserCoupons(restoredCoupons);

    await refundPurchaseXp(targetOrder);
  };

  const handleToggleLike = async (artId: number) => {
    if (!currentUser) {
      setAccountModalMode("login");
      setAccountModalOpen(true);
      return;
    }

    const wasLiked = likedArtIds.includes(artId);
    const nextState = await db.toggleArtLike(artId, currentUser);
    applyEngagementState(nextState);

    const xpRes = await grantXpForAction(
      currentUser.id,
      wasLiked ? "unlike_post" : "like_post",
      String(artId)
    );
    handleXpFeedback(xpRes);
  };

  const handleOpenComments = (art: ArtItem) => {
    setCommentsArt(art);
  };

  const handleLogin = async (identifier: string, password: string) => {
    const res = await db.login(identifier, password);
    if (!res.ok) {
      return { ok: false, message: res.message };
    }

    if (res.role === "admin") {
      setIsAdmin(true);
      setCurrentUser(null);
      setCartItems([]);
      setOrders([]);
      setUserCoupons([]);
      setAcceptedFriendsCount(0);
      setSelectedDiscountCouponId("");
      setSelectedShippingCouponId("");
      setCouponToastQueue([]);
      setLikedArtIds([]);
      setUnreadNotifications([]);
      setUpdatePopupOpen(false);
      setUserXp(0);
      setUserLevel(0);
      const adminOrders = await db.getAllPaidOrdersWithUsers();
      setPaidEntriesForAdmin(adminOrders);
      setAdminOrdersModalOpen(true);
      return { ok: true };
    }

    if (res.user) {
      setIsAdmin(false);
      setCurrentUser(res.user);
      const [userCart, userOrders, engagement, unread, subscribed] =
        await Promise.all([
          db.getCart(res.user.id),
          db.getOrdersByUser(res.user.id),
          db.getArtsEngagement(res.user.id),
          fetchAllUnreadNotifications(res.user.id),
          isPushSubscribedOnDevice(),
          syncCouponsForUser(res.user.id, {
            showWelcomeToastIfAvailable: true,
            birthDate: res.user.birthDate,
          }),
          fetchMyLevelProfile(res.user.id),
          refreshAcceptedFriendsCount(res.user.id),
        ]);
      setCartItems(userCart);
      setOrders(userOrders);
      applyEngagementState(engagement);
      setUnreadNotifications(unread);
      setIsPushEnabled(subscribed);
      if (unread.length > 0) {
        setPushStatusMessage(null);
        setUpdatePopupOpen(true);
      }
    }
    return { ok: true };
  };

  const handleRegister = async (
    data: UserRegistrationInput & { birthDate?: string }
  ) => {
    const res = await db.registerUser(data as UserRegistrationInput);
    if (res.ok && res.needsEmailConfirmation) {
      return {
        ok: true,
        message: res.message,
        needsEmailConfirmation: true,
      };
    }

    if (res.ok && res.user) {
      const mergedUser =
        data.birthDate &&
          !(res.user as UserAccount & { birthDate?: string }).birthDate
          ? ({ ...res.user, birthDate: data.birthDate } as UserAccount)
          : res.user;

      markWelcomePromoAsSeen();
      setIsAdmin(false);
      setCurrentUser(mergedUser);
      await markNotificationsAsSeen(res.user.id);
      const [userCart, userOrders, engagement, subscribed] =
        await Promise.all([
          db.getCart(res.user.id),
          db.getOrdersByUser(res.user.id),
          db.getArtsEngagement(res.user.id),
          isPushSubscribedOnDevice(),
          syncCouponsForUser(res.user.id, {
            showWelcomeToastIfAvailable: true,
            birthDate: mergedUser.birthDate,
          }),
          fetchMyLevelProfile(res.user.id),
          refreshAcceptedFriendsCount(res.user.id),
        ]);
      setCartItems(userCart);
      setOrders(userOrders);
      applyEngagementState(engagement);
      setIsPushEnabled(subscribed);
    }
    return {
      ok: res.ok,
      message: res.message,
      needsEmailConfirmation: res.needsEmailConfirmation,
    };
  };

  const handleUpdateProfile = async (
    data: UserProfileUpdateInput & { birthDate?: string }
  ) => {
    if (!currentUser) return { ok: false, message: "Usuário não logado." };

    const existingUser = currentUser as UserAccount & {
      birthDate?: string | null;
      birth_date?: string | null;
    };
    const existingBirth = String(
      existingUser.birthDate ?? existingUser.birth_date ?? ""
    ).trim();
    const safeBirthDate =
      existingBirth || String(data.birthDate ?? "").trim();

    const res = await db.updateProfile(currentUser.id, {
      ...data,
      ...(safeBirthDate ? { birthDate: safeBirthDate } : {}),
    } as UserProfileUpdateInput);

    if (res.ok && res.user) {
      const updatedUser =
        safeBirthDate &&
          !(res.user as UserAccount & { birthDate?: string }).birthDate
          ? ({ ...res.user, birthDate: safeBirthDate } as UserAccount)
          : res.user;

      setCurrentUser(updatedUser);
      notifyProfileUpdated({
        userId: updatedUser.id,
        fullName: updatedUser.fullName,
        avatarUrl: updatedUser.avatarUrl,
      });

      await syncCouponsForUser(updatedUser.id, {
        birthDate: updatedUser.birthDate,
      });
    }
    return { ok: res.ok, message: res.message };
  };

  const handleLogout = async () => {
    db.logout();
    setIsAdmin(false);
    setCurrentUser(null);
    setCartItems([]);
    setOrders([]);
    setUserCoupons([]);
    setAcceptedFriendsCount(0);
    setSelectedDiscountCouponId("");
    setSelectedShippingCouponId("");
    setCouponToastQueue([]);
    setCouponsModalOpen(false);
    setPaidEntriesForAdmin([]);
    setUnreadNotifications([]);
    setUpdatePopupOpen(false);
    setAtelierFocusTarget(null);
    setUserMenuOpen(false);
    setAdminOrdersModalOpen(false);
    setAdminNotifyModalOpen(false);
    setAdminShippingModalOpen(false);
    setCommentsArt(null);
    setLikesModalTarget(null);
    setUserXp(0);
    setUserLevel(0);
    setRightXpToast(null);
    setVisitedProfileUserId(null);
    setCheckInState(null);
    setCheckInModalOpen(false);
    setCheckInFeedback(null);
    const engagement = await db.getArtsEngagement(null);
    applyEngagementState(engagement);
  };

  const handleCartHeaderClick = () => {
    if (!currentUser) {
      setAccountModalMode("login");
      setAccountModalOpen(true);
      return;
    }
    setCartModalOpen(true);
  };

  const handleOpenAdminOrders = async () => {
    const adminOrders = await db.getAllPaidOrdersWithUsers();
    setPaidEntriesForAdmin(adminOrders);
    setAdminOrdersModalOpen(true);
  };

  const handleAdminOrderUpdated = async () => {
    const [adminOrders, userOrders] = await Promise.all([
      db.getAllPaidOrdersWithUsers(),
      currentUser ? db.getOrdersByUser(currentUser.id) : Promise.resolve([]),
    ]);
    setPaidEntriesForAdmin(adminOrders);
    if (currentUser) {
      setOrders(userOrders);
    }
  };

  const handleOpenUserOrders = async () => {
    if (!currentUser) return;
    setUserMenuOpen(false);
    const userOrders = await db.getOrdersByUser(currentUser.id);
    setOrders(userOrders);
    setOrdersModalOpen(true);
  };

  const currentMedia = selectedArt ? selectedArt.media[mediaIndex] : null;
  const hasMultipleMedia = selectedArt ? selectedArt.media.length > 1 : false;

  const atelierUser = currentUser
    ? {
      id: currentUser.id,
      name: currentUser.fullName,
      avatarUrl: currentUser.avatarUrl,
      xp: userXp,
    }
    : null;

  const renderSidebarReviewsCard = () => (
    <div className="sidebar-reviews-card">
      <button
        type="button"
        className="sidebar-reviews-toggle"
        onClick={() => setSidebarReviewsExpanded((prev) => !prev)}
        aria-expanded={sidebarReviewsExpanded}
      >
        <span className="sidebar-reviews-icon" aria-hidden="true">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
        </span>

        <span className="sidebar-reviews-text">
          <span className="sidebar-reviews-label">Avaliações verificadas</span>
          <strong>
            {storeReviewSummary.total > 0
              ? `${storeReviewSummary.average.toFixed(1)} ★ (${storeReviewSummary.total})`
              : "(0 avaliações)"}
          </strong>
        </span>

        <span className="sidebar-reviews-chevron" aria-hidden="true">
          {sidebarReviewsExpanded ? "−" : "+"}
        </span>
      </button>

      {sidebarReviewsExpanded && (
        <div className="sidebar-reviews-body">
          <div className="sidebar-reviews-centered-count">
            {storeReviewSummary.total}{" "}
            {storeReviewSummary.total === 1 ? "avaliação" : "avaliações"}
          </div>
          <ReviewsSection
            reviews={storeReviews}
            emptyMessage={`(${storeReviewSummary.total} ${storeReviewSummary.total === 1 ? "avaliação" : "avaliações"
              }) Ainda não há avaliações publicadas nesta seção.`}
            compact
          />
        </div>
      )}
    </div>
  );

  const renderLightboxMedia = (media: MediaEntry, title: string, idx: number) => {
    if (media.type === "vimeo") {
      const embedUrl = getVimeoEmbedUrl(media.src, {
        hash: media.hash,
        autoplay: true,
      });

      if (!embedUrl) {
        return (
          <div className="lightbox-media" style={{ padding: 24, color: "#fff" }}>
            Link do Vimeo inválido: {media.src}
          </div>
        );
      }

      return (
        <iframe
          key={embedUrl}
          className="lightbox-media"
          src={embedUrl}
          title={`${title} - vídeo Vimeo ${idx + 1}`}
          style={{
            width: "min(92vw, 960px)",
            aspectRatio: "16 / 9",
            height: "auto",
            border: 0,
            borderRadius: 12,
          }}
          allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media"
          allowFullScreen
        />
      );
    }

    if (media.type === "video") {
      return (
        <video
          key={resolveVideoSrc(media, isMobileViewport)}
          className="lightbox-media"
          src={resolveVideoSrc(media, isMobileViewport)}
          controls
          autoPlay
          playsInline
        />
      );
    }

    return (
      <img
        className="lightbox-media"
        src={media.src}
        alt={`${title} - foto ${idx + 1}`}
      />
    );
  };

  return (
    <div className="app-viewport">
      <header className="top-header">
        <a
          href="#inicio"
          className="brand-name"
          onClick={(e) => {
            e.preventDefault();
            setActivePage("gallery");
          }}
        >
          Giovanni Vittorazze
        </a>

        <div className="header-right-controls">
          {isAdmin ? (
            <>
              <button
                type="button"
                className="header-auth-btn"
                onClick={() => setAdminShippingModalOpen(true)}
              >
                Medidas Correios
              </button>
              <button
                type="button"
                className="header-auth-btn"
                onClick={() => setAdminNotifyModalOpen(true)}
              >
                Enviar notificação
              </button>
              <button
                type="button"
                className="header-auth-btn"
                onClick={handleOpenAdminOrders}
              >
                Pedidos pagos (Admin)
              </button>
              <button
                type="button"
                className="header-auth-btn"
                onClick={handleLogout}
              >
                Sair
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={`header-cart-btn ${isPushEnabled ? "push-active" : ""}`}
                onClick={handleBellClick}
                aria-label="Notificações"
                title={
                  isPushEnabled
                    ? "Notificações ativadas neste aparelho"
                    : "Ativar ou gerenciar notificações"
                }
              >
                <BellIconSvg />
                {unreadNotifications.length > 0 && (
                  <span className="header-cart-badge">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                className="header-cart-btn"
                onClick={handleCartHeaderClick}
                aria-label="Abrir carrinho"
              >
                <CartIconSvg />
                {totalCartCount > 0 && (
                  <span className="header-cart-badge">{totalCartCount}</span>
                )}
              </button>

              {currentUser ? (
                <div className="user-menu-wrapper" ref={userMenuRef}>
                  <AvatarWithFrame
                    src={currentUser.avatarUrl || DEFAULT_USER_AVATAR}
                    name={currentUser.fullName}
                    level={userLevel}
                    size="sm"
                    onClick={() => setUserMenuOpen((prev) => !prev)}
                  />

                  {userMenuOpen && (
                    <div className="user-dropdown-menu" role="menu">
                      <div className="user-dropdown-name">
                        {currentUser.fullName}
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        className="user-dropdown-item"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setVisitedProfileUserId(currentUser.id);
                        }}
                      >
                        Perfil de usuário
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="user-dropdown-item"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setCheckInFeedback(null);
                          setCheckInModalOpen(true);
                        }}
                      >
                        Check-in diário{" "}
                        {checkInState && canCheckInToday(checkInState)
                          ? "• Disponível"
                          : ""}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="user-dropdown-item"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setAccountModalMode("profile");
                          setAccountModalOpen(true);
                        }}
                      >
                        Minha conta
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="user-dropdown-item"
                        onClick={handleOpenUserOrders}
                      >
                        Meus pedidos
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="user-dropdown-item"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setCouponsModalOpen(true);
                        }}
                      >
                        Meus cupons (
                        {availableDiscountCoupons.length +
                          availableShippingCoupons.length}
                        )
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="user-dropdown-item user-dropdown-logout"
                        onClick={handleLogout}
                      >
                        Sair
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  className="header-auth-btn"
                  onClick={() => {
                    setAccountModalMode("login");
                    setAccountModalOpen(true);
                  }}
                >
                  Entrar
                </button>
              )}
            </>
          )}

          <div className="hamburger-menu-wrapper" ref={hamburgerRef}>
            <button
              type="button"
              className="hamburger-btn"
              aria-label="Abrir menu de navegação"
              aria-expanded={hamburgerOpen}
              onClick={() => setHamburgerOpen((prev) => !prev)}
            >
              <span className="hamburger-line" />
              <span className="hamburger-line" />
              <span className="hamburger-line" />
            </button>

            {hamburgerOpen && (
              <div className="hamburger-dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className={`hamburger-item ${activePage === "gallery" ? "active" : ""
                    }`}
                  onClick={() => {
                    setActivePage("gallery");
                    setHamburgerOpen(false);
                  }}
                >
                  Galeria
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={`hamburger-item ${activePage === "atelier" ? "active" : ""
                    }`}
                  onClick={() => {
                    setActivePage("atelier");
                    setHamburgerOpen(false);
                  }}
                >
                  Dia-a-dia no Atelier
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="middle-layout">
        <main
          className="arts-scroll-area"
          aria-label={
            activePage === "gallery"
              ? "Galeria de artes"
              : "Dia-a-dia no Atelier"
          }
        >
          {activePage === "gallery" ? (
            <div className="arts-container">
              <CardInstallmentNotice />

              <div
                className="category-bar"
                role="tablist"
                aria-label="Separar obras por categoria"
              >
                {categoryOptions.map((option) => {
                  const isActive = selectedCategory === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`category-btn ${isActive ? "active" : ""}`}
                      onClick={() => setSelectedCategory(option.key)}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <div className="arts-grid-3x3">
                {visibleArts.map((art) => {
                  const isAvailable = art.status === "disponivel";
                  const isInCart = cartItems.some(
                    (item) => item.artId === art.id
                  );
                  const isLiked = likedArtIds.includes(art.id);
                  const likesCount = likesCountByArt[art.id] ?? 0;
                  const commentsCount = (commentsByArt[art.id] ?? []).length;
                  const artReviews = reviewsByArtId[String(art.id)] ?? [];
                  const artReviewSummary = calculateReviewSummary(artReviews);

                  return (
                    <article key={art.id} className="art-card">
                      <div className="art-image-box">
                        <span
                          className={`status-badge ${isAvailable ? "status-available" : "status-sold"
                            }`}
                        >
                          {isAvailable ? "DISPONÍVEL" : "VENDIDA"}
                        </span>

                        <button
                          type="button"
                          className="art-slot"
                          onClick={() => openArt(art)}
                          aria-label={`Abrir ${art.title}`}
                        >
                          <img src={art.cover} alt={art.title} loading="lazy" />
                        </button>
                      </div>

                      <div className="art-details">
                        <h3 className="art-title">{art.title}</h3>
                        <p className="art-measures">
                          <strong>Medidas:</strong> {art.measures}
                        </p>
                        <p className="art-description">{art.description}</p>

                        {artReviewSummary.total > 0 && (
                          <button
                            type="button"
                            className="art-review-summary-btn"
                            onClick={() => setReviewsModalArt(art as ArtItem)}
                          >
                            <span>★ {artReviewSummary.average.toFixed(1)}</span>
                            <span>
                              ({artReviewSummary.total}{" "}
                              {artReviewSummary.total === 1
                                ? "avaliação verificada"
                                : "avaliações verificadas"}
                              )
                            </span>
                          </button>
                        )}

                        {isAvailable && (
                          <div className="art-price-row">
                            <button
                              type="button"
                              className={`art-cart-btn ${isInCart ? "in-cart" : ""
                                }`}
                              onClick={() => handleAddToCart(art)}
                              aria-label={`Adicionar ${art.title} ao carrinho`}
                              title={
                                isInCart
                                  ? "Adicionada ao carrinho"
                                  : "Adicionar ao carrinho"
                              }
                            >
                              <CartIconSvg />
                              <span>
                                {isInCart ? "No carrinho" : "Carrinho"}
                              </span>
                            </button>
                            <p className="art-price">{art.price}</p>
                          </div>
                        )}

                        <div className="art-social-row">
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "8px",
                            }}
                          >
                            <button
                              type="button"
                              className={`art-like-btn ${isLiked ? "liked" : ""
                                } ${!currentUser ? "guest-lock" : ""}`}
                              onClick={() => handleToggleLike(art.id)}
                              aria-label={
                                currentUser
                                  ? isLiked
                                    ? `Descurtir ${art.title}`
                                    : `Curtir ${art.title}`
                                  : `Entre para curtir ${art.title}`
                              }
                              title={
                                currentUser
                                  ? isLiked
                                    ? "Remover curtida"
                                    : "Curtir obra"
                                  : "Faça login para curtir"
                              }
                            >
                              <span className="art-like-heart">
                                {isLiked ? "♥" : "♡"}
                              </span>
                            </button>

                            <button
                              type="button"
                              className="art-comment-btn"
                              onClick={() =>
                                setLikesModalTarget({
                                  source: "art",
                                  id: art.id,
                                  title: art.title,
                                })
                              }
                              aria-label={`Ver quem curtiu ${art.title} (${likesCount})`}
                              title="Ver quem curtiu"
                            >
                              <span className="art-social-count">
                                {likesCount}
                              </span>
                            </button>
                          </div>

                          <button
                            type="button"
                            className="art-comment-btn"
                            onClick={() => handleOpenComments(art as ArtItem)}
                            aria-label={`Ver comentários de ${art.title} (${commentsCount})`}
                            title="Comentários"
                          >
                            <CommentBubbleIconSvg />
                            <span className="art-social-count">
                              {commentsCount}
                            </span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="atelier-feed-wrapper">
              <AtelierFeed
                posts={atelierPostsWithAuthor}
                currentUser={atelierUser}
                onRequireAuth={() => {
                  setAccountModalMode("login");
                  setAccountModalOpen(true);
                }}
                onOpenUserProfile={(uid) => setVisitedProfileUserId(uid)}
                onOpenPostLikes={(postId, postTitle) =>
                  setLikesModalTarget({
                    source: "atelier",
                    id: postId,
                    title: postTitle,
                  })
                }
                onProfileXpUpdated={handleAtelierProfileXpUpdated}
                onShowXpToast={setRightXpToast}
                focusTarget={atelierFocusTarget}
                onClearFocusTarget={() => setAtelierFocusTarget(null)}
              />
            </div>
          )}
        </main>

        <aside className="sidebar-panel" aria-label="Sobre o artista">
          <div className="artist-profile">
            <img
              src={assetUrl("/giovanni_vittorazze.JPEG")}
              alt="Giovanni Vittorazze"
              className="artist-avatar"
            />
            <h2 className="artist-name">Giovanni Vittorazze</h2>
            <p className="artist-bio">
              “Transformo espiritualidade, cor e intenção em obras únicas —
              mandalas, desenhos e móbiles criados à mão para harmonizar
              ambientes e despertar boas energias.”
            </p>

            <div
              className="artist-craft-note"
              role="note"
              aria-label="Acabamento das obras"
            >
              <p>
                Todas as obras, mandalas, desenhos e mobiles, são{" "}
                <strong>envernizadas</strong>, desenhos acompanham{" "}
                <strong>moldura (branca) com vidro</strong>, e as mandalas com{" "}
                <strong>triângulo para pendurar na parede</strong>.
              </p>
            </div>

            <div
              className="artist-shipping-card"
              role="note"
              aria-label="Informação de frete"
            >
              <span className="artist-shipping-icon" aria-hidden="true">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                  <path d="m3.3 7 8.7 5 8.7-5" />
                  <path d="M12 22V12" />
                </svg>
              </span>
              <div className="artist-shipping-text">
                <span className="artist-shipping-label">Entrega local</span>
                <strong>
                  Frete <u>Grátis</u> para qualquer lugar de <u>Uberaba</u> !
                </strong>
              </div>
            </div>

            {renderSidebarReviewsCard()}
          </div>
        </aside>
      </div>

      <footer className="bottom-bar">
        <div className="footer-content">
          <div className="footer-brand">
            <strong>Giovanni Vittorazze</strong>
            <span>Mandalas, Desenhos &amp; Móbiles Artesanais</span>
          </div>

          <div className="footer-center-actions">
            <span className="footer-contact-label">Contato &amp; Encomendas</span>
            <div className="footer-contact-row">
              <a
                href="https://instagram.com/gioartes.oficial"
                target="_blank"
                rel="noopener noreferrer"
                className="instagram-btn"
                aria-label="Abrir perfil no Instagram @gioartes.oficial"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
                <span className="social-btn-text">@gioartes.oficial</span>
              </a>

              <a
                href="https://wa.me/5534998641993"
                target="_blank"
                rel="noopener noreferrer"
                className="whatsapp-btn"
                aria-label="Falar pelo WhatsApp (34) 99864-1993"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                </svg>
                <span className="social-btn-text">WhatsApp • (34) 99864-1993</span>
              </a>
            </div>
          </div>

          <div className="footer-contact">
            <p className="footer-copyright">
              © 2026 Giovanni Vittorazze — Todos os direitos reservados
            </p>
          </div>
        </div>
      </footer>

      <button
        type="button"
        className="floating-artist-btn"
        onClick={() => setArtistInfoOpen(true)}
        aria-label="Abrir apresentação de Giovanni Vittorazze"
        title="Sobre o artista"
      >
        <img
          src={assetUrl("/giovanni_vittorazze.JPEG")}
          alt="Giovanni Vittorazze"
          className="floating-artist-avatar"
        />
      </button>

      {artistInfoOpen && (
        <div
          className="shop-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Sobre o artista"
          onClick={() => setArtistInfoOpen(false)}
        >
          <div
            className="shop-modal-card floating-artist-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shop-modal-header">
              <h2>Sobre o artista</h2>
              <button
                type="button"
                className="shop-modal-close"
                onClick={() => setArtistInfoOpen(false)}
                aria-label="Fechar apresentação"
              >
                ✕
              </button>
            </div>

            <div className="artist-profile">
              <img
                src={assetUrl("/giovanni_vittorazze.JPEG")}
                alt="Giovanni Vittorazze"
                className="artist-avatar"
              />
              <h2 className="artist-name">Giovanni Vittorazze</h2>
              <p className="artist-bio">
                “Transformo espiritualidade, cor e intenção em obras únicas —
                mandalas, desenhos e móbiles criados à mão para harmonizar
                ambientes e despertar boas energias.”
              </p>

              <div
                className="artist-craft-note"
                role="note"
                aria-label="Acabamento das obras"
              >
                <p>
                  Todas as obras, mandalas, desenhos e mobiles, são{" "}
                  <strong>envernizadas</strong>, desenhos acompanham{" "}
                  <strong>moldura (branca) com vidro</strong>, e as mandalas com{" "}
                  <strong>triângulo para pendurar na parede</strong>.
                </p>
              </div>

              <div
                className="artist-shipping-card"
                role="note"
                aria-label="Informação de frete"
              >
                <span className="artist-shipping-icon" aria-hidden="true">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                    <path d="m3.3 7 8.7 5 8.7-5" />
                    <path d="M12 22V12" />
                  </svg>
                </span>
                <div className="artist-shipping-text">
                  <span className="artist-shipping-label">Entrega local</span>
                  <strong>
                    Frete <u>Grátis</u> para qualquer lugar de <u>Uberaba</u> !
                  </strong>
                </div>
              </div>

              {renderSidebarReviewsCard()}
            </div>
          </div>
        </div>
      )}

      {!isAdmin && (
        <UpdatePopupModal
          isOpen={updatePopupOpen}
          items={unreadNotifications}
          isPushEnabled={isPushEnabled}
          pushStatusMessage={pushStatusMessage}
          onEnablePush={handleEnablePushNotifications}
          onDisablePush={handleDisablePushNotifications}
          onNavigate={handleNavigateNotification}
          onDismiss={handleDismissNotifications}
        />
      )}

      <AccountModal
        isOpen={accountModalOpen}
        initialMode={accountModalMode}
        currentUser={currentUser}
        onClose={() => setAccountModalOpen(false)}
        onLogin={handleLogin}
        onRegister={handleRegister}
        onUpdateProfile={handleUpdateProfile}
      />

      <CartDrawerModal
        isOpen={cartModalOpen}
        items={cartItems}
        currentUser={currentUser}
        arts={arts as ArtItem[]}
        availableDiscountCoupons={availableDiscountCoupons}
        availableShippingCoupons={availableShippingCoupons}
        selectedDiscountCouponId={selectedDiscountCouponId}
        selectedShippingCouponId={selectedShippingCouponId}
        hasCompletedFirstPurchase={hasCompletedFirstPurchase}
        onSelectDiscountCoupon={setSelectedDiscountCouponId}
        onSelectShippingCoupon={setSelectedShippingCouponId}
        onClose={() => setCartModalOpen(false)}
        onRemoveItem={handleRemoveFromCart}
        onCheckout={handleCheckout}
        onDeleteOrder={handleDeleteOrder}
        onCardPaymentSuccess={handleCardPaymentSuccess}
      />

      <CouponsModal
        isOpen={couponsModalOpen}
        coupons={userCoupons}
        canClaimInstagramCoupon={Boolean(currentUser)}
        claimingInstagramCoupon={claimingInstagramCoupon}
        userFriendsCount={acceptedFriendsCount}
        userXp={userXp}
        userLevel={userLevel}
        onClaimInstagramCoupon={handleClaimInstagramCoupon}
        onRequireLogin={() => {
          setCouponsModalOpen(false);
          setAccountModalMode("login");
          setAccountModalOpen(true);
        }}
        onClose={() => setCouponsModalOpen(false)}
      />

      <DailyCheckInModal
        isOpen={checkInModalOpen}
        state={checkInState}
        submitting={checkInSubmitting}
        feedbackMessage={checkInFeedback}
        onCheckIn={handlePerformCheckIn}
        onClose={() => setCheckInModalOpen(false)}
      />

      <OrdersModal
        isOpen={ordersModalOpen}
        currentUser={currentUser}
        orders={orders}
        onClose={() => {
          setOrdersModalOpen(false);
          refreshStoreReviews();
        }}
        onConfirmPayment={handleConfirmOrderPayment}
        onDeleteOrder={handleDeleteOrder}
      />

      <AdminOrdersModal
        isOpen={adminOrdersModalOpen}
        isAdmin={isAdmin}
        paidEntries={paidEntriesForAdmin}
        onClose={() => setAdminOrdersModalOpen(false)}
        onOrderUpdated={handleAdminOrderUpdated}
      />

      <AdminShippingSpecsModal
        isOpen={adminShippingModalOpen}
        isAdmin={isAdmin}
        arts={arts as ArtItem[]}
        onClose={() => setAdminShippingModalOpen(false)}
        onSaveArtSpec={handleSaveArtShippingSpec}
      />

      <AdminNotifyModal
        isOpen={adminNotifyModalOpen}
        onClose={() => setAdminNotifyModalOpen(false)}
      />

      <ArtLikesModal
        source={likesModalTarget?.source ?? "art"}
        targetId={likesModalTarget?.id ?? null}
        targetTitle={likesModalTarget?.title ?? ""}
        isOpen={Boolean(likesModalTarget)}
        onClose={() => setLikesModalTarget(null)}
        onOpenUserProfile={(uid) => setVisitedProfileUserId(uid)}
      />

      {commentsArt && (
        <div
          className="shop-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Comentários de ${commentsArt.title}`}
          onClick={() => setCommentsArt(null)}
        >
          <div
            className="shop-modal-card comments-modal-extended"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shop-modal-header">
              <h2>Comentários — {commentsArt.title}</h2>
              <button
                type="button"
                className="shop-modal-close"
                onClick={() => setCommentsArt(null)}
                aria-label="Fechar comentários"
              >
                ✕
              </button>
            </div>

            <PostCommentsSection
              postId={String(commentsArt.id)}
              currentUserId={currentUser?.id ?? null}
              currentUserName={currentUser?.fullName ?? null}
              currentUserAvatar={currentUser?.avatarUrl ?? null}
              onOpenUserProfile={(uid) => {
                setCommentsArt(null);
                setVisitedProfileUserId(uid);
              }}
              onXpFeedback={handleXpFeedback}
            />
          </div>
        </div>
      )}

      {visitedProfileUserId && (
        <div
          className="shop-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Perfil de usuário"
          onClick={() => setVisitedProfileUserId(null)}
        >
          <div
            className="shop-modal-card visited-profile-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shop-modal-header">
              <h2>Perfil de usuário</h2>
              <button
                type="button"
                className="shop-modal-close"
                onClick={() => setVisitedProfileUserId(null)}
                aria-label="Fechar perfil"
              >
                ✕
              </button>
            </div>

            <VisitedUserProfilePage
              userId={visitedProfileUserId}
              currentUserId={currentUser?.id ?? null}
              fallbackName={
                currentUser?.id === visitedProfileUserId
                  ? currentUser.fullName
                  : null
              }
              fallbackAvatar={
                currentUser?.id === visitedProfileUserId
                  ? currentUser.avatarUrl
                  : null
              }
              fallbackXp={
                currentUser?.id === visitedProfileUserId ? userXp : 0
              }
              onOpenUserProfile={(uid) => setVisitedProfileUserId(uid)}
            />
          </div>
        </div>
      )}

      {reviewsModalArt && (
        <div
          className="shop-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Avaliações de ${reviewsModalArt.title}`}
          onClick={() => setReviewsModalArt(null)}
        >
          <div
            className="shop-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shop-modal-header">
              <h2>Avaliações — {reviewsModalArt.title}</h2>
              <button
                type="button"
                className="shop-modal-close"
                onClick={() => setReviewsModalArt(null)}
                aria-label="Fechar avaliações da obra"
              >
                ✕
              </button>
            </div>

            <ReviewsSection
              reviews={reviewsByArtId[String(reviewsModalArt.id)] ?? []}
              title="Avaliações desta obra"
              subtitle="Opiniões de compradores verificados."
              emptyMessage="Esta obra ainda não recebeu avaliações verificadas."
              compact
            />
          </div>
        </div>
      )}

      {selectedArt && currentMedia && (
        <div
          className="lightbox-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Galeria de ${selectedArt.title}`}
          onClick={closeViewer}
        >
          <button
            type="button"
            className="lightbox-close"
            onClick={(e) => {
              e.stopPropagation();
              closeViewer();
            }}
            aria-label="Fechar visualização"
          >
            ✕
          </button>

          {hasMultipleMedia && (
            <button
              type="button"
              className="lightbox-nav lightbox-prev"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="Mídia anterior"
            >
              ‹
            </button>
          )}

          <div
            className="lightbox-stage"
            onClick={(e) => e.stopPropagation()}
          >
            {renderLightboxMedia(currentMedia, selectedArt.title, mediaIndex)}
          </div>

          {hasMultipleMedia && (
            <button
              type="button"
              className="lightbox-nav lightbox-next"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label="Próxima mídia"
            >
              ›
            </button>
          )}

          <div className="lightbox-counter">
            {selectedArt.title} • {mediaIndex + 1} / {selectedArt.media.length}
            {currentMedia.type === "vimeo"
              ? " (Vimeo)"
              : currentMedia.type === "video"
                ? isMobileViewport && currentMedia.mobileSrc
                  ? " (Vídeo • Celular)"
                  : " (Vídeo)"
                : ""}
          </div>
        </div>
      )}

      <CouponToast
        coupons={couponToastQueue}
        onDismiss={() => setCouponToastQueue([])}
        onOpenCouponsModal={() => setCouponsModalOpen(true)}
      />
      <RightXpToast
        toast={rightXpToast}
        onDismiss={() => setRightXpToast(null)}
      />
      <LevelToast feedback={xpToast} onClose={() => setXpToast(null)} />

      <FirstVisitPromoModal
        imageSrc={assetUrl("/desconto_primeira_compra.png")}
        isLoggedIn={Boolean(currentUser || isAdmin)}
        onOpenRegister={() => {
          setAccountModalMode("register");
          setAccountModalOpen(true);
        }}
      />
    </div>
  );
}

export default App;
