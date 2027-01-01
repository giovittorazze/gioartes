import type {
  ArtComment,
  ArtEngagementState,
  ArtItem,
  ArtShippingSpec,
  ArtStatus,
  CartItem,
  OrderDeliveryStatus,
  OrderRecord,
  PaymentMethod,
  ShippingOption,
  UserAccount,
  UserAddress,
  UserProfileUpdateInput,
  UserRegistrationInput,
} from "../types/shop";
import { resolveArtShippingSpec } from "./correiosShipping";
import { buildPixPayload } from "./pix";
import { supabase } from "./supabaseClient";

export const ARTIST_PIX_KEY = "09938218636";
export const UBERABA_SHIPPING_FEE = 0;

export const ADMIN_LOGIN = "admin";
export const ADMIN_PASSWORD = "G10v4nn1";

const SESSION_KEYS = {
  currentUserId: "gv_db_current_user_v1",
  adminSession: "gv_db_admin_session_v1",
  addressExtrasByUser: "gv_db_user_address_extras_v1",
};

interface AddressExtras {
  cep?: string;
  complement?: string;
  city?: string;
  state?: string;
}

function readAddressExtrasMap(): Record<string, AddressExtras> {
  try {
    const raw = localStorage.getItem(SESSION_KEYS.addressExtrasByUser);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function getAddressExtras(userId: string): AddressExtras {
  const map = readAddressExtrasMap();
  return map[userId] ?? {};
}

function saveAddressExtras(userId: string, extras: AddressExtras): void {
  try {
    const map = readAddressExtrasMap();
    map[userId] = {
      ...map[userId],
      ...extras,
    };
    localStorage.setItem(SESSION_KEYS.addressExtrasByUser, JSON.stringify(map));
  } catch {
    // Ignora falhas de armazenamento local
  }
}

function parseCityState(cityState?: string | null): {
  city: string;
  state: string;
} {
  const clean = (cityState ?? "").trim();
  if (!clean) return { city: "", state: "" };

  const parts = clean.split(/\s*[-/]\s*/);
  if (parts.length >= 2) {
    const stateCandidate = parts[parts.length - 1].trim().toUpperCase();
    const cityCandidate = parts.slice(0, -1).join(" - ").trim();
    return { city: cityCandidate, state: stateCandidate };
  }

  return { city: clean, state: "" };
}

export const DEFAULT_USER_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="60" fill="#7c6cf0"/>
      <circle cx="60" cy="46" r="20" fill="#ffffff"/>
      <path d="M22 104c4-20 20-32 38-32s34 12 38 32" fill="#ffffff"/>
    </svg>
  `);

export function isValidEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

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
    return digits.replace(/(\d{2})(\d{5})(\d{4})/, "(\$1) $2-$3");
  }
  if (digits.length === 10) {
    return digits.replace(/(\d{2})(\d{4})(\d{4})/, "(\$1) $2-$3");
  }
  return phone;
}

interface NormalizedUserPayload {
  login: string;
  email: string;
  fullName: string;
  birthDate: string;
  cpf: string;
  whatsapp: string;
  phone: string;
  password: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  cityState: string;
  cep: string;
  city: string;
  state: string;
  avatarUrl: string;
}

function buildCityState(
  cityState?: string,
  city?: string,
  state?: string
): string {
  const cleanCity = city?.trim() ?? "";
  const cleanState = state?.trim().toUpperCase() ?? "";
  if (cleanCity && cleanState) return `${cleanCity} - ${cleanState}`;
  if (cleanCity) return cleanCity;
  if (cityState?.trim()) return cityState.trim();
  return cleanState;
}

function normalizeRegistrationPayload(
  input: UserRegistrationInput
): NormalizedUserPayload {
  const addr: Partial<UserAddress> = input.address ?? {};
  const street = (input.street ?? addr.street ?? "").trim();
  const number = (input.number ?? addr.number ?? "").trim();
  const neighborhood = (input.neighborhood ?? addr.neighborhood ?? "").trim();
  const parsedExistingCityState = parseCityState(
    input.cityState ?? addr.cityState
  );
  const city = (addr.city ?? parsedExistingCityState.city).trim();
  const state = (addr.state ?? parsedExistingCityState.state)
    .trim()
    .toUpperCase();
  const cityState = buildCityState(
    input.cityState ?? addr.cityState,
    city,
    state
  );
  const contactPhone = (input.whatsapp ?? input.phone ?? "").trim();
  const email = (input.email ?? "").trim().toLowerCase();
  const login = (input.login ?? email).trim();

  return {
    login,
    email,
    fullName: (input.fullName ?? "").trim(),
    birthDate: (input.birthDate ?? "").trim(),
    cpf: normalizeCpf(input.cpf ?? ""),
    whatsapp: contactPhone,
    phone: contactPhone,
    password: input.password ?? "",
    street,
    number,
    complement: (addr.complement ?? "").trim(),
    neighborhood,
    cityState,
    cep: (addr.cep ?? "").trim(),
    city,
    state,
    avatarUrl: input.avatarUrl?.trim() || DEFAULT_USER_AVATAR,
  };
}

function normalizeProfileUpdatePayload(
  input: UserProfileUpdateInput,
  existingUser?: UserAccount
): NormalizedUserPayload {
  const existingAddr: Partial<UserAddress> = existingUser?.address ?? {};
  const nextAddr: Partial<UserAddress> = input.address ?? {};
  const extras = existingUser?.id ? getAddressExtras(existingUser.id) : {};

  const street = (
    input.street ??
    nextAddr.street ??
    existingUser?.street ??
    existingAddr.street ??
    ""
  ).trim();

  const number = (
    input.number ??
    nextAddr.number ??
    existingUser?.number ??
    existingAddr.number ??
    ""
  ).trim();

  const neighborhood = (
    input.neighborhood ??
    nextAddr.neighborhood ??
    existingUser?.neighborhood ??
    existingAddr.neighborhood ??
    ""
  ).trim();

  const parsedFallbackCityState = parseCityState(
    existingUser?.cityState ?? existingAddr.cityState
  );

  const city = (
    nextAddr.city ??
    existingAddr.city ??
    extras.city ??
    parsedFallbackCityState.city
  ).trim();

  const state = (
    nextAddr.state ??
    existingAddr.state ??
    extras.state ??
    parsedFallbackCityState.state
  )
    .trim()
    .toUpperCase();

  const cityState =
    nextAddr.city !== undefined || nextAddr.state !== undefined
      ? buildCityState(undefined, city, state)
      : buildCityState(
        input.cityState ??
        nextAddr.cityState ??
        existingUser?.cityState ??
        existingAddr.cityState,
        city,
        state
      );

  const cep = (nextAddr.cep ?? existingAddr.cep ?? extras.cep ?? "").trim();

  const complement = (
    nextAddr.complement ??
    existingAddr.complement ??
    extras.complement ??
    ""
  ).trim();

  const contactPhone = (
    input.whatsapp ??
    input.phone ??
    existingUser?.whatsapp ??
    existingUser?.phone ??
    ""
  ).trim();

  const email = (input.email ?? existingUser?.email ?? "").trim().toLowerCase();
  const login = (input.login ?? existingUser?.login ?? email).trim();
  const fullName = (input.fullName ?? existingUser?.fullName ?? "").trim();
  const existingBirthDate = (existingUser?.birthDate ?? "").trim();
  const lockedBirthDate = existingBirthDate
    ? existingBirthDate
    : (input.birthDate ?? "").trim();

  return {
    login,
    email,
    fullName,
    birthDate: lockedBirthDate,
    cpf: normalizeCpf(input.cpf ?? existingUser?.cpf ?? ""),
    whatsapp: contactPhone,
    phone: contactPhone,
    password:
      input.password && input.password.trim()
        ? input.password
        : existingUser?.password ?? "",
    street,
    number,
    complement,
    neighborhood,
    cityState,
    cep,
    city,
    state,
    avatarUrl:
      input.avatarUrl?.trim() ||
      existingUser?.avatarUrl ||
      DEFAULT_USER_AVATAR,
  };
}

function validateRequiredFields(
  data: NormalizedUserPayload,
  options: { requireBirthDate?: boolean; isRegistration?: boolean } = {}
): string | null {
  const requireBirthDate = options.requireBirthDate ?? false;
  const isRegistration = options.isRegistration ?? false;

  const cleanLogin = data.login.trim();
  if (!cleanLogin) return "Preencha o campo Login ou E-mail.";
  if (cleanLogin.length < 3) {
    return "O campo Login deve ter pelo menos 3 caracteres.";
  }
  if (normalizeLogin(cleanLogin) === ADMIN_LOGIN.toLowerCase()) {
    return "Este Login não está disponível.";
  }

  const candidateEmail = (data.email || cleanLogin).trim().toLowerCase();
  if (!isValidEmail(candidateEmail)) {
    return "Informe um endereço de e-mail válido (exemplo: nome@dominio.com).";
  }

  if (!data.fullName.trim()) return "Preencha o campo Nome completo.";
  if (requireBirthDate && !data.birthDate.trim()) {
    return "Preencha o campo Data de nascimento.";
  }
  if (normalizePhone(data.whatsapp).length < 10) {
    return "Preencha o campo WhatsApp / Telefone com DDD (mínimo 10 dígitos).";
  }

  const minPass = isRegistration ? 6 : 4;
  if (!data.password.trim() || data.password.trim().length < minPass) {
    return `Preencha o campo Senha (mínimo de ${minPass} caracteres).`;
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
  email?: string | null;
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

interface DbArtRow {
  id: number;
  status: ArtStatus;
  shipping_spec?: Partial<ArtShippingSpec> | null;
}

interface DbOrderRow {
  id: string;
  user_id: string;
  items: CartItem[];
  subtotal_value: number | string;
  shipping_option: ShippingOption;
  shipping_service_name?: string | null;
  shipping_cep?: string | null;
  shipping_value: number | string;
  total_value: number | string;
  payment_method?: PaymentMethod | null;
  installments?: number | null;
  installment_value?: number | string | null;
  mp_payment_id?: string | null;
  pix_key: string;
  pix_payload: string;
  created_at: string;
  paid_at: string | null;
  status: "pendente_pagamento" | "pago";
  delivery_status?: OrderDeliveryStatus | "delivered" | "pending" | null;
  delivered_at?: string | null;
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

export interface OrderPaymentDetails {
  paymentMethod?: PaymentMethod;
  installments?: number;
  installmentValue?: number;
  mpPaymentId?: string;
}

export interface CreateOrderShippingDetails {
  shippingOption: ShippingOption;
  shippingValue: number;
  shippingServiceName?: string;
  shippingCep?: string;
}

function normalizeDeliveryStatus(raw?: string | null): OrderDeliveryStatus {
  if (raw === "entregue" || raw === "delivered") {
    return "entregue";
  }
  return "pendente";
}

function mapUserRow(
  row: DbUserRow,
  overrideExtras?: AddressExtras
): UserAccount {
  const loginValue = row.login?.trim() || row.email?.trim() || row.cpf;
  const emailValue = row.email?.trim() || row.login?.trim() || "";
  const avatar = row.avatar_url || DEFAULT_USER_AVATAR;
  const parsed = parseCityState(row.city_state);
  const storedExtras = getAddressExtras(row.id);

  const city = (
    overrideExtras?.city ??
    storedExtras.city ??
    parsed.city
  ).trim();
  const state = (
    overrideExtras?.state ??
    storedExtras.state ??
    parsed.state
  )
    .trim()
    .toUpperCase();
  const cep = (overrideExtras?.cep ?? storedExtras.cep ?? "").trim();
  const complement = (
    overrideExtras?.complement ??
    storedExtras.complement ??
    ""
  ).trim();

  return {
    id: row.id,
    login: loginValue,
    email: emailValue,
    fullName: row.full_name,
    birthDate: row.birth_date,
    cpf: row.cpf,
    whatsapp: row.whatsapp,
    phone: row.whatsapp,
    password: row.password,
    street: row.street,
    number: row.number,
    neighborhood: row.neighborhood,
    cityState: row.city_state,
    avatarUrl: avatar,
    createdAt: row.created_at,
    address: {
      cep,
      street: row.street,
      number: row.number,
      complement,
      neighborhood: row.neighborhood,
      city,
      state,
      cityState: row.city_state,
    },
  };
}

function mapOrderRow(row: DbOrderRow): OrderRecord {
  const parsedInstallmentValue =
    row.installment_value !== null && row.installment_value !== undefined
      ? Number(row.installment_value)
      : undefined;

  return {
    id: row.id,
    userId: row.user_id,
    items: Array.isArray(row.items) ? row.items : [],
    subtotalValue: Number(row.subtotal_value ?? 0),
    shippingOption: row.shipping_option,
    shippingServiceName: row.shipping_service_name ?? undefined,
    shippingCep: row.shipping_cep ?? undefined,
    shippingValue: Number(row.shipping_value ?? 0),
    totalValue: Number(row.total_value ?? 0),
    paymentMethod: row.payment_method ?? "pix",
    installments: row.installments ?? 1,
    installmentValue: parsedInstallmentValue,
    mpPaymentId: row.mp_payment_id ?? undefined,
    pixKey: row.pix_key,
    pixPayload: row.pix_payload,
    createdAt: row.created_at,
    paidAt: row.paid_at ?? undefined,
    status: row.status,
    deliveryStatus: normalizeDeliveryStatus(row.delivery_status),
    deliveredAt: row.delivered_at ?? undefined,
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

async function ensureLegacyUserInSupabaseAuth(
  user: UserAccount,
  passwordInput: string
): Promise<void> {
  const candidateEmail = (user.email || user.login || "").trim().toLowerCase();
  if (!isValidEmail(candidateEmail) || !passwordInput || passwordInput.length < 6) {
    return;
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData?.session?.user?.email?.toLowerCase() === candidateEmail) {
      return;
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: candidateEmail,
      password: passwordInput,
    });

    if (!signInError) {
      return;
    }

    await supabase.auth.signUp({
      email: candidateEmail,
      password: passwordInput,
      options: {
        data: {
          full_name: user.fullName,
          phone: normalizePhone(user.whatsapp || user.phone || ""),
        },
      },
    });
  } catch {
    // Mantém o fluxo do login local intacto caso o Auth não esteja disponível
  }
}

export const db = {
  async getArts(fallbackArts: ArtItem[]): Promise<ArtItem[]> {
    const { data, error } = await supabase
      .from("arts")
      .select("id, status, shipping_spec");

    const baseWithSpecs = fallbackArts.map((art) => ({
      ...art,
      shippingSpec: resolveArtShippingSpec(art.shippingSpec),
    }));

    if (error || !data) return baseWithSpecs;

    if (data.length === 0) {
      await supabase.from("arts").upsert(
        baseWithSpecs.map((a) => ({
          id: a.id,
          status: a.status,
          shipping_spec: a.shippingSpec,
        })),
        { onConflict: "id" }
      );
      return baseWithSpecs;
    }

    const rowById = new Map<number, DbArtRow>(
      (data as DbArtRow[]).map((row) => [Number(row.id), row])
    );

    return baseWithSpecs.map((baseArt) => {
      const dbRow = rowById.get(baseArt.id);
      return {
        ...baseArt,
        status: dbRow?.status ?? baseArt.status,
        shippingSpec: resolveArtShippingSpec(
          dbRow?.shipping_spec ?? baseArt.shippingSpec
        ),
      };
    });
  },

  async saveArts(arts: ArtItem[]): Promise<void> {
    await supabase.from("arts").upsert(
      arts.map((art) => ({
        id: art.id,
        status: art.status,
        shipping_spec: resolveArtShippingSpec(art.shippingSpec),
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "id" }
    );
  },

  async updateArtShippingSpec(
    artId: number,
    spec: ArtShippingSpec
  ): Promise<{ ok: boolean; spec?: ArtShippingSpec; message?: string }> {
    if (!this.isAdminLoggedIn()) {
      return {
        ok: false,
        message: "Apenas o administrador pode editar as medidas de envio.",
      };
    }

    const normalizedSpec = resolveArtShippingSpec(spec);

    const { error } = await supabase.from("arts").upsert(
      {
        id: artId,
        shipping_spec: normalizedSpec,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    if (error) {
      console.error("Erro ao salvar shipping_spec da obra:", error);
      return {
        ok: false,
        message: "Não foi possível salvar os dados dos Correios na tabela arts.",
      };
    }

    return { ok: true, spec: normalizedSpec };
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

  async markOrderAsDeliveredByAdmin(
    orderId: string
  ): Promise<{ ok: boolean; deliveredAt?: string; message?: string }> {
    if (!this.isAdminLoggedIn()) {
      return {
        ok: false,
        message: "Apenas o administrador pode marcar o pedido como entregue.",
      };
    }

    const deliveredAt = new Date().toISOString();

    const { error } = await supabase
      .from("orders")
      .update({
        delivery_status: "entregue",
        delivered_at: deliveredAt,
      })
      .eq("id", orderId);

    if (error) {
      console.error("Erro ao marcar pedido como entregue:", error);
      return {
        ok: false,
        message: "Não foi possível atualizar o status de entrega no banco.",
      };
    }

    return { ok: true, deliveredAt };
  },

  async getUserById(userId: string): Promise<UserAccount | null> {
    const cleanId = String(userId || "").trim();
    if (!cleanId) return null;

    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("id", cleanId)
      .maybeSingle();

    if (error || !data) return null;
    return mapUserRow(data as DbUserRow);
  },

  async getCurrentUser(): Promise<UserAccount | null> {
    const currentId = localStorage.getItem(SESSION_KEYS.currentUserId);
    if (!currentId) return null;
    return this.getUserById(currentId);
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
      return { ok: false, message: "Informe seu CPF, e-mail ou login." };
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
      const cleanIdentifier = normalizeLogin(trimmedId);
      const { data, error } = await supabase
        .from("users")
        .select("*")
        .or(`login.ilike.${cleanIdentifier},email.ilike.${cleanIdentifier}`)
        .limit(1)
        .maybeSingle();
      if (!error && data) {
        matchedRow = data as DbUserRow;
      }
    }

    if (!matchedRow) {
      return {
        ok: false,
        message:
          "Usuário não encontrado. Verifique seu Login/CPF ou clique em 'Cadastrar'.",
      };
    }

    const user = mapUserRow(matchedRow);
    if (user.password && user.password !== passwordInput) {
      return { ok: false, message: "Senha incorreta." };
    }

    await ensureLegacyUserInSupabaseAuth(user, passwordInput);

    localStorage.setItem(SESSION_KEYS.adminSession, "false");
    localStorage.setItem(SESSION_KEYS.currentUserId, user.id);
    return { ok: true, role: "user", user };
  },

  logout(): void {
    localStorage.removeItem(SESSION_KEYS.currentUserId);
    localStorage.setItem(SESSION_KEYS.adminSession, "false");
    void supabase.auth.signOut().catch(() => { });
  },

  async resendConfirmationEmail(
    email: string
  ): Promise<{ ok: boolean; message: string }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      return {
        ok: false,
        message: "Informe um e-mail válido para reenviar a confirmação.",
      };
    }

    const { error } = await supabase.auth.resend({
      type: "signup",
      email: cleanEmail,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
      },
    });

    if (error) {
      return {
        ok: false,
        message:
          error.message ||
          "Não foi possível reenviar o e-mail de confirmação agora.",
      };
    }

    return {
      ok: true,
      message: `Link de confirmação reenviado para ${cleanEmail}. Verifique sua caixa de entrada e spam.`,
    };
  },

  async registerUser(input: UserRegistrationInput): Promise<{
    ok: boolean;
    message?: string;
    user?: UserAccount;
    needsEmailConfirmation?: boolean;
  }> {
    const normalized = normalizeRegistrationPayload(input);
    const fieldError = validateRequiredFields(normalized, {
      requireBirthDate: true,
      isRegistration: true,
    });
    if (fieldError) return { ok: false, message: fieldError };

    const cleanLogin = normalized.login.trim();
    const normalizedLogin = normalizeLogin(cleanLogin);
    const cleanEmail = (normalized.email || cleanLogin).trim().toLowerCase();

    if (!isValidEmail(cleanEmail)) {
      return {
        ok: false,
        message:
          "Informe um e-mail válido (ex.: nome@icloud.com) para confirmar o cadastro.",
      };
    }

    const hasExplicitCpf = Boolean(input.cpf?.trim());
    const cleanCpf = hasExplicitCpf
      ? normalized.cpf
      : `000${Date.now().toString().slice(-8)}`;

    if (hasExplicitCpf && cleanCpf.length !== 11) {
      return { ok: false, message: "Preencha um CPF válido com 11 dígitos." };
    }

    const [{ data: existingCpf }, { data: existingLogin }] = await Promise.all([
      hasExplicitCpf
        ? supabase.from("users").select("id").eq("cpf", cleanCpf).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("users")
        .select("id")
        .or(`login.ilike.${normalizedLogin},email.ilike.${cleanEmail}`)
        .limit(1)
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
        message: "Este Login ou E-mail já está em uso. Escolha outro.",
      };
    }

    const cleanPhone = normalizePhone(normalized.whatsapp);
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: cleanEmail,
      password: normalized.password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: {
          full_name: normalized.fullName,
          phone: cleanPhone,
        },
      },
    });

    if (authError) {
      const msg = String(authError.message || "").toLowerCase();
      if (msg.includes("already registered") || msg.includes("already exists")) {
        return {
          ok: false,
          message:
            "Este e-mail já está registrado na autenticação. Tente entrar ou usar 'Esqueci minha senha'.",
        };
      }
      return {
        ok: false,
        message:
          authError.message ||
          "Não foi possível criar a conta no serviço de autenticação.",
      };
    }

    const userId =
      authData?.user?.id ||
      `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const newRow: DbUserRow = {
      id: userId,
      login: cleanLogin,
      email: cleanEmail,
      full_name: normalized.fullName,
      birth_date: normalized.birthDate,
      cpf: cleanCpf,
      whatsapp: cleanPhone,
      password: normalized.password,
      street: normalized.street,
      number: normalized.number,
      neighborhood: normalized.neighborhood,
      city_state: normalized.cityState,
      avatar_url: normalized.avatarUrl,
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

    const insertedRow = data as DbUserRow;
    saveAddressExtras(insertedRow.id, {
      cep: normalized.cep,
      complement: normalized.complement,
      city: normalized.city,
      state: normalized.state,
    });

    const user = mapUserRow(insertedRow, {
      cep: normalized.cep,
      complement: normalized.complement,
      city: normalized.city,
      state: normalized.state,
    });

    const needsEmailConfirmation = !authData?.session;

    if (!needsEmailConfirmation) {
      localStorage.setItem(SESSION_KEYS.adminSession, "false");
      localStorage.setItem(SESSION_KEYS.currentUserId, user.id);
    }

    return {
      ok: true,
      user,
      needsEmailConfirmation,
      message: needsEmailConfirmation
        ? `Cadastro criado! Enviamos um link de confirmação para ${cleanEmail}. Confirme seu e-mail para ativar a conta.`
        : "Cadastro concluído com sucesso!",
    };
  },

  async updateProfile(
    userId: string,
    input: UserProfileUpdateInput
  ): Promise<{
    ok: boolean;
    message?: string;
    user?: UserAccount;
    emailVerificationPending?: boolean;
  }> {
    const existingUser =
      (await this.getUserById(userId)) ?? (await this.getCurrentUser());
    const normalized = normalizeProfileUpdatePayload(
      input,
      existingUser ?? undefined
    );
    const fieldError = validateRequiredFields(normalized, {
      requireBirthDate: Boolean(existingUser?.birthDate?.trim()),
      isRegistration: false,
    });
    if (fieldError) return { ok: false, message: fieldError };

    const cleanLogin = normalized.login.trim();
    const normalizedLogin = normalizeLogin(cleanLogin);
    const currentEmail = (existingUser?.email || existingUser?.login || "")
      .trim()
      .toLowerCase();
    const requestedEmail = (normalized.email || cleanLogin)
      .trim()
      .toLowerCase();

    if (!isValidEmail(requestedEmail)) {
      return {
        ok: false,
        message: "Informe um e-mail válido (ex.: nome@icloud.com).",
      };
    }

    const isEmailChanging = Boolean(
      currentEmail && requestedEmail && requestedEmail !== currentEmail
    );

    const { data: conflictUser } = await supabase
      .from("users")
      .select("id")
      .or(`login.ilike.${normalizedLogin},email.ilike.${requestedEmail}`)
      .neq("id", userId)
      .limit(1)
      .maybeSingle();

    if (conflictUser) {
      return {
        ok: false,
        message: "Este Login ou E-mail já está em uso por outra conta.",
      };
    }

    let emailVerificationPending = false;
    let statusMessage: string | undefined;

    if (isEmailChanging) {
      const passwordForAuth =
        (input.password && input.password.trim()) ||
        existingUser?.password ||
        "";

      const { data: sessionData } = await supabase.auth.getSession();
      let activeSession = sessionData?.session ?? null;

      if (
        !activeSession ||
        activeSession.user?.email?.toLowerCase() !== currentEmail
      ) {
        if (!passwordForAuth || passwordForAuth.length < 6) {
          return {
            ok: false,
            message:
              "Para alterar o e-mail com verificação do Supabase, informe sua senha atual ou faça login novamente.",
          };
        }

        const { data: signInData, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: currentEmail,
            password: passwordForAuth,
          });

        if (signInError || !signInData?.session) {
          return {
            ok: false,
            message:
              signInError?.message ||
              "Não foi possível autenticar sua sessão para solicitar a troca de e-mail.",
          };
        }
        activeSession = signInData.session;
      }

      const { data: updatedAuthData, error: authUpdateError } =
        await supabase.auth.updateUser(
          { email: requestedEmail },
          { emailRedirectTo: `${window.location.origin}/` }
        );

      if (authUpdateError) {
        return {
          ok: false,
          message:
            authUpdateError.message ||
            "Não foi possível enviar a verificação do novo e-mail via Supabase.",
        };
      }

      const confirmedImmediatelyInAuth =
        updatedAuthData?.user?.email?.toLowerCase() === requestedEmail;

      if (!confirmedImmediatelyInAuth) {
        emailVerificationPending = true;
        statusMessage = `Enviamos os links de verificação para ${requestedEmail} (e para o e-mail anterior, caso a confirmação dupla esteja ativa). Seu e-mail só será alterado após você clicar no link de confirmação.`;
      }
    }

    const emailToPersist = emailVerificationPending
      ? currentEmail || requestedEmail
      : requestedEmail;
    const loginToPersist =
      emailVerificationPending &&
        normalizeLogin(cleanLogin) === requestedEmail
        ? currentEmail
        : cleanLogin;

    const { data, error } = await supabase
      .from("users")
      .update({
        login: loginToPersist,
        email: emailToPersist,
        full_name: normalized.fullName,
        birth_date: normalized.birthDate,
        whatsapp: normalizePhone(normalized.whatsapp),
        password: normalized.password,
        street: normalized.street,
        number: normalized.number,
        neighborhood: normalized.neighborhood,
        city_state: normalized.cityState,
        avatar_url: normalized.avatarUrl,
      })
      .eq("id", userId)
      .select("*")
      .single();

    if (error || !data) {
      return { ok: false, message: "Não foi possível atualizar os dados." };
    }

    const { error: profileError } = await supabase
      .from("profiles")
      .update({
        full_name: normalized.fullName,
        avatar_url: normalized.avatarUrl,
      })
      .eq("id", userId);

    if (profileError) {
      await supabase.from("profiles").upsert(
        {
          id: userId,
          full_name: normalized.fullName,
          avatar_url: normalized.avatarUrl,
        },
        { onConflict: "id" }
      );
    }

    const updatedRow = data as DbUserRow;
    saveAddressExtras(userId, {
      cep: normalized.cep,
      complement: normalized.complement,
      city: normalized.city,
      state: normalized.state,
    });

    return {
      ok: true,
      message: statusMessage,
      emailVerificationPending,
      user: mapUserRow(updatedRow, {
        cep: normalized.cep,
        complement: normalized.complement,
        city: normalized.city,
        state: normalized.state,
      }),
    };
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
    shippingDetails: ShippingOption | CreateOrderShippingDetails,
    paymentMethod: PaymentMethod = "pix"
  ): Promise<OrderRecord | null> {
    const subtotalValue = items.reduce(
      (sum, item) => sum + item.priceValue * item.quantity,
      0
    );

    const normalizedShipping: CreateOrderShippingDetails =
      typeof shippingDetails === "string"
        ? {
          shippingOption: shippingDetails,
          shippingValue: UBERABA_SHIPPING_FEE,
          shippingServiceName: "Frete Grátis Uberaba",
        }
        : shippingDetails;

    const shippingValue = Number(
      Math.max(0, normalizedShipping.shippingValue ?? 0).toFixed(2)
    );
    const totalValue = Number((subtotalValue + shippingValue).toFixed(2));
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
      shipping_option: normalizedShipping.shippingOption,
      shipping_service_name:
        normalizedShipping.shippingServiceName ||
        (normalizedShipping.shippingOption === "uberaba"
          ? "Frete Grátis Uberaba"
          : "Correios"),
      shipping_cep: normalizedShipping.shippingCep || null,
      shipping_value: shippingValue,
      total_value: totalValue,
      payment_method: paymentMethod,
      installments: 1,
      installment_value: totalValue,
      mp_payment_id: null,
      pix_key: ARTIST_PIX_KEY,
      pix_payload: pixPayload,
      created_at: new Date().toISOString(),
      paid_at: null,
      status: "pendente_pagamento",
      delivery_status: "pendente",
      delivered_at: null,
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
    currentArts: ArtItem[],
    paymentDetails?: OrderPaymentDetails
  ): Promise<{ orders: OrderRecord[]; arts: ArtItem[] }> {
    const paidAt = new Date().toISOString();

    const updatePayload: Partial<DbOrderRow> = {
      status: "pago",
      paid_at: paidAt,
    };

    if (paymentDetails?.paymentMethod) {
      updatePayload.payment_method = paymentDetails.paymentMethod;
    }
    if (paymentDetails?.installments !== undefined) {
      updatePayload.installments = paymentDetails.installments;
    }
    if (paymentDetails?.installmentValue !== undefined) {
      updatePayload.installment_value = Number(
        paymentDetails.installmentValue.toFixed(2)
      );
    }
    if (paymentDetails?.mpPaymentId) {
      updatePayload.mp_payment_id = paymentDetails.mpPaymentId;
    }

    const { data: existingOrder } = await supabase
      .from("orders")
      .select("items")
      .eq("id", orderId)
      .eq("user_id", userId)
      .maybeSingle();

    const { data: updatedOrderRow, error: updateError } = await supabase
      .from("orders")
      .update(updatePayload)
      .eq("id", orderId)
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();

    if (updateError) {
      console.error("Erro ao marcar pedido como pago:", updateError);
    }

    const orderItems =
      (updatedOrderRow?.items as CartItem[] | undefined) ??
      (existingOrder?.items as CartItem[] | undefined) ??
      [];
    const paidArtIds = new Set(orderItems.map((i) => i.artId));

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
