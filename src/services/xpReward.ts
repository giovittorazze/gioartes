import { supabase } from "./supabaseClient";
import { calculateLevelFromXp } from "../lib/levelSystem";

export interface XpToastPayload {
  id: string;
  xpGained: number;
  newXp: number;
  newLevel: number;
  reason: string;
}

interface AwardXpParams {
  userId: string;
  currentXp: number;
  xpAmount: number;
  reason: string;
  onProfileXpUpdated: (nextXp: number, nextLevel: number) => void;
  onShowXpToast: (toast: XpToastPayload) => void;
}

export async function awardXpAndSyncProfile({
  userId,
  currentXp,
  xpAmount,
  reason,
  onProfileXpUpdated,
  onShowXpToast,
}: AwardXpParams): Promise<{ nextXp: number; nextLevel: number }> {
  const safeCurrentXp = Number.isFinite(currentXp) ? currentXp : 0;
  const nextXp = Math.max(0, safeCurrentXp + xpAmount);
  const nextLevel = calculateLevelFromXp(nextXp);

  onProfileXpUpdated(nextXp, nextLevel);

  onShowXpToast({
    id: `xp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    xpGained: xpAmount,
    newXp: nextXp,
    newLevel: nextLevel,
    reason,
  });

  const { error } = await supabase
    .from("profiles")
    .update({ xp: nextXp, level: nextLevel })
    .eq("id", userId);

  if (error) {
    await supabase.from("profiles").update({ xp: nextXp }).eq("id", userId);
  }

  return { nextXp, nextLevel };
}
