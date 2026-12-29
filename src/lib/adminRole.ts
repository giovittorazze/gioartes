export const ADMIN_USER_IDS = new Set<string>([
  // Cole aqui o seu UUID do Supabase Auth / profiles.id, ex.:
  // "11111111-1111-1111-1111-111111111111",
]);

export const ADMIN_EMAILS = new Set<string>([
  // Cole aqui o seu e-mail de administrador em minúsculas, ex.:
  // "seu-email@dominio.com",
]);

export interface AdminCheckInput {
  userId?: string | null;
  email?: string | null;
}

export function isAdminAccount(input?: AdminCheckInput | null): boolean {
  if (!input) return false;

  const normalizedId = String(input.userId || "").trim();
  if (normalizedId && ADMIN_USER_IDS.has(normalizedId)) {
    return true;
  }

  const normalizedEmail = String(input.email || "").trim().toLowerCase();
  if (normalizedEmail && ADMIN_EMAILS.has(normalizedEmail)) {
    return true;
  }

  return false;
}
