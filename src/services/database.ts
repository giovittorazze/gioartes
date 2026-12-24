import type {
  ArtItem,
  CartItem,
  OrderRecord,
  ShippingOption,
  UserAccount,
  UserProfileUpdateInput,
  UserRegistrationInput,
} from "../types/shop";
import { buildPixPayload } from "./pix";

export const ARTIST_PIX_KEY = "09938218636";
export const UBERABA_SHIPPING_FEE = 25;

// Credenciais da conta administrador (altere conforme desejar)
export const ADMIN_LOGIN = "admin";
export const ADMIN_PASSWORD = "G10v4nn1";

const STORAGE_KEYS = {
  users: "gv_db_users_v1",
  currentUserId: "gv_db_current_user_v1",
  adminSession: "gv_db_admin_session_v1",
  carts: "gv_db_carts_v1",
  orders: "gv_db_orders_v1",
  arts: "gv_db_arts_v1",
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

export function normalizeCpf(cpf: string): string {
  return cpf.replace(/\D/g, "").slice(0, 11);
}

export function formatCpf(cpf: string): string {
  const digits = normalizeCpf(cpf);
  if (digits.length !== 11) return cpf;
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "\$1.\$2.\$3-\$4");
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "").slice(0, 11);
}

export function formatPhone(phone: string): string {
  const digits = normalizePhone(phone);
  if (digits.length === 11) {
    return digits.replace(/(\d{2})(\d{5})(\d{4})/, "(\$1) \$2-\$3");
  }
  if (digits.length === 10) {
    return digits.replace(/(\d{2})(\d{4})(\d{4})/, "(\$1) \$2-\$3");
  }
  return phone;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function validateRequiredFields(data: {
  fullName: string;
  birthDate: string;
  whatsapp: string;
  password: string;
  street: string;
  number: string;
  neighborhood: string;
  cityState: string;
}): string | null {
  if (!data.fullName.trim()) {
    return "Preencha o campo Nome completo.";
  }
  if (!data.birthDate.trim()) {
    return "Preencha o campo Data de nascimento.";
  }
  const cleanPhone = normalizePhone(data.whatsapp);
  if (cleanPhone.length < 10) {
    return "Preencha o campo WhatsApp com DDD (mínimo 10 dígitos).";
  }
  if (!data.password.trim() || data.password.trim().length < 4) {
    return "Preencha o campo Senha (mínimo de 4 caracteres).";
  }
  if (!data.street.trim()) {
    return "Preencha o campo Rua.";
  }
  if (!data.number.trim()) {
    return "Preencha o campo Número.";
  }
  if (!data.neighborhood.trim()) {
    return "Preencha o campo Bairro.";
  }
  if (!data.cityState.trim()) {
    return "Preencha o campo Cidade / Estado.";
  }
  return null;
}

export const db = {
  getArts(fallbackArts: ArtItem[]): ArtItem[] {
    const saved = readJson<ArtItem[] | null>(STORAGE_KEYS.arts, null);
    if (!saved || !Array.isArray(saved) || saved.length === 0) {
      writeJson(STORAGE_KEYS.arts, fallbackArts);
      return fallbackArts;
    }

    const savedById = new Map(saved.map((art) => [art.id, art]));
    return fallbackArts.map((baseArt) => {
      const existing = savedById.get(baseArt.id);
      return existing ? { ...baseArt, status: existing.status } : baseArt;
    });
  },

  saveArts(arts: ArtItem[]): void {
    writeJson(STORAGE_KEYS.arts, arts);
  },

  isAdminLoggedIn(): boolean {
    return Boolean(readJson<boolean>(STORAGE_KEYS.adminSession, false));
  },

  logoutAdmin(): void {
    writeJson(STORAGE_KEYS.adminSession, false);
  },

  getAllPaidOrdersWithUsers(): Array<{
    order: OrderRecord;
    buyer: UserAccount | null;
  }> {
    const allOrders = readJson<OrderRecord[]>(STORAGE_KEYS.orders, []);
    const users = this.getUsers();
    const userMap = new Map(users.map((u) => [u.id, u]));

    return allOrders
      .filter((order) => order.status === "pago")
      .sort((a, b) =>
        (b.paidAt || b.createdAt).localeCompare(a.paidAt || a.createdAt)
      )
      .map((order) => ({
        order,
        buyer: userMap.get(order.userId) ?? null,
      }));
  },

  getUsers(): UserAccount[] {
    return readJson<UserAccount[]>(STORAGE_KEYS.users, []);
  },

  getCurrentUser(): UserAccount | null {
    const currentId = readJson<string | null>(STORAGE_KEYS.currentUserId, null);
    if (!currentId) return null;
    const users = this.getUsers();
    return users.find((u) => u.id === currentId) ?? null;
  },

  login(
    identifierInput: string,
    passwordInput: string
  ): {
    ok: boolean;
    role?: "admin" | "user";
    message?: string;
    user?: UserAccount;
  } {
    const trimmedId = identifierInput.trim();

    if (!trimmedId) {
      return { ok: false, message: "Informe seu CPF ou login." };
    }
    if (!passwordInput.trim()) {
      return { ok: false, message: "Informe a sua senha." };
    }

    // Identificação automática de administrador
    if (trimmedId.toLowerCase() === ADMIN_LOGIN.toLowerCase()) {
      if (passwordInput === ADMIN_PASSWORD) {
        writeJson(STORAGE_KEYS.adminSession, true);
        writeJson(STORAGE_KEYS.currentUserId, null);
        return { ok: true, role: "admin" };
      }
      return { ok: false, message: "Senha de administrador incorreta." };
    }

    const cleanCpf = normalizeCpf(trimmedId);
    if (cleanCpf.length !== 11) {
      return { ok: false, message: "Informe um CPF válido com 11 dígitos." };
    }

    const user = this.getUsers().find((u) => normalizeCpf(u.cpf) === cleanCpf);
    if (!user) {
      return {
        ok: false,
        message: "CPF não encontrado. Clique em 'Não é registrado ainda? Registrar'.",
      };
    }

    if (user.password && user.password !== passwordInput) {
      return { ok: false, message: "Senha incorreta." };
    }

    writeJson(STORAGE_KEYS.adminSession, false);
    writeJson(STORAGE_KEYS.currentUserId, user.id);
    return { ok: true, role: "user", user };
  },

  logout(): void {
    writeJson(STORAGE_KEYS.currentUserId, null);
    writeJson(STORAGE_KEYS.adminSession, false);
  },

  registerUser(
    input: UserRegistrationInput
  ): { ok: boolean; message?: string; user?: UserAccount } {
    const fieldError = validateRequiredFields(input);
    if (fieldError) {
      return { ok: false, message: fieldError };
    }

    const cleanCpf = normalizeCpf(input.cpf);
    if (cleanCpf.length !== 11) {
      return { ok: false, message: "Preencha um CPF válido com 11 dígitos." };
    }

    const users = this.getUsers();
    const cpfExists = users.some((u) => normalizeCpf(u.cpf) === cleanCpf);
    if (cpfExists) {
      return {
        ok: false,
        message: "Este CPF já está cadastrado. Entre na sua conta para acessar.",
      };
    }

    const newUser: UserAccount = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fullName: input.fullName.trim(),
      birthDate: input.birthDate.trim(),
      cpf: cleanCpf,
      whatsapp: normalizePhone(input.whatsapp),
      password: input.password,
      street: input.street.trim(),
      number: input.number.trim(),
      neighborhood: input.neighborhood.trim(),
      cityState: input.cityState.trim(),
      avatarUrl: input.avatarUrl?.trim() || DEFAULT_USER_AVATAR,
      createdAt: new Date().toISOString(),
    };

    writeJson(STORAGE_KEYS.users, [...users, newUser]);
    writeJson(STORAGE_KEYS.adminSession, false);
    writeJson(STORAGE_KEYS.currentUserId, newUser.id);
    return { ok: true, user: newUser };
  },

  updateProfile(
    userId: string,
    input: UserProfileUpdateInput
  ): { ok: boolean; message?: string; user?: UserAccount } {
    const fieldError = validateRequiredFields(input);
    if (fieldError) {
      return { ok: false, message: fieldError };
    }

    const users = this.getUsers();
    const idx = users.findIndex((u) => u.id === userId);
    if (idx === -1) {
      return { ok: false, message: "Usuário não encontrado." };
    }

    const updated: UserAccount = {
      ...users[idx],
      fullName: input.fullName.trim(),
      birthDate: input.birthDate.trim(),
      whatsapp: normalizePhone(input.whatsapp),
      password: input.password,
      street: input.street.trim(),
      number: input.number.trim(),
      neighborhood: input.neighborhood.trim(),
      cityState: input.cityState.trim(),
      avatarUrl:
        input.avatarUrl?.trim() || users[idx].avatarUrl || DEFAULT_USER_AVATAR,
    };

    users[idx] = updated;
    writeJson(STORAGE_KEYS.users, users);
    return { ok: true, user: updated };
  },

  getCart(userId: string | null): CartItem[] {
    if (!userId) return [];
    const allCarts = readJson<Record<string, CartItem[]>>(STORAGE_KEYS.carts, {});
    return allCarts[userId] ?? [];
  },

  saveCart(userId: string, items: CartItem[]): void {
    const allCarts = readJson<Record<string, CartItem[]>>(STORAGE_KEYS.carts, {});
    allCarts[userId] = items;
    writeJson(STORAGE_KEYS.carts, allCarts);
  },

  getOrdersByUser(userId: string | null): OrderRecord[] {
    if (!userId) return [];
    const orders = readJson<OrderRecord[]>(STORAGE_KEYS.orders, []);
    return orders
      .filter((order) => order.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  createOrder(
    userId: string,
    items: CartItem[],
    shippingOption: ShippingOption
  ): OrderRecord {
    const orders = readJson<OrderRecord[]>(STORAGE_KEYS.orders, []);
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

    const order: OrderRecord = {
      id: orderId,
      userId,
      items,
      subtotalValue,
      shippingOption,
      shippingValue,
      totalValue,
      pixKey: ARTIST_PIX_KEY,
      pixPayload,
      createdAt: new Date().toISOString(),
      status: "pendente_pagamento",
    };

    writeJson(STORAGE_KEYS.orders, [...orders, order]);
    this.saveCart(userId, []);
    return order;
  },

  markOrderAsPaid(
    userId: string,
    orderId: string,
    currentArts: ArtItem[]
  ): { orders: OrderRecord[]; arts: ArtItem[] } {
    const allOrders = readJson<OrderRecord[]>(STORAGE_KEYS.orders, []);
    let paidArtIds = new Set<number>();

    const updatedOrders = allOrders.map((order) => {
      if (order.id === orderId && order.userId === userId) {
        paidArtIds = new Set((order.items ?? []).map((item) => item.artId));
        return {
          ...order,
          status: "pago" as const,
          paidAt: order.paidAt || new Date().toISOString(),
        };
      }
      return order;
    });

    writeJson(STORAGE_KEYS.orders, updatedOrders);

    const updatedArts = currentArts.map((art) =>
      paidArtIds.has(art.id) ? { ...art, status: "vendida" as const } : art
    );
    this.saveArts(updatedArts);

    const userOrders = updatedOrders
      .filter((order) => order.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { orders: userOrders, arts: updatedArts };
  },

  deleteOrder(
    userId: string,
    orderId: string,
    currentArts: ArtItem[]
  ): { orders: OrderRecord[]; arts: ArtItem[] } {
    const allOrders = readJson<OrderRecord[]>(STORAGE_KEYS.orders, []);
    const targetOrder = allOrders.find(
      (order) => order.id === orderId && order.userId === userId
    );
    const remainingOrders = allOrders.filter(
      (order) => !(order.id === orderId && order.userId === userId)
    );

    writeJson(STORAGE_KEYS.orders, remainingOrders);

    let updatedArts = currentArts;
    if (targetOrder && targetOrder.status === "pago") {
      const stillPaidArtIds = new Set(
        remainingOrders
          .filter((o) => o.status === "pago")
          .flatMap((o) => (o.items ?? []).map((item) => item.artId))
      );
      const candidateIds = new Set(
        (targetOrder.items ?? []).map((item) => item.artId)
      );

      updatedArts = currentArts.map((art) =>
        candidateIds.has(art.id) && !stillPaidArtIds.has(art.id)
          ? { ...art, status: "disponivel" as const }
          : art
      );
      this.saveArts(updatedArts);
    }

    const userOrders = remainingOrders
      .filter((order) => order.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { orders: userOrders, arts: updatedArts };
  },
};
