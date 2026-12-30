import { supabase } from "../services/supabase";
import {
  XP_REWARDS,
  getNewlyUnlockedBadges,
  getFrameByLevel,
  type BadgeConfig,
} from "../lib/levelSystem";

export interface AwardXpFeedback {
  awarded: boolean;
  xpAdded: number;
  newXp: number;
  oldLevel: number;
  newLevel: number;
  leveledUp: boolean;
  frameName: string;
  unlockedBadges: BadgeConfig[];
  titleToastText: string | null;
}

export type XpActionKey =
  | "like_post"
  | "unlike_post"
  | "comment_post"
  | "uncomment_post"
  | "reply_comment"
  | "like_comment"
  | "purchase_approved"
  | "purchase_refunded"
  | "daily_checkin";

interface AwardXpRpcRow {
  awarded?: boolean;
  old_level?: number | string | null;
  new_level?: number | string | null;
  xp_total?: number | string | null;
  new_xp?: number | string | null;
  leveled_up?: boolean | null;
}

const COMMENT_XP_AMOUNT = 10;
const LIKE_COMMENT_XP_AMOUNT = 3;
const REPLY_COMMENT_XP_AMOUNT = 1;

export async function grantXpForAction(
  userId: string,
  action: XpActionKey,
  targetId: string,
  customXpAmount?: number
): Promise<AwardXpFeedback> {
  const likeXp = Number(XP_REWARDS.like_post ?? 50);
  const rawCommentXp = Number(XP_REWARDS.comment_post ?? COMMENT_XP_AMOUNT);
  const commentXp =
    rawCommentXp === 100
      ? COMMENT_XP_AMOUNT
      : Math.abs(rawCommentXp) || COMMENT_XP_AMOUNT;

  const customAmount =
    typeof customXpAmount === "number" && Number.isFinite(customXpAmount)
      ? Math.round(customXpAmount)
      : 0;

  const amountMap: Record<XpActionKey, number> = {
    like_post: likeXp,
    unlike_post: -Math.abs(likeXp),
    comment_post: commentXp,
    uncomment_post: -Math.abs(commentXp),
    reply_comment: REPLY_COMMENT_XP_AMOUNT,
    like_comment: LIKE_COMMENT_XP_AMOUNT,
    purchase_approved: Math.abs(customAmount),
    purchase_refunded: -Math.abs(customAmount),
    daily_checkin: Math.abs(customAmount),
  };

  const xpAmount = amountMap[action];
  const normalizedUserId = String(userId ?? "").trim();

  if (!normalizedUserId || !xpAmount || xpAmount === 0) {
    return {
      awarded: false,
      xpAdded: 0,
      newXp: 0,
      oldLevel: 0,
      newLevel: 0,
      leveledUp: false,
      frameName: "",
      unlockedBadges: [],
      titleToastText: null,
    };
  }

  const rpcActionType =
    action === "unlike_post"
      ? "like_post"
      : action === "uncomment_post"
        ? "comment_post"
        : action === "purchase_refunded"
          ? "purchase_approved"
          : action;

  const { data, error } = await supabase.rpc("award_xp", {
    p_user_id: normalizedUserId,
    p_action_type: rpcActionType,
    p_target_id: String(targetId ?? ""),
    p_xp_amount: xpAmount,
  });

  const row = (Array.isArray(data) ? data[0] : data) as AwardXpRpcRow | null;

  if (error || !row || row.awarded !== true) {
    return {
      awarded: false,
      xpAdded: 0,
      newXp: 0,
      oldLevel: 0,
      newLevel: 0,
      leveledUp: false,
      frameName: "",
      unlockedBadges: [],
      titleToastText: null,
    };
  }

  const oldLevel = Number(row.old_level ?? 0);
  const newLevel = Number(row.new_level ?? 0);
  const newXp = Math.max(0, Number(row.xp_total ?? row.new_xp ?? 0));
  const leveledUp = Boolean(row.leveled_up);
  const newlyUnlocked =
    leveledUp && newLevel > oldLevel
      ? getNewlyUnlockedBadges(oldLevel, newLevel)
      : [];
  const frame = getFrameByLevel(newLevel);

  let titleToastText: string | null = null;
  if (action === "unlike_post") {
    titleToastText = "Perdeu EXP por descurtir a foto";
  } else if (action === "uncomment_post") {
    titleToastText = "Perdeu EXP por apagar o comentário";
  } else if (action === "purchase_refunded") {
    titleToastText = `EXP estornada (${xpAmount} EXP) pelo cancelamento do pedido`;
  } else if (action === "purchase_approved") {
    if (leveledUp && newLevel > oldLevel) {
      const badgesText =
        newlyUnlocked.length > 0
          ? ` | Novo título: ${newlyUnlocked.map((b) => b.title).join(", ")}`
          : "";
      titleToastText = `Compra aprovada (+${xpAmount} EXP) • Subiu para o Nível ${newLevel} (${frame.name})!${badgesText}`;
    } else {
      titleToastText = `Compra aprovada! Você ganhou +${xpAmount} EXP`;
    }
  } else if (action === "daily_checkin") {
    if (leveledUp && newLevel > oldLevel) {
      const badgesText =
        newlyUnlocked.length > 0
          ? ` | Novo título: ${newlyUnlocked.map((b) => b.title).join(", ")}`
          : "";
      titleToastText = `Check-in diário (+${xpAmount} EXP) • Subiu para o Nível ${newLevel} (${frame.name})!${badgesText}`;
    } else {
      titleToastText = `Check-in diário! Você ganhou +${xpAmount} EXP`;
    }
  } else if (leveledUp && newLevel > oldLevel) {
    const badgesText =
      newlyUnlocked.length > 0
        ? ` | Novo título: ${newlyUnlocked.map((b) => b.title).join(", ")}`
        : "";
    titleToastText = `Subiu para o Nível ${newLevel} (${frame.name})!${badgesText}`;
  }

  return {
    awarded: true,
    xpAdded: xpAmount,
    newXp,
    oldLevel,
    newLevel,
    leveledUp,
    frameName: frame.name,
    unlockedBadges: newlyUnlocked,
    titleToastText,
  };
}
