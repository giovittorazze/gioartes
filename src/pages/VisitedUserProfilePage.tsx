import React, { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../services/supabase";
import { DEFAULT_USER_AVATAR } from "../services/database";
import {
  BADGE_MILESTONES,
  getFrameByLevel,
  getHighestUnlockedBadge,
  getUnlockedBadges,
  getXpProgress,
} from "../lib/levelSystem";
import { AvatarWithFrame } from "../components/AvatarWithFrame";
import { BadgeIcon } from "../components/BadgeIcon";

export const PROFILE_UPDATED_EVENT = "gioartes:profile-updated";

export function notifyProfileUpdated(detail?: {
  userId?: string;
  fullName?: string | null;
  avatarUrl?: string | null;
  xp?: number;
}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(PROFILE_UPDATED_EVENT, { detail: detail ?? {} })
  );
}

const PROFILE_ADMIN_USER_IDS = new Set<string>([
  "usr_1798133597018_e8yxz",
]);

const PROFILE_ADMIN_EMAILS = new Set<string>([
  "gvittorazze@icloud.com",
]);

function isProfileAdminAccount(input?: {
  userId?: string | null;
  email?: string | null;
  role?: string | null;
  isAdmin?: boolean | null;
}): boolean {
  if (!input) return false;
  if (input.isAdmin) return true;
  if (String(input.role || "").trim().toLowerCase() === "admin") return true;

  const uid = String(input.userId || "").trim();
  if (uid && PROFILE_ADMIN_USER_IDS.has(uid)) return true;

  const email = String(input.email || "").trim().toLowerCase();
  if (email && PROFILE_ADMIN_EMAILS.has(email)) return true;

  return false;
}

function AdminProfileBadge() {
  return (
    <span className="admin-badge-pill" title="Administrador do Atelier">
      <span className="admin-badge-crown" aria-hidden="true">
        ♛
      </span>
      <span>Administrador</span>
    </span>
  );
}

interface ProfileData {
  id: string;
  full_name: string;
  email?: string | null;
  role?: string | null;
  is_admin?: boolean | null;
  avatar_url: string | null;
  xp: number;
  level: number;
}

interface FriendshipRecord {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted";
  created_at?: string;
  updated_at?: string;
}

interface FriendCardItem {
  friendshipId: string;
  userId: string;
  fullName: string;
  avatarUrl: string;
  level: number;
}

interface IncomingRequestItem {
  friendshipId: string;
  requesterId: string;
  fullName: string;
  avatarUrl: string;
  level: number;
}

type FriendshipRelation =
  | { state: "self" }
  | { state: "none" }
  | { state: "pending_sent"; friendshipId: string }
  | { state: "pending_received"; friendshipId: string }
  | { state: "friends"; friendshipId: string };

interface FriendMilestoneRule {
  count: number;
  bonusXp: number;
  rewards: string[];
}

const XP_PER_FRIENDSHIP = 3;

const FRIEND_MILESTONE_RULES: FriendMilestoneRule[] = [
  { count: 5, bonusXp: 5, rewards: [] },
  { count: 10, bonusXp: 15, rewards: [] },
  { count: 20, bonusXp: 35, rewards: [] },
  { count: 30, bonusXp: 60, rewards: [] },
  { count: 50, bonusXp: 110, rewards: ["Cupom de frete R$ 25"] },
  { count: 100, bonusXp: 250, rewards: ["Cupom de desconto R$ 40"] },
  {
    count: 150,
    bonusXp: 380,
    rewards: ["Cupom de desconto R$ 50", "Cupom de frete R$ 25"],
  },
  {
    count: 200,
    bonusXp: 700,
    rewards: ["Cupom de desconto R$ 60", "Cupom de frete R$ 25"],
  },
  {
    count: 300,
    bonusXp: 1100,
    rewards: ["Cupom de desconto R$ 80", "Cupom de frete R$ 30"],
  },
];

const EXP_GUIDE_ITEMS: Array<{
  title: string;
  xpText: string;
  description: string;
}> = [
  {
    title: "Curtida na Galeria e no Atelier",
    xpText: `+50 EXP`,
    description:
      "Ganho ao curtir publicações/obras na Galeria e no Atelier (e estorno caso a curtida seja removida onde houver estorno ativo).",
  },
  {
    title: "Comentar em obra / publicação",
    xpText: `+10 EXP`,
    description: "EXP obtido ao enviar um comentário.",
  },
  {
    title: "Curtida em comentários",
    xpText: `+3 EXP`,
    description: "EXP obtido ao curtir comentários.",
  },
  {
    title: "Respostas de comentários",
    xpText: `+1 EXP`,
    description: "EXP obtido ao responder um comentário.",
  },
  {
    title: "Visita diária",
    xpText: `+30 EXP`,
    description: "EXP obtido pela visita diária no site.",
  },
  {
    title: "Gastar em obras",
    xpText: "+ 1 EXP por R$ 1,00 gasto",
    description:
      "EXP obtido ao realizar compras/gastos em obras no site (e possíveis ajustes/estornos em caso de cancelamento ou reembolso).",
  },
  {
    title: "Amizade aceita (ambos os lados)",
    xpText: "+3 EXP",
    description:
      "Ganha +3 EXP quando uma amizade é aceita (quem adicionou e quem aceitou).",
  },
  {
    title: "5 amigos no site",
    xpText: "+5 EXP",
    description: "Bônus de EXP ao atingir 5 amigos aceitos.",
  },
  {
    title: "10 amigos no site",
    xpText: "+15 EXP",
    description: "Bônus de EXP ao atingir 10 amigos aceitos.",
  },
  {
    title: "20 amigos no site",
    xpText: "+35 EXP",
    description: "Bônus de EXP ao atingir 20 amigos aceitos.",
  },
  {
    title: "30 amigos no site",
    xpText: "+60 EXP",
    description: "Bônus de EXP ao atingir 30 amigos aceitos.",
  },
  {
    title: "50 amigos no site",
    xpText: "+110 EXP + Cupom",
    description: "Ganha +110 EXP e cupom de frete de R$ 25.",
  },
  {
    title: "100 amigos no site",
    xpText: "+250 EXP + Cupom",
    description: "Ganha +250 EXP e cupom de desconto de R$ 40.",
  },
  {
    title: "150 amigos no site",
    xpText: "+380 EXP + Cupons",
    description:
      "Ganha +380 EXP, cupom de desconto de R$ 50 e cupom de frete de R$ 25.",
  },
  {
    title: "200 amigos no site",
    xpText: "+700 EXP + Cupons",
    description:
      "Ganha +700 EXP, cupom de desconto de R$ 60 e cupom de frete de R$ 25.",
  },
  {
    title: "300 amigos no site",
    xpText: "+1.100 EXP + Cupons",
    description:
      "Ganha +1.100 EXP, cupom de desconto de R$ 80 e cupom de frete de R$ 30.",
  },
  {
    title: "Desfazer amizade / estornos",
    xpText: "-3 EXP e bônus",
    description:
      "Ao desfazer uma amizade, perde -3 EXP e também perde o bônus de marcos caso o total de amigos caia abaixo da meta.",
  },
];

