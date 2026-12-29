import { supabase } from "./supabaseClient";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export type OrderReview = {
  id: string;
  order_id: string;
  artwork_id: string | null;
  user_id: string | null;
  author_name: string;
  rating: number;
  comment: string | null;
  verified_purchase: boolean;
  delivery_method: string | null;
  artist_reply: string | null;
  replied_at: string | null;
  is_published: boolean;
  created_at: string;
};

export type CreateOrderReviewInput = {
  orderId: string;
  artworkId?: string | number | null;
  userId: string;
  authorName: string;
  rating: number;
  comment?: string;
  deliveryMethod?: "retirada" | "envio" | string;
};

export async function createOrderReview(input: CreateOrderReviewInput): Promise<{
  ok: boolean;
  data?: OrderReview;
  message?: string;
}> {
  const cleanRating = Math.round(Number(input.rating));
  if (!Number.isFinite(cleanRating) || cleanRating < 1 || cleanRating > 5) {
    return {
      ok: false,
      message: "Escolha uma nota de 1 a 5 estrelas.",
    };
  }

  const normalizedUserId = isValidUuid(input.userId)
    ? input.userId.trim()
    : null;

  const cleanComment = (input.comment || "").trim();
  const normalizedArtworkId =
    input.artworkId !== undefined && input.artworkId !== null
      ? String(input.artworkId)
      : null;

  const { data, error } = await supabase
    .from("order_reviews")
    .insert({
      order_id: input.orderId,
      artwork_id: normalizedArtworkId,
      user_id: normalizedUserId,
      author_name: (input.authorName || "Cliente").trim(),
      rating: cleanRating,
      comment: cleanComment || null,
      verified_purchase: true,
      delivery_method: input.deliveryMethod || null,
      is_published: true,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        message: "Você já avaliou este pedido.",
      };
    }

    console.error("Erro ao salvar avaliação:", error);
    return {
      ok: false,
      message: error.message || "Não foi possível salvar sua avaliação.",
    };
  }

  return {
    ok: true,
    data: data as OrderReview,
  };
}

export async function fetchUserReviewedOrderIds(
  userId: string
): Promise<string[]> {
  if (!isValidUuid(userId)) return [];

  const { data, error } = await supabase
    .from("order_reviews")
    .select("order_id")
    .eq("user_id", userId.trim());

  if (error) {
    console.error("Erro ao buscar pedidos avaliados:", error);
    return [];
  }

  return (data ?? []).map((row: { order_id: string }) => row.order_id);
}

export async function fetchArtworkReviews(
  artworkId: string | number
): Promise<OrderReview[]> {
  if (artworkId === undefined || artworkId === null || artworkId === "") {
    return [];
  }

  const { data, error } = await supabase
    .from("order_reviews")
    .select("*")
    .eq("artwork_id", String(artworkId))
    .eq("is_published", true)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erro ao buscar avaliações da obra:", error);
    return [];
  }

  return (data ?? []) as OrderReview[];
}

export async function fetchStoreReviews(limit = 20): Promise<OrderReview[]> {
  const { data, error } = await supabase
    .from("order_reviews")
    .select("*")
    .eq("is_published", true)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Erro ao buscar avaliações da loja:", error);
    return [];
  }

  return (data ?? []) as OrderReview[];
}

export function calculateReviewSummary(reviews: OrderReview[]) {
  const total = reviews.length;
  if (total === 0) {
    return { average: 0, total: 0 };
  }

  const sum = reviews.reduce((acc, item) => acc + Number(item.rating || 0), 0);
  return {
    average: Number((sum / total).toFixed(1)),
    total,
  };
}
