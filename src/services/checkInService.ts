import { supabase } from "./supabaseClient";

export interface CheckInDayPreview {
  day: number;
  xp: number;
  status: "claimed" | "today" | "waiting";
  isSeventhDay: boolean;
}

export interface NextCheckInPreview {
  nextWeekIndex: number;
  nextXp: number;
  alreadyCheckedIn: boolean;
  days: CheckInDayPreview[];
}

export interface CheckInState {
  lastCheckInDate: string | null;
  streakDays: number;
  totalCheckIns: number;
  checkedInToday: boolean;
  recentDates: string[];
}

export interface PerformCheckInResult {
  ok: boolean;
  state: CheckInState;
  xpEarned: number;
  message?: string;
}

interface DbCheckInRow {
  user_id: string;
  check_in_date: string;
  streak_days: number;
  xp_earned: number;
  created_at: string;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKeyToUtcMs(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Date.UTC(y || 1970, (m || 1) - 1, d || 1);
}

function getPreviousDateKey(dateKey: string): string {
  const ms = parseDateKeyToUtcMs(dateKey) - 24 * 60 * 60 * 1000;
  const dt = new Date(ms);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function calculateDayXp(dayInWeek: number, weekIndex: number): number {
  const safeWeek = Math.max(0, weekIndex);
  if (dayInWeek === 7) {
    return 15 + safeWeek * 3;
  }
  return 10 + (dayInWeek - 1) * 2 + safeWeek * 2;
}

function calculateConsecutiveStreak(
  datesDesc: string[],
  todayKey: string
): { streakDays: number; checkedInToday: boolean } {
  const uniqueDates = new Set(datesDesc.filter(Boolean));
  const checkedInToday = uniqueDates.has(todayKey);
  const yesterdayKey = getPreviousDateKey(todayKey);

  let cursorKey: string | null = null;
  if (checkedInToday) {
    cursorKey = todayKey;
  } else if (uniqueDates.has(yesterdayKey)) {
    cursorKey = yesterdayKey;
  }

  if (!cursorKey) {
    return { streakDays: 0, checkedInToday: false };
  }

  let streak = 0;
  while (cursorKey && uniqueDates.has(cursorKey)) {
    streak += 1;
    cursorKey = getPreviousDateKey(cursorKey);
  }

  return { streakDays: streak, checkedInToday };
}

export function canCheckInToday(state: CheckInState | null): boolean {
  if (!state) return false;
  const todayKey = getLocalDateKey();
  return state.lastCheckInDate !== todayKey;
}

export function getNextCheckInPreview(state: CheckInState): NextCheckInPreview {
  const todayKey = getLocalDateKey();
  const alreadyCheckedIn = state.lastCheckInDate === todayKey;

  const currentStreak = Math.max(0, Number(state.streakDays || 0));
  const activeDayNumber = alreadyCheckedIn
    ? Math.max(1, currentStreak)
    : currentStreak + 1;

  const zeroBasedIndex = activeDayNumber - 1;
  const nextWeekIndex = Math.floor(zeroBasedIndex / 7);
  const dayInCurrentWeek = (zeroBasedIndex % 7) + 1;

  const days: CheckInDayPreview[] = Array.from({ length: 7 }, (_, idx) => {
    const dayNum = idx + 1;
    let status: "claimed" | "today" | "waiting" = "waiting";

    if (dayNum < dayInCurrentWeek) {
      status = "claimed";
    } else if (dayNum === dayInCurrentWeek) {
      status = "today";
    } else {
      status = "waiting";
    }

    return {
      day: dayNum,
      xp: calculateDayXp(dayNum, nextWeekIndex),
      status,
      isSeventhDay: dayNum === 7,
    };
  });

  const nextXp = calculateDayXp(dayInCurrentWeek, nextWeekIndex);

  return {
    nextWeekIndex,
    nextXp,
    alreadyCheckedIn,
    days,
  };
}

export async function fetchCheckInState(userId: string): Promise<CheckInState> {
  const cleanId = String(userId || "").trim();
  const emptyState: CheckInState = {
    lastCheckInDate: null,
    streakDays: 0,
    totalCheckIns: 0,
    checkedInToday: false,
    recentDates: [],
  };

  if (!cleanId) return emptyState;

  const { data, error, count } = await supabase
    .from("user_check_ins")
    .select("user_id, check_in_date, streak_days, xp_earned, created_at", {
      count: "exact",
    })
    .eq("user_id", cleanId)
    .order("check_in_date", { ascending: false })
    .limit(60);

  if (error || !Array.isArray(data) || data.length === 0) {
    if (error) {
      console.error("Erro ao buscar check-ins no Supabase:", error);
    }
    return emptyState;
  }

  const rows = data as DbCheckInRow[];
  const datesDesc = rows.map((r) => r.check_in_date).filter(Boolean);
  const latestDate = datesDesc[0] ?? null;
  const todayKey = getLocalDateKey();
  const { streakDays, checkedInToday } = calculateConsecutiveStreak(
    datesDesc,
    todayKey
  );

  return {
    lastCheckInDate: latestDate,
    streakDays,
    totalCheckIns: typeof count === "number" ? count : rows.length,
    checkedInToday,
    recentDates: datesDesc,
  };
}

export async function performDailyCheckIn(
  userId: string
): Promise<PerformCheckInResult> {
  const cleanId = String(userId || "").trim();
  const currentState = await fetchCheckInState(cleanId);

  if (!cleanId) {
    return {
      ok: false,
      state: currentState,
      xpEarned: 0,
      message: "Utilizador inválido para check-in.",
    };
  }

  const todayKey = getLocalDateKey();
  if (currentState.lastCheckInDate === todayKey) {
    return {
      ok: false,
      state: currentState,
      xpEarned: 0,
      message: "Já fizeste o check-in hoje!",
    };
  }

  const nextStreak = currentState.streakDays + 1;
  const zeroBasedIndex = nextStreak - 1;
  const nextWeekIndex = Math.floor(zeroBasedIndex / 7);
  const dayInCurrentWeek = (zeroBasedIndex % 7) + 1;
  const xpEarned = calculateDayXp(dayInCurrentWeek, nextWeekIndex);

  const { error } = await supabase.from("user_check_ins").insert({
    user_id: cleanId,
    check_in_date: todayKey,
    streak_days: nextStreak,
    xp_earned: xpEarned,
  });

  if (error) {
    if (error.code === "23505") {
      const refreshed = await fetchCheckInState(cleanId);
      return {
        ok: false,
        state: refreshed,
        xpEarned: 0,
        message: "Já fizeste o check-in hoje!",
      };
    }

    console.error("Erro ao registar check-in no Supabase:", error);
    return {
      ok: false,
      state: currentState,
      xpEarned: 0,
      message:
        "Não foi possível registar o check-in no servidor. Tenta novamente.",
    };
  }

  const updatedState = await fetchCheckInState(cleanId);
  return {
    ok: true,
    state: updatedState,
    xpEarned,
    message: `Check-in realizado! +${xpEarned} EXP.`,
  };
}
