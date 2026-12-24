import type {
  ArtComment,
  ArtEngagementState,
  ArtItem,
  ArtStatus,
  CartItem,
  OrderRecord,
  ShippingOption,
  UserAccount,
  UserProfileUpdateInput,
  UserRegistrationInput,
} from "../types/shop";
import { buildPixPayload } from "./pix";
import { supabase } from "./supabaseClient";

export const ARTIST_PIX_KEY = "09938218636";
export const UBERABA_SHIPPING_FEE = 25;

export const ADMIN_LOGIN = "admin";
export const ADMIN_PASSWORD = "123";

const SESSION_KEYS = {
  currentUserId: "gv_db_current_user_v1",
  adminSession: "gv_db_admin_session_v1",
};

export const DEFAULT_USER_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="60" fill="#7c6cf0"/>
      <circle cx="60" cy="46" r="20" fill="#ffffff"/>
      <path d="M22 104c4-20 20-32 38-32s34 12 38 32" fill="#ffffff"/>
    </svg>
  `);

export function normalizeLogin(login: string): string {
  return login.trim().toLowerCase();
}

export function normalizeCpf(cpf: string): string {
  return cpf.replace(/\D/g, "").slice(0, 11);
}

export function formatCpf(cpf: string): string {
  const digits = normalizeCpf(cpf);
  if (digits.length !== 11) return cpf;
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "").slice(0, 11);
}

export function formatPhone(phone: string): string {
  const digits = normalizePhone(phone);
  if (digits.length === 11) {
    return digits.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  }
  if (digits.length === 10) {
    return digits.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
  }
  return phone;
}

function validateRequiredFields(data: {
  login: string;
  fullName: string;
  birthDate: string;
  whatsapp: string;
  password: string;
  street: string;
  number: string;
  neighborhood: string;
  cityState: string;
}): string | null {
  const cleanLogin = data.login.trim();
  if (!cleanLogin) return "Preencha o campo Login.";
  if (cleanLogin.length < 3) {
    return "O campo Login deve ter pelo menos 3 caracteres.";
  }
  if (normalizeLogin(cleanLogin) === ADMIN_LOGIN.toLowerCase()) {
    return "Este Login não está disponível.";
  }
  if (!data.fullName.trim()) return "Preencha o campo Nome completo.";
  if (!data.birthDate.trim()) return "Preencha o campo Data de nascimento.";
  if (normalizePhone(data.whatsapp).length < 10) {
    return "Preencha o campo WhatsApp com DDD (mínimo 10 dígitos).";
  }
  if (!data.password.trim() || data.password.trim().length < 4) {
    return "Preencha o campo Senha (mínimo de 4 caracteres).";
  }
  if (!data.street.trim()) return "Preencha o campo Rua.";
  if (!data.number.trim()) return "Preencha o campo Número.";
  if (!data.neighborhood.trim()) return "Preencha o campo Bairro.";
  if (!data.cityState.trim()) return "Preencha o campo Cidade / Estado.";
  return null;
}

interface DbUserRow {
  id: string;
  login?: string | null;
  full_name: string;
  birth_date: string;
  cpf: string;
  whatsapp: string;
  password: string;
  street: string;
  number: string;
  neighborhood: string;
  city_state: string;
  avatar_url: string;
  created_at: string;
}

interface DbOrderRow {
  id: string;
  user_id: string;
  items: CartItem[];
  subtotal_value: number | string;
  shipping_option: ShippingOption;
  shipping_value: number | string;
  total_value: number | string;
  pix_key: string;
  pix_payload: string;
  created_at: string;
  paid_at: string | null;
  status: "pendente_pagamento" | "pago";
}

interface DbArtLikeRow {
  art_id: number;
  user_id: string;
}

interface DbArtCommentRow {
  id: string;
  art_id: number;
  user_id: string;
  author_name: string;
  author_avatar: string;
  content: string;
  created_at: string;
}

function mapUserRow(row: DbUserRow): UserAccount {
  return {
    id: row.id,
    login: row.login?.trim() || row.cpf,
    fullName: row.full_name,
    birthDate: row.birth_date,
    cpf: row.cpf,
    whatsapp: row.whatsapp,
    password: row.password,
    street: row.street,
    number: row.number,
    neighborhood: row.neighborhood,
    cityState: row.city_state,
    avatarUrl: row.avatar_url || DEFAULT_USER_AVATAR,
    createdAt: row.created_at,
  };
}

function mapOrderRow(row: DbOrderRow): OrderRecord {
  return {
    id: row.id,
    userId: row.user_id,
    items: Array.isArray(row.items) ? row.items : [],
    subtotalValue: Number(row.subtotal_value ?? 0),
    shippingOption: row.shipping_option,
    shippingValue: Number(row.shipping_value ?? 0),
    totalValue: Number(row.total_value ?? 0),
    pixKey: row.pix_key,
    pixPayload: row.pix_payload,
    createdAt: row.created_at,
    paidAt: row.paid_at ?? undefined,
    status: row.status,
  };
}

function mapCommentRow(row: DbArtCommentRow): ArtComment {
  return {
    id: row.id,
    artId: Number(row.art_id),
    userId: row.user_id,
    authorName: row.author_name,
    authorAvatar: row.author_avatar || DEFAULT_USER_AVATAR,
    content: row.content,
    createdAt: row.created_at,
  };
}

export const db = {
  async getArts(fallbackArts: ArtItem[]): Promise<ArtItem[]> {
    const { data, error } = await supabase.from("arts").select("id, status");
    if (error || !data) return fallbackArts;

    if (data.length === 0) {
      await supabase.from("arts").upsert(
        fallbackArts.map((a) => ({ id: a.id, status: a.status })),
        { onConflict: "id" }
      );
      return fallbackArts;
    }

    const statusById = new Map<number, ArtStatus>(
      data.map((row: { id: number; status: ArtStatus }) => [row.id, row.status])
    );

    return fallbackArts.map((baseArt) => ({
      ...baseArt,
      status: statusById.get(baseArt.id) ?? baseArt.status,
    }));
  },

  async saveArts(arts: ArtItem[]): Promise<void> {
    await supabase.from("arts").upsert(
      arts.map((art) => ({
        id: art.id,
        status: art.status,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "id" }
    );
  },

  isAdminLoggedIn(): boolean {
    return localStorage.getItem(SESSION_KEYS.adminSession) === "true";
  },

  async getAllPaidOrdersWithUsers(): Promise<
    Array<{ order: OrderRecord; buyer: UserAccount | null }>
  > {
    const [{ data: ordersData }, { data: usersData }] = await Promise.all([
      supabase
        .from("orders")
        .select("*")
        .eq("status", "pago")
        .order("paid_at", { ascending: false }),
      supabase.from("users").select("*"),
    ]);

    const users: UserAccount[] = ((usersData ?? []) as DbUserRow[]).map(
      (r: DbUserRow) => mapUserRow(r)
    );
    const userMap = new Map<string, UserAccount>(
      users.map((u: UserAccount) => [u.id, u])
    );

    return ((ordersData ?? []) as DbOrderRow[]).map((row: DbOrderRow) => {
      const order = mapOrderRow(row);
      return {
        order,
        buyer: userMap.get(order.userId) ?? null,
      };
    });
  },

  async getCurrentUser(): Promise<UserAccount | null> {
    const currentId = localStorage.getItem(SESSION_KEYS.currentUserId);
    if (!currentId) return null;

    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("id", currentId)
      .maybeSingle();

    if (error || !data) return null;
    return mapUserRow(data as DbUserRow);
  },

  async login(
    identifierInput: string,
    passwordInput: string
  ): Promise<{
    ok: boolean;
    role?: "admin" | "user";
    message?: string;
    user?: UserAccount;
  }> {
    const trimmedId = identifierInput.trim();
    if (!trimmedId) {
      return { ok: false, message: "Informe seu CPF ou login." };
    }
    if (!passwordInput.trim()) {
      return { ok: false, message: "Informe a sua senha." };
    }

    if (trimmedId.toLowerCase() === ADMIN_LOGIN.toLowerCase()) {
      if (passwordInput === ADMIN_PASSWORD) {
        localStorage.setItem(SESSION_KEYS.adminSession, "true");
        localStorage.removeItem(SESSION_KEYS.currentUserId);
        return { ok: true, role: "admin" };
      }
      return { ok: false, message: "Senha de administrador incorreta." };
    }

    let matchedRow: DbUserRow | null = null;
    const cleanCpf = normalizeCpf(trimmedId);

    if (cleanCpf.length === 11) {
      const { data, error } = await supabase
        .from("users")
        .select("*")
        .eq("cpf", cleanCpf)
        .maybeSingle();
      if (!error && data) {
        matchedRow = data as DbUserRow;
      }
    }

    if (!matchedRow) {
      const cleanLogin = normalizeLogin(trimmedId);
      const { data, error } = await supabase
        .from("users")
        .select("*")
        .ilike("login", cleanLogin)
        .maybeSingle();
      if (!error && data) {
        matchedRow = data as DbUserRow;
      }
    }

    if (!matchedRow) {
      return {
        ok: false,
        message:
          "Usuário não encontrado. Verifique seu Login/CPF ou clique em 'Não é registrado ainda? Registrar'.",
      };
    }

    const user = mapUserRow(matchedRow);
    if (user.password && user.password !== passwordInput) {
      return { ok: false, message: "Senha incorreta." };
    }

    localStorage.setItem(SESSION_KEYS.adminSession, "false");
    localStorage.setItem(SESSION_KEYS.currentUserId, user.id);
    return { ok: true, role: "user", user };
  },

  logout(): void {
    localStorage.removeItem(SESSION_KEYS.currentUserId);
    localStorage.setItem(SESSION_KEYS.adminSession, "false");
  },

  async registerUser(
    input: UserRegistrationInput
  ): Promise<{ ok: boolean; message?: string; user?: UserAccount }> {
    const fieldError = validateRequiredFields(input);
    if (fieldError) return { ok: false, message: fieldError };

    const cleanLogin = input.login.trim();
    const normalizedLogin = normalizeLogin(cleanLogin);
    const cleanCpf = normalizeCpf(input.cpf);
    if (cleanCpf.length !== 11) {
      return { ok: false, message: "Preencha um CPF válido com 11 dígitos." };
    }

    const [{ data: existingCpf }, { data: existingLogin }] = await Promise.all([
      supabase.from("users").select("id").eq("cpf", cleanCpf).maybeSingle(),
      supabase
        .from("users")
        .select("id")
        .ilike("login", normalizedLogin)
        .maybeSingle(),
    ]);

    if (existingCpf) {
      return {
        ok: false,
        message: "Este CPF já está cadastrado. Entre na sua conta para acessar.",
      };
    }

    if (existingLogin) {
      return {
        ok: false,
        message: "Este Login já está em uso. Escolha outro login.",
      };
    }

    const newRow: DbUserRow = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      login: cleanLogin,
      full_name: input.fullName.trim(),
      birth_date: input.birthDate.trim(),
      cpf: cleanCpf,
      whatsapp: normalizePhone(input.whatsapp),
      password: input.password,
      street: input.street.trim(),
      number: input.number.trim(),
      neighborhood: input.neighborhood.trim(),
      city_state: input.cityState.trim(),
      avatar_url: input.avatarUrl?.trim() || DEFAULT_USER_AVATAR,
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("users")
      .insert(newRow)
      .select("*")
      .single();

    if (error || !data) {
      return { ok: false, message: "Não foi possível concluir o cadastro." };
    }

    const user = mapUserRow(data as DbUserRow);
    localStorage.setItem(SESSION_KEYS.adminSession, "false");
    localStorage.setItem(SESSION_KEYS.currentUserId, user.id);
    return { ok: true, user };
  },

  async updateProfile(
    userId: string,
    input: UserProfileUpdateInput
  ): Promise<{ ok: boolean; message?: string; user?: UserAccount }> {
    const fieldError = validateRequiredFields(input);
    if (fieldError) return { ok: false, message: fieldError };

    const cleanLogin = input.login.trim();
    const normalizedLogin = normalizeLogin(cleanLogin);

    const { data: conflictUser } = await supabase
      .from("users")
      .select("id")
      .ilike("login", normalizedLogin)
      .neq("id", userId)
      .maybeSingle();

    if (conflictUser) {
      return {
        ok: false,
        message: "Este Login já está em uso por outra conta.",
      };
    }

    const { data, error } = await supabase
      .from("users")
      .update({
        login: cleanLogin,
        full_name: input.fullName.trim(),
        birth_date: input.birthDate.trim(),
        whatsapp: normalizePhone(input.whatsapp),
        password: input.password,
        street: input.street.trim(),
        number: input.number.trim(),
        neighborhood: input.neighborhood.trim(),
        city_state: input.cityState.trim(),
        avatar_url: input.avatarUrl?.trim() || DEFAULT_USER_AVATAR,
      })
      .eq("id", userId)
      .select("*")
      .single();

    if (error || !data) {
      return { ok: false, message: "Não foi possível atualizar os dados." };
    }

    return { ok: true, user: mapUserRow(data as DbUserRow) };
  },

  async getCart(userId: string | null): Promise<CartItem[]> {
    if (!userId) return [];
    const { data, error } = await supabase
      .from("carts")
      .select("items")
      .eq("user_id", userId)
      .maybeSingle();

    if (error || !data || !Array.isArray(data.items)) return [];
    return data.items as CartItem[];
  },

  async saveCart(userId: string, items: CartItem[]): Promise<void> {
    await supabase.from("carts").upsert(
      {
        user_id: userId,
        items,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
  },

  async getOrdersByUser(userId: string | null): Promise<OrderRecord[]> {
    if (!userId) return [];
    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return (data as DbOrderRow[]).map(mapOrderRow);
  },

  async createOrder(
    userId: string,
    items: CartItem[],
    shippingOption: ShippingOption
  ): Promise<OrderRecord | null> {
    const subtotalValue = items.reduce(
      (sum, item) => sum + item.priceValue * item.quantity,
      0
    );
    const shippingValue =
      shippingOption === "uberaba" ? UBERABA_SHIPPING_FEE : 0;
    const totalValue = subtotalValue + shippingValue;
    const orderId = `ORD${Date.now().toString().slice(-8)}`;

    const pixPayload = buildPixPayload({
      pixKey: ARTIST_PIX_KEY,
      merchantName: "GIOVANNI VITTORAZZE",
      merchantCity: "UBERABA",
      amount: totalValue,
      txId: orderId,
    });

    const newRow: DbOrderRow = {
      id: orderId,
      user_id: userId,
      items,
      subtotal_value: subtotalValue,
      shipping_option: shippingOption,
      shipping_value: shippingValue,
      total_value: totalValue,
      pix_key: ARTIST_PIX_KEY,
      pix_payload: pixPayload,
      created_at: new Date().toISOString(),
      paid_at: null,
      status: "pendente_pagamento",
    };

    const { data, error } = await supabase
      .from("orders")
      .insert(newRow)
      .select("*")
      .single();

    if (error || !data) return null;
    await this.saveCart(userId, []);
    return mapOrderRow(data as DbOrderRow);
  },

  async markOrderAsPaid(
    userId: string,
    orderId: string,
    currentArts: ArtItem[]
  ): Promise<{ orders: OrderRecord[]; arts: ArtItem[] }> {
    const paidAt = new Date().toISOString();
    const { data: updatedOrderRow } = await supabase
      .from("orders")
      .update({ status: "pago", paid_at: paidAt })
      .eq("id", orderId)
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();

    const paidArtIds = new Set(
      ((updatedOrderRow?.items as CartItem[]) ?? []).map((i) => i.artId)
    );

    const updatedArts = currentArts.map((art) =>
      paidArtIds.has(art.id) ? { ...art, status: "vendida" as const } : art
    );
    if (paidArtIds.size > 0) {
      await this.saveArts(updatedArts);
    }

    const orders = await this.getOrdersByUser(userId);
    return { orders, arts: updatedArts };
  },

  async deleteOrder(
    userId: string,
    orderId: string,
    currentArts: ArtItem[]
  ): Promise<{ orders: OrderRecord[]; arts: ArtItem[] }> {
    const { data: targetRow } = await supabase
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .eq("user_id", userId)
      .maybeSingle();

    await supabase
      .from("orders")
      .delete()
      .eq("id", orderId)
      .eq("user_id", userId);

    let updatedArts = currentArts;
    if (targetRow && targetRow.status === "pago") {
      const { data: remainingPaid } = await supabase
        .from("orders")
        .select("items")
        .eq("status", "pago");

      const stillPaidIds = new Set(
        (remainingPaid ?? []).flatMap((r: { items?: CartItem[] }) =>
          (r.items ?? []).map((item) => item.artId)
        )
      );
      const candidateIds = new Set(
        ((targetRow.items as CartItem[]) ?? []).map((item) => item.artId)
      );

      updatedArts = currentArts.map((art) =>
        candidateIds.has(art.id) && !stillPaidIds.has(art.id)
          ? { ...art, status: "disponivel" as const }
          : art
      );
      await this.saveArts(updatedArts);
    }

    const orders = await this.getOrdersByUser(userId);
    return { orders, arts: updatedArts };
  },

  async getArtsEngagement(userId: string | null): Promise<ArtEngagementState> {
    const [{ data: likesData }, { data: commentsData }] = await Promise.all([
      supabase.from("art_likes").select("art_id, user_id"),
      supabase
        .from("art_comments")
        .select("*")
        .order("created_at", { ascending: true }),
    ]);

    const likesCountByArt: Record<number, number> = {};
    const likedSet = new Set<number>();

    for (const row of (likesData ?? []) as DbArtLikeRow[]) {
      const artId = Number(row.art_id);
      likesCountByArt[artId] = (likesCountByArt[artId] ?? 0) + 1;
      if (userId && row.user_id === userId) {
        likedSet.add(artId);
      }
    }

    const commentsByArt: Record<number, ArtComment[]> = {};
    for (const rawComment of (commentsData ?? []) as DbArtCommentRow[]) {
      const mapped = mapCommentRow(rawComment);
      if (!commentsByArt[mapped.artId]) {
        commentsByArt[mapped.artId] = [];
      }
      commentsByArt[mapped.artId].push(mapped);
    }

    return {
      likesCountByArt,
      likedArtIds: Array.from(likedSet),
      commentsByArt,
    };
  },

  async toggleArtLike(
    artId: number,
    user: UserAccount
  ): Promise<ArtEngagementState> {
    const { data: existing } = await supabase
      .from("art_likes")
      .select("art_id")
      .eq("art_id", artId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing) {
      await supabase
        .from("art_likes")
        .delete()
        .eq("art_id", artId)
        .eq("user_id", user.id);
    } else {
      await supabase.from("art_likes").insert({
        art_id: artId,
        user_id: user.id,
      });
    }

    return this.getArtsEngagement(user.id);
  },

  async addArtComment(
    artId: number,
    user: UserAccount,
    content: string
  ): Promise<{ ok: boolean; message?: string; state?: ArtEngagementState }> {
    const cleanText = content.trim();
    if (!cleanText) {
      return { ok: false, message: "Escreva um comentário antes de enviar." };
    }

    const newRow: DbArtCommentRow = {
      id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      art_id: artId,
      user_id: user.id,
      author_name: user.fullName,
      author_avatar: user.avatarUrl || DEFAULT_USER_AVATAR,
      content: cleanText,
      created_at: new Date().toISOString(),
    };

    const { error } = await supabase.from("art_comments").insert(newRow);
    if (error) {
      return { ok: false, message: "Não foi possível salvar o comentário." };
    }

    const state = await this.getArtsEngagement(user.id);
    return { ok: true, state };
  },

  async deleteArtComment(
    commentId: string,
    options: { userId?: string | null; isAdmin?: boolean }
  ): Promise<ArtEngagementState> {
    let query = supabase.from("art_comments").delete().eq("id", commentId);
    if (!options.isAdmin && options.userId) {
      query = query.eq("user_id", options.userId);
    }
    await query;
    return this.getArtsEngagement(options.userId ?? null);
  },
};
