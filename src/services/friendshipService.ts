import { supabase } from "./supabase";
import { calculateLevelFromXp } from "../lib/levelSystem";
import { DEFAULT_USER_AVATAR } from "./database";

export type FriendshipStatus = "pending" | "accepted";

export interface FriendshipRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at: string;
  updated_at: string;
}

export interface FriendProfileItem {
  friendshipId: string;
  userId: string;
  fullName: string;
  avatarUrl: string;
  level: number;
  since?: string;
}

export interface PendingFriendRequestItem {
  friendshipId: string;
  requesterId: string;
  fullName: string;
  avatarUrl: string;
  level: number;
  createdAt: string;
}

export type RelationBetweenUsers =
  | { state: "self" }
  | { state: "none" }
  | { state: "pending_sent"; friendshipId: string }
  | { state: "pending_received"; friendshipId: string }
  | { state: "friends"; friendshipId: string };

function generateFriendshipId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `fr_${crypto.randomUUID()}`;
  }
  return `fr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function isValidImageSource(src?: string | null): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:image/") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("/")
  );
}

export function resolveFriendAvatar(src?: string | null): string {
  return isValidImageSource(src) ? src!.trim() : DEFAULT_USER_AVATAR;
}

async function fetchProfilesMap(
  userIds: string[]
): Promise<Record<string, { fullName: string; avatarUrl: string; level: number }>> {
  const uniqueIds = Array.from(
    new Set(userIds.map((id) => String(id).trim()).filter(Boolean))
  );
  if (uniqueIds.length === 0) return {};

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_url, xp, level")
    .in("id", uniqueIds);

  if (error || !Array.isArray(data)) return {};

  const map: Record<
    string,
    { fullName: string; avatarUrl: string; level: number }
  > = {};
  for (const row of data) {
    const idStr = String(row.id);
    const xpVal = Number(row.xp ?? 0);
    const lvlVal = Number(row.level ?? calculateLevelFromXp(xpVal));
    map[idStr] = {
      fullName: String(row.full_name || "Membro").trim() || "Membro",
      avatarUrl: resolveFriendAvatar(row.avatar_url),
      level: lvlVal,
    };
  }
  return map;
}

async function notifyAddresseeOfFriendRequest(
  requesterId: string,
  addresseeId: string,
  friendshipId: string
): Promise<void> {
  try {
    const profilesMap = await fetchProfilesMap([requesterId]);
    const requesterName = profilesMap[requesterId]?.fullName || "Um membro";

    await supabase.from("store_notifications").insert({
      id: `fnotif_${friendshipId}`,
      type: "atelier",
      title: `${requesterName} enviou uma solicitação de amizade`,
      message: `Clique para responder à solicitação de amizade (${friendshipId}).`,
      target_page: "atelier",
      art_id: null,
      post_id: null,
      created_at: new Date().toISOString(),
    });

    // Caso exista tabela dedicada friend_notifications no seu banco, tenta inserir sem falhar se não existir
    await supabase.from("friend_notifications").insert({
      id: `fnotif_${friendshipId}`,
      recipient_user_id: addresseeId,
      requester_id: requesterId,
      friendship_id: friendshipId,
      actor_name: requesterName,
      is_read: false,
      created_at: new Date().toISOString(),
    });
  } catch {
    // Não bloqueia o envio da solicitação caso a notificação auxiliar falhe
  }
}

export async function getFriendshipRelation(
  currentUserId: string | null | undefined,
  targetUserId: string | null | undefined
): Promise<RelationBetweenUsers> {
  const me = String(currentUserId ?? "").trim();
  const target = String(targetUserId ?? "").trim();

  if (!me || !target) return { state: "none" };
  if (me === target) return { state: "self" };

  const { data, error } = await supabase
    .from("friendships")
    .select("id, requester_id, addressee_id, status, created_at, updated_at")
    .or(
      `and(requester_id.eq.${me},addressee_id.eq.${target}),and(requester_id.eq.${target},addressee_id.eq.${me})`
    )
    .maybeSingle();

  if (error || !data) {
    return { state: "none" };
  }

  const row = data as FriendshipRow;
  if (row.status === "accepted") {
    return { state: "friends", friendshipId: String(row.id) };
  }

  if (String(row.requester_id) === me) {
    return { state: "pending_sent", friendshipId: String(row.id) };
  }

  return { state: "pending_received", friendshipId: String(row.id) };
}

export async function sendFriendRequest(
  requesterId: string,
  addresseeId: string
): Promise<{ ok: boolean; error?: string; friendshipId?: string }> {
  const fromId = String(requesterId ?? "").trim();
  const toId = String(addresseeId ?? "").trim();

  if (!fromId || !toId || fromId === toId) {
    return { ok: false, error: "Usuário inválido para amizade." };
  }

  const existing = await getFriendshipRelation(fromId, toId);
  if (existing.state !== "none") {
    return {
      ok: true,
      friendshipId:
        "friendshipId" in existing ? existing.friendshipId : undefined,
    };
  }

  const friendshipId = generateFriendshipId();
  const now = new Date().toISOString();

  const { error } = await supabase.from("friendships").insert({
    id: friendshipId,
    requester_id: fromId,
    addressee_id: toId,
    status: "pending",
    created_at: now,
    updated_at: now,
  });

  if (error) {
    return { ok: false, error: error.message || "Erro ao enviar solicitação." };
  }

  await notifyAddresseeOfFriendRequest(fromId, toId, friendshipId);

  return { ok: true, friendshipId };
}

export async function acceptFriendRequest(
  friendshipId: string,
  addresseeId: string
): Promise<{ ok: boolean; error?: string }> {
  const fid = String(friendshipId ?? "").trim();
  const uid = String(addresseeId ?? "").trim();
  if (!fid || !uid) return { ok: false, error: "Solicitação inválida." };

  const { error } = await supabase
    .from("friendships")
    .update({
      status: "accepted",
      updated_at: new Date().toISOString(),
    })
    .eq("id", fid)
    .eq("addressee_id", uid);

  if (error) {
    return { ok: false, error: error.message || "Erro ao aceitar amizade." };
  }

  await supabase
    .from("friend_notifications")
    .update({ is_read: true })
    .eq("friendship_id", fid)
    .eq("recipient_user_id", uid);

  return { ok: true };
}

export async function declineOrRemoveFriendship(
  friendshipId: string,
  actorUserId: string
): Promise<{ ok: boolean; error?: string }> {
  const fid = String(friendshipId ?? "").trim();
  const uid = String(actorUserId ?? "").trim();
  if (!fid || !uid) return { ok: false, error: "Registro inválido." };

  const { error } = await supabase
    .from("friendships")
    .delete()
    .eq("id", fid)
    .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`);

  if (error) {
    return { ok: false, error: error.message || "Erro ao remover amizade." };
  }

  await supabase
    .from("friend_notifications")
    .update({ is_read: true })
    .eq("friendship_id", fid)
    .eq("recipient_user_id", uid);

  return { ok: true };
}

