import { supabase } from "./supabase";
import { getXpProgress } from "../lib/levelSystem";
import { notifyProfileUpdated } from "../pages/VisitedUserProfilePage";

export const XP_PER_FRIENDSHIP = 3;

export interface FriendMilestoneRule {
  count: number;
  bonusXp: number;
  rewards: string[];
}

export const FRIEND_MILESTONE_RULES: FriendMilestoneRule[] = [
  { count: 5, bonusXp: 5, rewards: [] },
  { count: 10, bonusXp: 15, rewards: [] },
  { count: 20, bonusXp: 35, rewards: [] },
  { count: 30, bonusXp: 60, rewards: [] },
  { count: 50, bonusXp: 110, rewards: ["Cupom de frete R\$ 25"] },
  { count: 100, bonusXp: 250, rewards: ["Cupom de desconto R\$ 40"] },
  {
    count: 150,
    bonusXp: 380,
    rewards: ["Cupom de desconto R\$ 50", "Cupom de frete R\$ 25"],
  },
  {
    count: 200,
    bonusXp: 700,
    rewards: ["Cupom de desconto R\$ 60", "Cupom de frete R\$ 25"],
  },
  {
    count: 300,
    bonusXp: 1100,
    rewards: ["Cupom de desconto R\$ 80", "Cupom de frete R\$ 30"],
  },
];

interface FriendshipXpLedger {
  awardedFriendships: string[];
  claimedMilestones: number[];
  unlockedRewards: string[];
}

export interface XpAdjustmentSummary {
  deltaXp: number;
  nextXp: number;
  nextLevel: number;
  title: string;
  detail?: string;
}

const inFlightFriendshipOps = new Set<string>();

function getLedgerKey(userId: string): string {
  return `gioartes_friendship_xp_state_${userId}`;
}

export function readFriendshipLedger(userId: string): FriendshipXpLedger {
  const empty: FriendshipXpLedger = {
    awardedFriendships: [],
    claimedMilestones: [],
    unlockedRewards: [],
  };
  if (typeof window === "undefined" || !userId) return empty;
  try {
    const raw = window.localStorage.getItem(getLedgerKey(userId));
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

export function writeFriendshipLedger(userId: string, ledger: FriendshipXpLedger) {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(getLedgerKey(userId), JSON.stringify(ledger));
  } catch {
    // ignora erro de storage
  }
}

export async function countAcceptedFriendsForUser(
  memberId: string
): Promise<number> {
  if (!memberId) return 0;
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
}

export async function applyXpDeltaToMember(
  memberId: string,
  deltaXp: number
): Promise<{ nextXp: number; nextLevel: number } | null> {
  if (!memberId) return null;

  try {
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id, xp, level")
      .eq("id", memberId)
      .maybeSingle();

    const currentXp = Number(
      (existingProfile as { xp?: number } | null)?.xp ?? 0
    );
    const nextXp = Math.max(0, currentXp + deltaXp);
    const nextLevel = getXpProgress(nextXp).level;

    if (deltaXp !== 0) {
      await supabase
        .from("profiles")
        .update({
          xp: nextXp,
          level: nextLevel,
          updated_at: new Date().toISOString(),
        })
        .eq("id", memberId);

      notifyProfileUpdated({
        userId: memberId,
        xp: nextXp,
      });

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("gioartes:xp-changed", {
            detail: { userId: memberId, xp: nextXp, level: nextLevel, deltaXp },
          })
        );
      }
    }

    return { nextXp, nextLevel };
  } catch {
    return null;
  }
}