interface FriendshipXpLedger {
  awardedFriendships: string[];
  claimedMilestones: number[];
  unlockedRewards: string[];
}

interface XpBubbleState {
  id: number;
  deltaXp: number;
  title: string;
  detail?: string;
}

function getFriendshipLedgerKey(userId: string): string {
  return `gioartes_friendship_xp_state_${userId}`;
}

function readFriendshipLedger(userId: string): FriendshipXpLedger {
  const empty: FriendshipXpLedger = {
    awardedFriendships: [],
    claimedMilestones: [],
    unlockedRewards: [],
  };
  if (typeof window === "undefined" || !userId) return empty;
  try {
    const raw = window.localStorage.getItem(getFriendshipLedgerKey(userId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<FriendshipXpLedger>;
    return {
      awardedFriendships: Array.isArray(parsed.awardedFriendships)
        ? parsed.awardedFriendships.map(String)
        : [],
      claimedMilestones: Array.isArray(parsed.claimedMilestones)
        ? parsed.claimedMilestones.map(Number).filter((n) => !Number.isNaN(n))
        : [],
      unlockedRewards: Array.isArray(parsed.unlockedRewards)
        ? parsed.unlockedRewards.map(String)
        : [],
    };
  } catch {
    return empty;
  }
}

function writeFriendshipLedger(userId: string, ledger: FriendshipXpLedger) {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(
      getFriendshipLedgerKey(userId),
      JSON.stringify(ledger)
    );
  } catch {
    // ignora erro de storage
  }
}

interface VisitedUserProfilePageProps {
  userId: string;
  currentUserId?: string | null;
  fallbackName?: string | null;
  fallbackAvatar?: string | null;
  fallbackXp?: number;
  onRequireAuth?: () => void;
  onOpenUserProfile?: (userId: string) => void;
}

export function getSelectedBadgeStorageKey(userId: string): string {
  return `gioartes_selected_badge_${userId}`;
}

export function getActiveBadgeForUser(userId: string, level: number) {
  const unlocked = getUnlockedBadges(level);
  if (unlocked.length === 0) return null;

  if (typeof window !== "undefined") {
    const savedId = window.localStorage.getItem(
      getSelectedBadgeStorageKey(userId)
    );
    if (savedId) {
      const found = unlocked.find((b) => b.id === savedId);
      if (found) return found;
    }
  }

  return getHighestUnlockedBadge(level);
}

function generateFriendshipId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `fr_${crypto.randomUUID()}`;
  }
  return `fr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function isValidAvatarSrc(src?: string | null): boolean {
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

function resolveAvatar(src?: string | null): string {
  return isValidAvatarSrc(src) ? src!.trim() : DEFAULT_USER_AVATAR;
}

function extractUserIdFromCandidate(candidate: unknown): string | null {
  if (!candidate) return null;
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("{")) {
      try {
        return extractUserIdFromCandidate(JSON.parse(trimmed));
      } catch {
        return null;
      }
    }
    if (
      trimmed.startsWith("usr_") ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        trimmed
      )
    ) {
      return trimmed;
    }
    return null;
  }

  if (typeof candidate === "object") {
    const obj = candidate as Record<string, unknown>;
    const directKeys = ["id", "userId", "user_id", "uid"];
    for (const key of directKeys) {
      const val = obj[key];
      if (typeof val === "string" && val.trim()) {
        return val.trim();
      }
    }
    const nestedKeys = ["user", "currentUser", "profile", "session", "data"];
    for (const key of nestedKeys) {
      if (obj[key]) {
        const found = extractUserIdFromCandidate(obj[key]);
        if (found) return found;
      }
    }
  }

  return null;
}

function readLoggedInUserIdFromStorage(): string | null {
  if (typeof window === "undefined") return null;

  const priorityKeys = [
    "gioartes_current_user",
    "gioartes_user",
    "gioartes_session",
    "gioartes_auth_user",
    "currentUser",
    "loggedUser",
    "user",
  ];

  const storages = [window.localStorage, window.sessionStorage];

  for (const storage of storages) {
    for (const key of priorityKeys) {
      try {
        const raw = storage.getItem(key);
        const parsedId = extractUserIdFromCandidate(raw);
        if (parsedId) return parsedId;
      } catch {
        // ignora erros de acesso ao storage
      }
    }
  }

  for (const storage of storages) {
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (!key) continue;
        const lower = key.toLowerCase();
        if (
          lower.includes("user") ||
          lower.includes("auth") ||
          lower.includes("session") ||
          lower.includes("gioartes")
        ) {
          const raw = storage.getItem(key);
          const parsedId = extractUserIdFromCandidate(raw);
          if (parsedId) return parsedId;
        }
      }
    } catch {
      // ignora erros de acesso ao storage
    }
  }

  return null;
}

async function fetchProfilesByIds(
  ids: string[]
): Promise<Record<string, { fullName: string; avatarUrl: string; level: number }>> {
  const uniqueIds = Array.from(
    new Set(ids.map((id) => String(id || "").trim()).filter(Boolean))
  );
  if (uniqueIds.length === 0) return {};

  try {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, avatar_url, xp, level")
      .in("id", uniqueIds);

    const map: Record<
      string,
      { fullName: string; avatarUrl: string; level: number }
    > = {};

    if (Array.isArray(data)) {
      for (const row of data) {
        const idStr = String(row.id);
        const xpVal = Number(row.xp ?? 0);
        const lvlVal = Number(row.level ?? getXpProgress(xpVal).level);
        map[idStr] = {
          fullName:
            String(row.full_name || "Membro do Atelier").trim() ||
            "Membro do Atelier",
          avatarUrl: resolveAvatar(row.avatar_url),
          level: lvlVal,
        };
      }
    }

    return map;
  } catch {
    return {};
  }
}

export const VisitedUserProfilePage: React.FC<VisitedUserProfilePageProps> = ({
  userId,
  currentUserId = null,
  fallbackName = null,
  fallbackAvatar = null,
  fallbackXp = 0,
  onRequireAuth,
  onOpenUserProfile,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [expGuideOpen, setExpGuideOpen] = useState(false);
  const [resolvedViewerId, setResolvedViewerId] = useState<string | null>(() => {
    if (currentUserId && String(currentUserId).trim()) {
      return String(currentUserId).trim();
    }
    return readLoggedInUserIdFromStorage();
  });
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(getSelectedBadgeStorageKey(userId));
  });

  const [relation, setRelation] = useState<FriendshipRelation>({ state: "none" });
  const [friends, setFriends] = useState<FriendCardItem[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<
    IncomingRequestItem[]
  >([]);
  const [friendsLoading, setFriendsLoading] = useState(true);
  const [friendshipBusy, setFriendshipBusy] = useState<string | null>(null);
  const [friendshipFeedback, setFriendshipFeedback] = useState<string | null>(
    null
  );
  const [xpBubble, setXpBubble] = useState<XpBubbleState | null>(null);

  const targetUserId = String(userId || "").trim();
  const isOwnProfile =
    Boolean(resolvedViewerId) &&
    String(resolvedViewerId).trim() === targetUserId;

  const triggerXpBubble = useCallback(
    (deltaXp: number, title: string, detail?: string) => {
      if (bubbleTimerRef.current && typeof window !== "undefined") {
        window.clearTimeout(bubbleTimerRef.current);
      }
      setXpBubble({
        id: Date.now(),
        deltaXp,
        title,
        detail,
      });
      if (typeof window !== "undefined") {
        bubbleTimerRef.current = window.setTimeout(() => {
          setXpBubble(null);
        }, 4200);
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current && typeof window !== "undefined") {
        window.clearTimeout(bubbleTimerRef.current);
      }
    };
  }, []);

  const applyXpDeltaToUser = useCallback(
    async (actorUserId: string, deltaXp: number) => {
      if (!actorUserId || deltaXp === 0) return;

      try {
        const { data: existingProfile } = await supabase
          .from("profiles")
          .select("id, xp, level")
          .eq("id", actorUserId)
          .maybeSingle();

        const currentXpVal = Number(
          (existingProfile as { xp?: number } | null)?.xp ??
            (actorUserId === targetUserId && profile ? profile.xp : 0) ??
            0
        );
        const nextXpVal = Math.max(0, currentXpVal + deltaXp);
        const nextLevelVal = getXpProgress(nextXpVal).level;

        await supabase
          .from("profiles")
          .update({
            xp: nextXpVal,
            level: nextLevelVal,
            updated_at: new Date().toISOString(),
          })
          .eq("id", actorUserId);

        if (actorUserId === targetUserId) {
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  xp: nextXpVal,
                  level: nextLevelVal,
                }
              : prev
          );
        }

        notifyProfileUpdated({
          userId: actorUserId,
          xp: nextXpVal,
        });
      } catch {
        // ignora erro de rede ao sincronizar EXP
      }
    },
    [profile, targetUserId]
  );

  const countAcceptedFriendsForUser = useCallback(
    async (memberId: string): Promise<number> => {
      try {
        const { data } = await supabase
          .from("friendships")
          .select("id")
          .eq("status", "accepted")
          .or(`requester_id.eq.${memberId},addressee_id.eq.${memberId}`);

        return Array.isArray(data) ? data.length : 0;
      } catch {
        return 0;
      }
    },
    []
  );

  const handleFriendshipGainXp = useCallback(
    async (actorUserId: string, friendshipId: string) => {
      const ledger = readFriendshipLedger(actorUserId);
      const alreadyCountedFriendship =
        ledger.awardedFriendships.includes(friendshipId);

      const perFriendDelta = alreadyCountedFriendship ? 0 : XP_PER_FRIENDSHIP;
      if (!alreadyCountedFriendship) {
        ledger.awardedFriendships.push(friendshipId);
      }

      const totalFriendsNow = await countAcceptedFriendsForUser(actorUserId);
      let milestoneDelta = 0;
      const newlyEarnedRewards: string[] = [];

      for (const rule of FRIEND_MILESTONE_RULES) {
        if (
          totalFriendsNow >= rule.count &&
          !ledger.claimedMilestones.includes(rule.count)
        ) {
          ledger.claimedMilestones.push(rule.count);
          milestoneDelta += rule.bonusXp;
          for (const reward of rule.rewards) {
            if (!ledger.unlockedRewards.includes(reward)) {
              ledger.unlockedRewards.push(reward);
              newlyEarnedRewards.push(reward);
            }
          }
        }
      }

      writeFriendshipLedger(actorUserId, ledger);

      const totalDelta = perFriendDelta + milestoneDelta;
      if (totalDelta !== 0) {
        await applyXpDeltaToUser(actorUserId, totalDelta);
      }

      const parts: string[] = [];
      if (perFriendDelta > 0) parts.push(`+${perFriendDelta} EXP por amizade`);
      if (milestoneDelta > 0)
        parts.push(`+${milestoneDelta} EXP de bônus (${totalFriendsNow} amigos)`);

      if (totalDelta > 0 || newlyEarnedRewards.length > 0) {
        triggerXpBubble(
          totalDelta,
          totalDelta > 0 ? `+${totalDelta} EXP` : "Recompensa desbloqueada!",
          [
            parts.join(" · "),
            newlyEarnedRewards.length > 0
              ? `Ganhou: ${newlyEarnedRewards.join(", ")}`
              : "",
          ]
            .filter(Boolean)
            .join(" | ")
        );
      }
    },
    [applyXpDeltaToUser, countAcceptedFriendsForUser, triggerXpBubble]
  );

  const handleFriendshipLossXp = useCallback(
    async (actorUserId: string, friendshipId: string) => {
      const ledger = readFriendshipLedger(actorUserId);
      const hadFriendshipXp = ledger.awardedFriendships.includes(friendshipId);
      const perFriendLoss = hadFriendshipXp ? -XP_PER_FRIENDSHIP : 0;

      if (hadFriendshipXp) {
        ledger.awardedFriendships = ledger.awardedFriendships.filter(
          (id) => id !== friendshipId
        );
      }

      const totalFriendsNow = await countAcceptedFriendsForUser(actorUserId);
      let milestoneLoss = 0;
      const lostMilestones: number[] = [];

      for (const rule of FRIEND_MILESTONE_RULES) {
        if (
          totalFriendsNow < rule.count &&
          ledger.claimedMilestones.includes(rule.count)
        ) {
          ledger.claimedMilestones = ledger.claimedMilestones.filter(
            (c) => c !== rule.count
          );
          milestoneLoss -= rule.bonusXp;
          lostMilestones.push(rule.count);
        }
      }

      writeFriendshipLedger(actorUserId, ledger);

      const totalLoss = perFriendLoss + milestoneLoss;
      if (totalLoss !== 0) {
        await applyXpDeltaToUser(actorUserId, totalLoss);
      }

      const details: string[] = [];
      if (perFriendLoss < 0)
        details.push(`${perFriendLoss} EXP por amizade desfeita`);
      if (milestoneLoss < 0)
        details.push(
          `${milestoneLoss} EXP (abaixo de ${lostMilestones.join(", ")} amigos)`
        );

      if (totalLoss < 0) {
        triggerXpBubble(totalLoss, `${totalLoss} EXP`, details.join(" · "));
      }
    },
    [applyXpDeltaToUser, countAcceptedFriendsForUser, triggerXpBubble]
  );

  useEffect(() => {
    const scrollContainer = sectionRef.current?.closest(
      ".shop-modal-card, .modal-card, [data-modal-scroll]"
    ) as HTMLElement | null;
    if (scrollContainer) {
      scrollContainer.scrollTop = 0;
      scrollContainer.scrollLeft = 0;
    }
  }, [targetUserId]);

  useEffect(() => {
    if (currentUserId && String(currentUserId).trim()) {
      setResolvedViewerId(String(currentUserId).trim());
      return;
    }

    const storageUserId = readLoggedInUserIdFromStorage();
    if (storageUserId) {
      setResolvedViewerId(storageUserId);
      return;
    }

    let active = true;
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const sessionId = data?.session?.user?.id
          ? String(data.session.user.id).trim()
          : null;
        if (sessionId) {
          setResolvedViewerId(sessionId);
          return;
        }
        return supabase.auth.getUser().then(({ data: userData }) => {
          if (!active) return;
          const authId = userData?.user?.id
            ? String(userData.user.id).trim()
            : null;
          if (authId) {
            setResolvedViewerId(authId);
          }
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [currentUserId, targetUserId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setSelectedBadgeId(
      window.localStorage.getItem(getSelectedBadgeStorageKey(targetUserId))
    );
  }, [targetUserId]);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      try {
        const { data } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", targetUserId)
          .maybeSingle();

        if (!active) return;

        if (data) {
          const row = data as Record<string, unknown>;
          const xpNum = Number(row.xp ?? (fallbackXp > 0 ? fallbackXp : 0));
          const resolvedName =
            String(row.full_name || "").trim() ||
            fallbackName?.trim() ||
            "Membro do Atelier";
          const resolvedAvatar =
            (typeof row.avatar_url === "string" && row.avatar_url) ||
            fallbackAvatar ||
            null;

          setProfile({
            id: String(row.id),
            full_name: resolvedName,
            email: typeof row.email === "string" ? row.email : null,
            role: typeof row.role === "string" ? row.role : null,
            is_admin:
              typeof row.is_admin === "boolean" ? row.is_admin : null,
            avatar_url: resolvedAvatar,
            xp: xpNum,
            level: Number(row.level ?? getXpProgress(xpNum).level),
          });
        } else {
          const xpNum = Number(fallbackXp ?? 0);
          setProfile({
            id: targetUserId,
            full_name: fallbackName?.trim() || "Membro do Atelier",
            avatar_url: fallbackAvatar || null,
            xp: xpNum,
            level: getXpProgress(xpNum).level,
          });
        }
      } catch {
        if (!active) return;
        const xpNum = Number(fallbackXp ?? 0);
        setProfile({
          id: targetUserId,
          full_name: fallbackName?.trim() || "Membro do Atelier",
          avatar_url: fallbackAvatar || null,
          xp: xpNum,
          level: getXpProgress(xpNum).level,
        });
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [targetUserId, fallbackName, fallbackAvatar, fallbackXp]);

  const loadFriendshipsOnce = useCallback(
    async (viewerIdOverride?: string | null) => {
      if (!targetUserId) return;
      const viewerId =
        viewerIdOverride !== undefined
          ? viewerIdOverride
          : resolvedViewerId || readLoggedInUserIdFromStorage();

      if (viewerId && viewerId !== resolvedViewerId) {
        setResolvedViewerId(viewerId);
      }

      setFriendsLoading(true);
      try {
        const [acceptedRes, pairRes] = await Promise.all([
          supabase
            .from("friendships")
            .select("id, requester_id, addressee_id, status, updated_at")
            .eq("status", "accepted")
            .or(
              `requester_id.eq.${targetUserId},addressee_id.eq.${targetUserId}`
            )
            .order("updated_at", { ascending: false }),
          viewerId && viewerId !== targetUserId
            ? supabase
                .from("friendships")
                .select("id, requester_id, addressee_id, status")
                .or(
                  `and(requester_id.eq.${viewerId},addressee_id.eq.${targetUserId}),and(requester_id.eq.${targetUserId},addressee_id.eq.${viewerId})`
                )
                .maybeSingle()
            : Promise.resolve({ data: null }),
        ]);

        const acceptedRows = Array.isArray(acceptedRes.data)
          ? (acceptedRes.data as FriendshipRecord[])
          : [];

        const friendIds = acceptedRows.map((row) =>
          String(row.requester_id) === targetUserId
            ? String(row.addressee_id)
            : String(row.requester_id)
        );

        let incomingRows: FriendshipRecord[] = [];
        if (viewerId && viewerId === targetUserId) {
          const { data: incData } = await supabase
            .from("friendships")
            .select("id, requester_id, addressee_id, status, created_at")
            .eq("addressee_id", targetUserId)
            .eq("status", "pending")
            .order("created_at", { ascending: false });

          if (Array.isArray(incData)) {
            incomingRows = incData as FriendshipRecord[];
          }
        }

        const allProfileIds = [
          ...friendIds,
          ...incomingRows.map((r) => String(r.requester_id)),
        ];
        const profilesMap = await fetchProfilesByIds(allProfileIds);

        setFriends(
          acceptedRows.map((row) => {
            const fId =
              String(row.requester_id) === targetUserId
                ? String(row.addressee_id)
                : String(row.requester_id);
            const meta = profilesMap[fId];
            return {
              friendshipId: String(row.id),
              userId: fId,
              fullName: meta?.fullName ?? "Membro do Atelier",
              avatarUrl: meta?.avatarUrl ?? DEFAULT_USER_AVATAR,
              level: meta?.level ?? 0,
            };
          })
        );

        setIncomingRequests(
          incomingRows.map((row) => {
            const reqId = String(row.requester_id);
            const meta = profilesMap[reqId];
            return {
              friendshipId: String(row.id),
              requesterId: reqId,
              fullName: meta?.fullName ?? "Membro do Atelier",
              avatarUrl: meta?.avatarUrl ?? DEFAULT_USER_AVATAR,
              level: meta?.level ?? 0,
            };
          })
        );

        if (!viewerId) {
          setRelation({ state: "none" });
        } else if (viewerId === targetUserId) {
          setRelation({ state: "self" });
        } else if (pairRes.data) {
          const pairRow = pairRes.data as FriendshipRecord;
          if (pairRow.status === "accepted") {
            setRelation({
              state: "friends",
              friendshipId: String(pairRow.id),
            });
          } else if (String(pairRow.requester_id) === viewerId) {
            setRelation({
              state: "pending_sent",
              friendshipId: String(pairRow.id),
            });
          } else {
            setRelation({
              state: "pending_received",
              friendshipId: String(pairRow.id),
            });
          }
        } else {
          setRelation({ state: "none" });
        }
      } catch {
        setFriends([]);
        setIncomingRequests([]);
        setRelation(
          viewerId && viewerId === targetUserId
            ? { state: "self" }
            : { state: "none" }
        );
      } finally {
        setFriendsLoading(false);
      }
    },
    [targetUserId, resolvedViewerId]
  );

  useEffect(() => {
    void loadFriendshipsOnce();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetUserId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleFriendshipSync = () => {
      void loadFriendshipsOnce();
    };
    window.addEventListener("gioartes:friendships-updated", handleFriendshipSync);
    return () => {
      window.removeEventListener(
        "gioartes:friendships-updated",
        handleFriendshipSync
      );
    };
  }, [loadFriendshipsOnce]);

  const resolveActiveViewerId = async (): Promise<string | null> => {
    if (currentUserId && String(currentUserId).trim()) {
      return String(currentUserId).trim();
    }
    if (resolvedViewerId && String(resolvedViewerId).trim()) {
      return String(resolvedViewerId).trim();
    }
    const fromStorage = readLoggedInUserIdFromStorage();
    if (fromStorage) {
      setResolvedViewerId(fromStorage);
      return fromStorage;
    }
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user?.id) {
        const id = String(sessionData.session.user.id).trim();
        setResolvedViewerId(id);
        return id;
      }
      const { data: userData } = await supabase.auth.getUser();
      if (userData?.user?.id) {
        const id = String(userData.user.id).trim();
        setResolvedViewerId(id);
        return id;
      }
    } catch {
      // ignora erro de auth
    }
    return null;
  };

  const handleSendFriendRequest = async () => {
    if (friendshipBusy) return;
    setFriendshipBusy("send");
    setFriendshipFeedback(null);

    try {
      const activeViewerId = await resolveActiveViewerId();
      if (!activeViewerId) {
        if (onRequireAuth) {
          onRequireAuth();
        } else {
          setFriendshipFeedback("Faça login para adicionar amigos.");
        }
        return;
      }

      if (activeViewerId === targetUserId) {
        setRelation({ state: "self" });
        return;
      }

      const newFriendshipId = generateFriendshipId();
      const now = new Date().toISOString();

      const { error } = await supabase.from("friendships").insert({
        id: newFriendshipId,
        requester_id: activeViewerId,
        addressee_id: targetUserId,
        status: "pending",
        created_at: now,
        updated_at: now,
      });

      if (error) {
        setFriendshipFeedback(
          error.message || "Não foi possível enviar a solicitação."
        );
      } else {
        const { data: senderProfile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", activeViewerId)
          .maybeSingle();

        const senderName =
          String((senderProfile as { full_name?: string } | null)?.full_name || "")
            .trim() || "Um membro";

        await supabase.from("store_notifications").insert({
          id: `fnotif_${newFriendshipId}`,
          type: "atelier",
          title: `${senderName} enviou uma solicitação de amizade`,
          message: `Solicitação de amizade (${newFriendshipId}) de ${senderName}.`,
          target_page: "atelier",
          art_id: null,
          post_id: null,
          created_at: now,
        });

        setRelation({ state: "pending_sent", friendshipId: newFriendshipId });
        setFriendshipFeedback("Solicitação enviada e notificação disparada.");
      }
    } catch {
      setFriendshipFeedback("Não foi possível enviar a solicitação.");
    } finally {
      setFriendshipBusy(null);
    }
  };

  const handleAcceptRequest = async (friendshipId: string) => {
    if (friendshipBusy) return;
    setFriendshipBusy(`accept_${friendshipId}`);
    setFriendshipFeedback(null);

    try {
      const activeViewerId = await resolveActiveViewerId();
      if (!activeViewerId) {
        setFriendshipFeedback("Faça login para aceitar solicitações.");
        return;
      }

      const { error } = await supabase
        .from("friendships")
        .update({
          status: "accepted",
          updated_at: new Date().toISOString(),
        })
        .eq("id", friendshipId);

      if (error) {
        setFriendshipFeedback(error.message || "Não foi possível aceitar.");
      } else {
        setFriendshipFeedback("Amizade aceita.");
        await handleFriendshipGainXp(activeViewerId, friendshipId);
        await loadFriendshipsOnce(activeViewerId);
      }
    } catch {
      setFriendshipFeedback("Não foi possível aceitar.");
    } finally {
      setFriendshipBusy(null);
    }
  };

  const handleDeclineOrRemove = async (
    friendshipId: string,
    busyKey: string,
    msg?: string
  ) => {
    if (friendshipBusy) return;
    setFriendshipBusy(busyKey);
    setFriendshipFeedback(null);

    try {
      const activeViewerId = await resolveActiveViewerId();
      if (!activeViewerId) {
        setFriendshipFeedback("Faça login para alterar a amizade.");
        return;
      }

      const wasAcceptedFriendship =
        busyKey === "remove" || relation.state === "friends";

      const { error } = await supabase
        .from("friendships")
        .delete()
        .eq("id", friendshipId);

      if (error) {
        setFriendshipFeedback(error.message || "Não foi possível atualizar.");
      } else {
        if (busyKey === "cancel") {
          setRelation({ state: "none" });
        }
        if (wasAcceptedFriendship) {
          await handleFriendshipLossXp(activeViewerId, friendshipId);
        }
        if (msg) setFriendshipFeedback(msg);
        await loadFriendshipsOnce(activeViewerId);
      }
    } catch {
      setFriendshipFeedback("Não foi possível atualizar.");
    } finally {
      setFriendshipBusy(null);
    }
  };

  const handleNavigateToUser = (nextUserId: string) => {
    const cleanId = String(nextUserId || "").trim();
    if (!cleanId) return;
    if (onOpenUserProfile) {
      onOpenUserProfile(cleanId);
      return;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("gioartes:open-user-profile", {
          detail: { userId: cleanId },
        })
      );
    }
  };

  if (loading && !profile) {
    return (
      <div
        style={{
          padding: "24px 12px",
          textAlign: "center",
          fontSize: "0.9rem",
          fontWeight: 600,
          color: "#475569",
        }}
      >
        Carregando perfil...
      </div>
    );
  }

  if (!profile) {
    return (
      <div
        style={{
          padding: "24px 12px",
          textAlign: "center",
          fontSize: "0.9rem",
          fontWeight: 600,
          color: "#475569",
        }}
      >
        Perfil não encontrado.
      </div>
    );
  }

  const displayedName =
    profile.full_name || fallbackName?.trim() || "Membro do Atelier";
  const displayedAvatar = profile.avatar_url ?? fallbackAvatar ?? null;
  const displayedXp =
    typeof fallbackXp === "number" && fallbackXp > 0
      ? fallbackXp
      : profile.xp;

  const progress = getXpProgress(displayedXp);
  const frame = getFrameByLevel(progress.level);
  const unlockedBadges = getUnlockedBadges(progress.level);
  const isAdmin = isProfileAdminAccount({
    userId: profile.id,
    email: profile.email,
    role: profile.role,
    isAdmin: profile.is_admin,
  });

  const activeBadge =
    unlockedBadges.find((b) => b.id === selectedBadgeId) ??
    getHighestUnlockedBadge(progress.level);

  const handleSelectBadge = (badgeId: string) => {
    setSelectedBadgeId(badgeId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        getSelectedBadgeStorageKey(targetUserId),
        badgeId
      );
    }
  };

  const isMaxLevel = Boolean(progress.isMaxLevel) || progress.level >= 15;
  const totalXp = Math.max(0, Number(displayedXp ?? progress.currentXp ?? 0));
  const computedPercent = progress.progressPercent;
  const remainingXp = progress.xpRemaining;

  const cardSurfaceStyle: React.CSSProperties = {
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    padding: "14px",
    borderRadius: "16px",
    backgroundColor: "#ffffff",
    border: "1px solid #e2e8f0",
    boxShadow: "0 6px 18px rgba(15, 23, 42, 0.05)",
  };

  return (
    <section
      ref={sectionRef}
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
        boxSizing: "border-box",
        overflowX: "hidden",
        padding: "2px 0",
        opacity: 1,
        visibility: "visible",
      }}
    >
      {xpBubble && (
        <div
          key={xpBubble.id}
          role="status"
          aria-live="polite"
          style={{
            position: "sticky",
            top: "6px",
            zIndex: 20,
            alignSelf: "flex-end",
            maxWidth: "280px",
            padding: "8px 12px",
            borderRadius: "14px",
            backgroundColor: xpBubble.deltaXp >= 0 ? "#eff6ff" : "#fef2f2",
            border:
              xpBubble.deltaXp >= 0
                ? "1px solid #93c5fd"
                : "1px solid #fca5a5",
            boxShadow: "0 10px 24px rgba(15, 23, 42, 0.14)",
            color: xpBubble.deltaXp >= 0 ? "#1d4ed8" : "#b91c1c",
            fontSize: "0.75rem",
            fontWeight: 800,
          }}
        >
          <div>{xpBubble.title}</div>
          {xpBubble.detail && (
            <div
              style={{
                marginTop: "2px",
                fontSize: "0.69rem",
                fontWeight: 600,
                color: xpBubble.deltaXp >= 0 ? "#1e40af" : "#991b1b",
              }}
            >
              {xpBubble.detail}
            </div>
          )}
        </div>
      )}

      <div
        className={isAdmin ? "admin-profile-ring" : undefined}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          flexWrap: "wrap",
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
          boxSizing: "border-box",
          padding: "14px",
          borderRadius: "16px",
          background: isAdmin
            ? "linear-gradient(135deg, #fffdf7 0%, #f5efe0 100%)"
            : "linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)",
          border: isAdmin ? "1px solid #d4af37" : "1px solid #dbeafe",
          boxShadow: "0 6px 18px rgba(15, 23, 42, 0.05)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: "12px",
            flex: "1 1 210px",
            width: "100%",
            maxWidth: "100%",
            minWidth: 0,
            boxSizing: "border-box",
          }}
        >
          <div
            className={isAdmin ? "admin-profile-ring" : undefined}
            style={{ borderRadius: "50%", flexShrink: 0 }}
          >
            <AvatarWithFrame
              src={displayedAvatar}
              name={displayedName}
              level={progress.level}
              size="lg"
            />
          </div>

          <div
            style={{
              flex: 1,
              width: "100%",
              maxWidth: "100%",
              minWidth: 0,
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                flexWrap: "wrap",
                marginBottom: "6px",
                minWidth: 0,
              }}
            >
              <h1
                style={{
                  fontSize: "1.05rem",
                  fontWeight: 800,
                  color: "#0f172a",
                  letterSpacing: "-0.01em",
                  margin: 0,
                  overflowWrap: "anywhere",
                  wordBreak: "break-word",
                }}
              >
                {displayedName}
              </h1>
              {isAdmin && <AdminProfileBadge />}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                flexWrap: "wrap",
                marginBottom: "6px",
                minWidth: 0,
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  flexWrap: "wrap",
                  maxWidth: "100%",
                  padding: "3px 9px",
                  borderRadius: "999px",
                  backgroundColor: "#ffffff",
                  border: "1px solid #bfdbfe",
                  color: "#1d4ed8",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  boxSizing: "border-box",
                }}
              >
                <span>Nível {progress.level}</span>
                <span>·</span>
                <span>{frame.name}</span>
                <span>·</span>
                <span>
                  {friends.length} {friends.length === 1 ? "amigo" : "amigos"}
                </span>
              </div>

              {!isOwnProfile && relation.state === "none" && (
                <button
                  type="button"
                  disabled={friendshipBusy === "send"}
                  onClick={() => void handleSendFriendRequest()}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "999px",
                    border: "none",
                    backgroundColor: "#2563eb",
                    color: "#ffffff",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    lineHeight: 1.35,
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  {friendshipBusy === "send" ? "..." : "+ Amigo"}
                </button>
              )}

              {!isOwnProfile && relation.state === "pending_sent" && (
                <button
                  type="button"
                  disabled={friendshipBusy === "cancel"}
                  onClick={() =>
                    void handleDeclineOrRemove(
                      relation.friendshipId,
                      "cancel",
                      "Solicitação cancelada."
                    )
                  }
                  style={{
                    padding: "4px 10px",
                    borderRadius: "999px",
                    border: "1px solid #fecaca",
                    backgroundColor: "#fef2f2",
                    color: "#b91c1c",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    lineHeight: 1.35,
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  {friendshipBusy === "cancel"
                    ? "Cancelando..."
                    : "Cancelar solicitação"}
                </button>
              )}

              {!isOwnProfile && relation.state === "pending_received" && (
                <>
                  <button
                    type="button"
                    disabled={
                      friendshipBusy === `accept_${relation.friendshipId}`
                    }
                    onClick={() =>
                      void handleAcceptRequest(relation.friendshipId)
                    }
                    style={{
                      padding: "4px 10px",
                      borderRadius: "999px",
                      border: "none",
                      backgroundColor: "#16a34a",
                      color: "#ffffff",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      lineHeight: 1.35,
                      cursor: "pointer",
                      flexShrink: 0,
                    }}
                  >
                    Aceitar
                  </button>
                  <button
                    type="button"
                    disabled={
                      friendshipBusy === `decline_${relation.friendshipId}`
                    }
                    onClick={() =>
                      void handleDeclineOrRemove(
                        relation.friendshipId,
                        `decline_${relation.friendshipId}`,
                        "Solicitação recusada."
                      )
                    }
                    style={{
                      padding: "4px 10px",
                      borderRadius: "999px",
                      border: "1px solid #fecaca",
                      backgroundColor: "#fef2f2",
                      color: "#b91c1c",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      lineHeight: 1.35,
                      cursor: "pointer",
                      flexShrink: 0,
                    }}
                  >
                    Recusar
                  </button>
                </>
              )}

              {!isOwnProfile && relation.state === "friends" && (
                <button
                  type="button"
                  disabled={friendshipBusy === "remove"}
                  onClick={() =>
                    void handleDeclineOrRemove(
                      relation.friendshipId,
                      "remove",
                      "Amizade desfeita."
                    )
                  }
                  title="Clique para desfazer amizade"
                  style={{
                    padding: "4px 10px",
                    borderRadius: "999px",
                    border: "1px solid #bbf7d0",
                    backgroundColor: "#f0fdf4",
                    color: "#15803d",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    lineHeight: 1.35,
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  {friendshipBusy === "remove" ? "..." : "Amigos ✓"}
                </button>
              )}
            </div>

            <p
              style={{
                fontSize: "0.76rem",
                color: "#475569",
                lineHeight: 1.38,
                margin: 0,
                overflowWrap: "anywhere",
              }}
            >
              {frame.description}
            </p>

            {friendshipFeedback && (
              <div
                style={{
                  marginTop: "6px",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  color: "#1d4ed8",
                }}
              >
                {friendshipFeedback}
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            flex: "1 1 160px",
            width: "100%",
            maxWidth: "100%",
            minWidth: 0,
            boxSizing: "border-box",
            padding: "10px 12px",
            borderRadius: "14px",
            backgroundColor: "#ffffff",
            border: isAdmin ? "1px solid #d4af37" : "1px solid #cbd5e1",
            boxShadow: "0 4px 12px rgba(15, 23, 42, 0.04)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "6px",
            textAlign: "center",
          }}
        >
          <span
            style={{
              fontSize: "0.66rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
              color: "#64748b",
            }}
          >
            Badge em destaque
          </span>

          {activeBadge ? (
            <>
              <BadgeIcon badgeId={activeBadge.id} size={36} />
              <div>
                <div
                  style={{
                    fontSize: "0.82rem",
                    fontWeight: 800,
                    color: "#0f172a",
                  }}
                >
                  {activeBadge.title}
                </div>
                <div style={{ fontSize: "0.68rem", color: "#64748b" }}>
                  Nível {activeBadge.levelRequired}
                </div>
              </div>
            </>
          ) : (
            <>
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  border: "1.5px dashed #cbd5e1",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#94a3b8",
                  fontSize: "0.82rem",
                  fontWeight: 700,
                }}
              >
                —
              </div>
              <span style={{ fontSize: "0.7rem", color: "#64748b" }}>
                Alcance o Nível 1 para ganhar Serafim
              </span>
            </>
          )}
        </div>
      </div>

      {isOwnProfile && incomingRequests.length > 0 && (
        <div
          style={{
            ...cardSurfaceStyle,
            border: "1px solid #dbeafe",
          }}
        >
          <h2
            style={{
              fontSize: "0.92rem",
              fontWeight: 800,
              color: "#0f172a",
              margin: "0 0 10px",
            }}
          >
            Solicitações de amizade ({incomingRequests.length})
          </h2>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            {incomingRequests.map((req) => (
              <div
                key={req.friendshipId}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  flexWrap: "wrap",
                  padding: "8px 10px",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  backgroundColor: "#f8fafc",
                  minWidth: 0,
                }}
              >
                <button
                  type="button"
                  onClick={() => handleNavigateToUser(req.requesterId)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    border: "none",
                    background: "transparent",
                    padding: 0,
                    cursor: "pointer",
                    textAlign: "left",
                    minWidth: 0,
                    flex: "1 1 120px",
                  }}
                >
                  <AvatarWithFrame
                    src={req.avatarUrl}
                    name={req.fullName}
                    level={req.level}
                    size="sm"
                  />
                  <span
                    style={{
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      color: "#0f172a",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {req.fullName}
                  </span>
                </button>

                <div style={{ display: "flex", gap: "6px" }}>
                  <button
                    type="button"
                    disabled={
                      friendshipBusy === `accept_${req.friendshipId}`
                    }
                    onClick={() => void handleAcceptRequest(req.friendshipId)}
                    style={{
                      padding: "5px 10px",
                      borderRadius: "999px",
                      border: "none",
                      backgroundColor: "#16a34a",
                      color: "#ffffff",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Aceitar
                  </button>
                  <button
                    type="button"
                    disabled={
                      friendshipBusy === `decline_${req.friendshipId}`
                    }
                    onClick={() =>
                      void handleDeclineOrRemove(
                        req.friendshipId,
                        `decline_${req.friendshipId}`,
                        "Solicitação recusada."
                      )
                    }
                    style={{
                      padding: "5px 10px",
                      borderRadius: "999px",
                      border: "1px solid #fecaca",
                      backgroundColor: "#fef2f2",
                      color: "#b91c1c",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Recusar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={cardSurfaceStyle}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            marginBottom: "8px",
            flexWrap: "wrap",
          }}
        >
          <h2
            style={{
              fontSize: "0.92rem",
              fontWeight: 800,
              color: "#0f172a",
              margin: 0,
            }}
          >
            Amigos ({friends.length})
          </h2>
          {friends.length > 0 && (
            <span style={{ fontSize: "0.72rem", color: "#64748b" }}>
              Clique para visitar o perfil
            </span>
          )}
        </div>

        {friendsLoading ? (
          <div style={{ fontSize: "0.78rem", color: "#64748b" }}>
            Carregando amigos...
          </div>
        ) : friends.length === 0 ? (
          <div style={{ fontSize: "0.78rem", color: "#64748b" }}>
            Nenhum amigo adicionado ainda.
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
              gap: "8px",
            }}
          >
            {friends.map((friend) => (
              <button
                key={friend.userId}
                type="button"
                onClick={() => handleNavigateToUser(friend.userId)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "8px 10px",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  backgroundColor: "#f8fafc",
                  color: "#0f172a",
                  cursor: "pointer",
                  textAlign: "left",
                  minWidth: 0,
                }}
              >
                <AvatarWithFrame
                  src={friend.avatarUrl}
                  name={friend.fullName}
                  level={friend.level}
                  size="sm"
                />
                <span
                  style={{
                    fontSize: "0.8rem",
                    fontWeight: 700,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {friend.fullName}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        style={{
          ...cardSurfaceStyle,
          display: "flex",
          flexDirection: "column",
          gap: "10px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              flexWrap: "wrap",
            }}
          >
            <span
              style={{
                fontSize: "0.86rem",
                fontWeight: 800,
                color: "#0f172a",
              }}
            >
              {isMaxLevel
                ? `${totalXp.toLocaleString("pt-BR")} EXP (Máximo obtido)`
                : `${totalXp.toLocaleString(
                    "pt-BR"
                  )} / ${progress.nextLevelXp.toLocaleString(
                    "pt-BR"
                  )} EXP (${computedPercent}%)`}
            </span>

            <button
              type="button"
              onClick={() => setExpGuideOpen((prev) => !prev)}
              title="Guia de como ganhar e perder EXP"
              aria-label="Abrir guia de EXP"
              aria-expanded={expGuideOpen}
              style={{
                width: "24px",
                height: "24px",
                borderRadius: "999px",
                border: "1px solid #93c5fd",
                background:
                  "linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)",
                color: "#1d4ed8",
                fontSize: "0.78rem",
                fontWeight: 800,
                lineHeight: 1,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                boxShadow: "0 2px 6px rgba(37, 99, 235, 0.16)",
                flexShrink: 0,
              }}
            >
              ?
            </button>
          </div>

          <span
            style={{
              fontSize: "0.72rem",
              fontWeight: 700,
              color: "#2563eb",
              backgroundColor: "#eff6ff",
              padding: "3px 9px",
              borderRadius: "999px",
              border: "1px solid #dbeafe",
            }}
          >
            Nível {progress.level} · {frame.name}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={computedPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso de experiência"
          style={{
            width: "100%",
            height: "14px",
            borderRadius: "999px",
            backgroundColor: "#ffffff",
            border: "1px solid #cbd5e1",
            boxShadow: "inset 0 2px 4px rgba(15, 23, 42, 0.08)",
            overflow: "hidden",
            padding: "2px",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              width: `${computedPercent}%`,
              height: "100%",
              borderRadius: "999px",
              background:
                "linear-gradient(90deg, #2563eb 0%, #3b82f6 55%, #0284c7 100%)",
              boxShadow: "0 2px 8px rgba(37, 99, 235, 0.35)",
              transition: "width 0.35s ease",
            }}
          />
        </div>

        <div
          style={{
            fontSize: "0.74rem",
            color: "#64748b",
            fontWeight: 500,
          }}
        >
          {isMaxLevel
            ? "Máximo obtido"
            : `Faltam ${remainingXp.toLocaleString("pt-BR")} EXP para o Nível ${
                progress.level + 1
              }`}
        </div>

        {expGuideOpen && (
          <div
            style={{
              marginTop: "4px",
              padding: "12px",
              borderRadius: "14px",
              backgroundColor: "#f8fafc",
              border: "1px solid #bfdbfe",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
              }}
            >
              <strong style={{ fontSize: "0.84rem", color: "#0f172a" }}>
                Guia de EXP do Site
              </strong>
              <button
                type="button"
                onClick={() => setExpGuideOpen(false)}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#64748b",
                  fontSize: "0.74rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  padding: "2px 6px",
                }}
              >
                Fechar ✕
              </button>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              {EXP_GUIDE_ITEMS.map((item) => {
                const isLoss = item.xpText.startsWith("-");
                return (
                  <div
                    key={item.title}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: "10px",
                      padding: "8px 10px",
                      borderRadius: "10px",
                      backgroundColor: "#ffffff",
                      border: "1px solid #e2e8f0",
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: "0.78rem",
                          fontWeight: 700,
                          color: "#0f172a",
                        }}
                      >
                        {item.title}
                      </div>
                      <div
                        style={{
                          fontSize: "0.72rem",
                          color: "#475569",
                          lineHeight: 1.35,
                          marginTop: "2px",
                        }}
                      >
                        {item.description}
                      </div>
                    </div>

                    <span
                      style={{
                        fontSize: "0.72rem",
                        fontWeight: 800,
                        padding: "3px 8px",
                        borderRadius: "999px",
                        backgroundColor: isLoss ? "#fef2f2" : "#eff6ff",
                        color: isLoss ? "#b91c1c" : "#1d4ed8",
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      {item.xpText}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div style={cardSurfaceStyle}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            marginBottom: "10px",
            flexWrap: "wrap",
          }}
        >
          <h2
            style={{
              fontSize: "0.92rem",
              fontWeight: 800,
              color: "#0f172a",
              margin: 0,
            }}
          >
            Badges ({unlockedBadges.length} de {BADGE_MILESTONES.length}{" "}
            desbloqueadas)
          </h2>
          {unlockedBadges.length > 0 && (
            <span style={{ fontSize: "0.72rem", color: "#64748b" }}>
              Clique em uma badge desbloqueada para destacar
            </span>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
            gap: "8px",
          }}
        >
          {BADGE_MILESTONES.map((badge) => {
            const isUnlocked = progress.level >= badge.levelRequired;
            const isSelected = activeBadge?.id === badge.id;

            return (
              <button
                key={badge.id}
                type="button"
                disabled={!isUnlocked}
                onClick={() => isUnlocked && handleSelectBadge(badge.id)}
                style={{
                  textAlign: "left",
                  padding: "10px 12px",
                  borderRadius: "14px",
                  border: isSelected
                    ? "2px solid #2563eb"
                    : isUnlocked
                      ? "1px solid #bfdbfe"
                      : "1px solid #e2e8f0",
                  backgroundColor: isSelected
                    ? "#eff6ff"
                    : isUnlocked
                      ? "#f8fbff"
                      : "#f8fafc",
                  opacity: isUnlocked ? 1 : 0.68,
                  cursor: isUnlocked ? "pointer" : "default",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  minWidth: 0,
                  transition: "border-color 0.2s ease, background-color 0.2s ease",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "6px",
                    flexWrap: "wrap",
                  }}
                >
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      minWidth: 0,
                    }}
                  >
                    <BadgeIcon badgeId={badge.id} size={20} />
                    <span
                      className={badge.chipClass}
                      style={{
                        padding: "2px 8px",
                        borderRadius: "999px",
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        backgroundColor: badge.bgTint,
                        color: badge.accentColor,
                      }}
                    >
                      {badge.title}
                    </span>
                  </div>

                  <span
                    style={{
                      fontSize: "0.68rem",
                      fontWeight: 700,
                      color: isUnlocked ? "#1d4ed8" : "#64748b",
                    }}
                  >
                    {isSelected
                      ? "Ativa"
                      : isUnlocked
                        ? "Desbloqueada"
                        : `Nível ${badge.levelRequired}`}
                  </span>
                </div>

                <p
                  style={{
                    fontSize: "0.73rem",
                    color: "#475569",
                    lineHeight: 1.35,
                    margin: 0,
                    overflowWrap: "anywhere",
                  }}
                >
                  {badge.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