export async function listAcceptedFriends(
  userId: string
): Promise<FriendProfileItem[]> {
  const uid = String(userId ?? "").trim();
  if (!uid) return [];

  const { data, error } = await supabase
    .from("friendships")
    .select("id, requester_id, addressee_id, status, updated_at")
    .eq("status", "accepted")
    .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`)
    .order("updated_at", { ascending: false });

  if (error || !Array.isArray(data) || data.length === 0) {
    return [];
  }

  const rows = data as FriendshipRow[];
  const friendIds = rows.map((r) =>
    String(r.requester_id) === uid
      ? String(r.addressee_id)
      : String(r.requester_id)
  );

  const profilesMap = await fetchProfilesMap(friendIds);

  return rows.map((row) => {
    const friendId =
      String(row.requester_id) === uid
        ? String(row.addressee_id)
        : String(row.requester_id);
    const meta = profilesMap[friendId];

    return {
      friendshipId: String(row.id),
      userId: friendId,
      fullName: meta?.fullName ?? "Membro",
      avatarUrl: meta?.avatarUrl ?? DEFAULT_USER_AVATAR,
      level: meta?.level ?? 0,
      since: row.updated_at,
    };
  });
}

export async function listIncomingFriendRequests(
  userId: string
): Promise<PendingFriendRequestItem[]> {
  const uid = String(userId ?? "").trim();
  if (!uid) return [];

  const { data, error } = await supabase
    .from("friendships")
    .select("id, requester_id, addressee_id, status, created_at")
    .eq("addressee_id", uid)
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (error || !Array.isArray(data) || data.length === 0) {
    return [];
  }

  const rows = data as FriendshipRow[];
  const requesterIds = rows.map((r) => String(r.requester_id));
  const profilesMap = await fetchProfilesMap(requesterIds);

  return rows.map((row) => {
    const reqId = String(row.requester_id);
    const meta = profilesMap[reqId];

    return {
      friendshipId: String(row.id),
      requesterId: reqId,
      fullName: meta?.fullName ?? "Membro",
      avatarUrl: meta?.avatarUrl ?? DEFAULT_USER_AVATAR,
      level: meta?.level ?? 0,
      createdAt: row.created_at,
    };
  });
}