export async function grantFriendshipXpForMember(
  memberId: string,
  friendshipId: string
): Promise<XpAdjustmentSummary | null> {
  if (!memberId || !friendshipId) return null;

  const opKey = `grant_${memberId}_${friendshipId}`;
  if (inFlightFriendshipOps.has(opKey)) return null;
  inFlightFriendshipOps.add(opKey);

  try {
    const ledger = readFriendshipLedger(memberId);
    const alreadyAwarded = ledger.awardedFriendships.includes(friendshipId);
    const perFriendDelta = alreadyAwarded ? 0 : XP_PER_FRIENDSHIP;

    if (!alreadyAwarded) {
      ledger.awardedFriendships.push(friendshipId);
    }

    const totalFriends = await countAcceptedFriendsForUser(memberId);
    let milestoneDelta = 0;
    const newRewards: string[] = [];

    for (const rule of FRIEND_MILESTONE_RULES) {
      if (
        totalFriends >= rule.count &&
        !ledger.claimedMilestones.includes(rule.count)
      ) {
        ledger.claimedMilestones.push(rule.count);
        milestoneDelta += rule.bonusXp;
        for (const reward of rule.rewards) {
          if (!ledger.unlockedRewards.includes(reward)) {
            ledger.unlockedRewards.push(reward);
            newRewards.push(reward);
          }
        }
      }
    }

    writeFriendshipLedger(memberId, ledger);

    const totalDelta = perFriendDelta + milestoneDelta;
    const applied = await applyXpDeltaToMember(memberId, totalDelta);
    if (!applied) return null;

    const parts: string[] = [];
    if (perFriendDelta > 0) parts.push(`+${perFriendDelta} EXP por amizade`);
    if (milestoneDelta > 0) {
      parts.push(`+${milestoneDelta} EXP de bônus (${totalFriends} amigos)`);
    }

    if (totalDelta > 0 || newRewards.length > 0) {
      return {
        deltaXp: totalDelta,
        nextXp: applied.nextXp,
        nextLevel: applied.nextLevel,
        title: "Amizade aceita",
        detail: [
          parts.join(" · "),
          newRewards.length > 0 ? `Ganhou: ${newRewards.join(", ")}` : "",
        ]
          .filter(Boolean)
          .join(" | "),
      };
    }

    return null;
  } finally {
    inFlightFriendshipOps.delete(opKey);
  }
}

export async function revokeFriendshipXpForMember(
  memberId: string,
  friendshipId: string,
  wasAcceptedFriendship = true
): Promise<XpAdjustmentSummary | null> {
  if (!memberId || !friendshipId) return null;

  const opKey = `revoke_${memberId}_${friendshipId}`;
  if (inFlightFriendshipOps.has(opKey)) return null;
  inFlightFriendshipOps.add(opKey);

  try {
    const ledger = readFriendshipLedger(memberId);
    const hadFriendshipXp = ledger.awardedFriendships.includes(friendshipId);

    const perFriendLoss = wasAcceptedFriendship
      ? -XP_PER_FRIENDSHIP
      : hadFriendshipXp
        ? -XP_PER_FRIENDSHIP
        : 0;

    if (hadFriendshipXp) {
      ledger.awardedFriendships = ledger.awardedFriendships.filter(
        (id) => id !== friendshipId
      );
    }

    const totalFriends = await countAcceptedFriendsForUser(memberId);
    let milestoneLoss = 0;
    const lostMilestones: number[] = [];

    for (const rule of FRIEND_MILESTONE_RULES) {
      if (
        totalFriends < rule.count &&
        ledger.claimedMilestones.includes(rule.count)
      ) {
        ledger.claimedMilestones = ledger.claimedMilestones.filter(
          (c) => c !== rule.count
        );
        milestoneLoss -= rule.bonusXp;
        lostMilestones.push(rule.count);
      }
    }

    writeFriendshipLedger(memberId, ledger);

    const totalLoss = perFriendLoss + milestoneLoss;
    const applied = await applyXpDeltaToMember(memberId, totalLoss);
    if (!applied) return null;

    const details: string[] = [];
    if (perFriendLoss < 0) {
      details.push(`${perFriendLoss} EXP por amizade desfeita`);
    }
    if (milestoneLoss < 0) {
      details.push(
        `${milestoneLoss} EXP (abaixo de ${lostMilestones.join(", ")} amigos)`
      );
    }

    if (totalLoss < 0) {
      return {
        deltaXp: totalLoss,
        nextXp: applied.nextXp,
        nextLevel: applied.nextLevel,
        title: "Amizade desfeita",
        detail: details.join(" · "),
      };
    }

    return null;
  } finally {
    inFlightFriendshipOps.delete(opKey);
  }
}

export async function onFriendshipAcceptedBothSides(
  friendshipId: string,
  requesterId: string,
  addresseeId: string
): Promise<{
  requesterSummary: XpAdjustmentSummary | null;
  addresseeSummary: XpAdjustmentSummary | null;
}> {
  const [requesterSummary, addresseeSummary] = await Promise.all([
    grantFriendshipXpForMember(requesterId, friendshipId),
    grantFriendshipXpForMember(addresseeId, friendshipId),
  ]);
  return { requesterSummary, addresseeSummary };
}

export async function onFriendshipRemovedBothSides(
  friendshipId: string,
  requesterId: string,
  addresseeId: string
): Promise<{
  requesterSummary: XpAdjustmentSummary | null;
  addresseeSummary: XpAdjustmentSummary | null;
}> {
  const [requesterSummary, addresseeSummary] = await Promise.all([
    revokeFriendshipXpForMember(requesterId, friendshipId, true),
    revokeFriendshipXpForMember(addresseeId, friendshipId, true),
  ]);
  return { requesterSummary, addresseeSummary };
}
