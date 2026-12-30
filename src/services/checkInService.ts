import { supabase } from "./supabase";

export interface CheckInState {
  userId: string;
  lastCheckInDate: string | null; // formato YYYY-MM-DD (horário local)
  streakDays: number; // total consecutivo acumulado
  cycleDay: number; // 1 a 7 (dia dentro da semana atual)
  weekIndex: number; // 0 = 1ª semana (+15), 1 = 2ª semana (+18), 2 = 3ª semana (+21)...
}

export interface CheckInRewardPreview {
  day: number; // 1 a 7
  xp: number;
  isSeventhDay: boolean;
  status: "claimed" | "today" | "upcoming";
}

export interface PerformCheckInResult {
  ok: boolean;
  alreadyCheckedIn: boolean;
  xpEarned: number;
  state: CheckInState;
  message?: string;
}

const STORAGE_PREFIX = "gioartes_daily_checkin_";

/** Retorna a data local no formato YYYY-MM-DD (vira exatamente às 00:00 local). */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Diferença em dias inteiros entre duas datas YYYY-MM-DD. */
function diffDays(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = toKey.split("-").map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

/** Calcula o EXP de um dia (1..7) considerando a semana atual (weekIndex começa em 0). */
export function getXpForDay(dayInCycle: number, weekIndex: number): number {
  const safeWeek = Math.max(0, Math.floor(weekIndex));
  if (dayInCycle >= 7) {
    return 15 + safeWeek * 3;
  }
  return Math.max(1, Math.min(6, Math.floor(dayInCycle)));
}

function readLocalState(userId: string): CheckInState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CheckInState>;
    return {
      userId,
      lastCheckInDate: parsed.lastCheckInDate ?? null,
      streakDays: Math.max(0, Number(parsed.streakDays ?? 0)),
      cycleDay: Math.max(0, Math.min(7, Number(parsed.cycleDay ?? 0))),
      weekIndex: Math.max(0, Number(parsed.weekIndex ?? 0)),
    };
  } catch {
    return null;
  }
}

function writeLocalState(state: CheckInState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${state.userId}`,
      JSON.stringify(state)
    );
  } catch {
    // ignora caso storage esteja bloqueado
  }
}

/** Carrega o estado de check-in do usuário (tenta Supabase e faz fallback no localStorage). */
export async function fetchCheckInState(userId: string): Promise<CheckInState> {
  const fallback: CheckInState =
    readLocalState(userId) ?? {
      userId,
      lastCheckInDate: null,
      streakDays: 0,
      cycleDay: 0,
      weekIndex: 0,
    };

  try {
    const { data, error } = await supabase
      .from("daily_checkins")
      .select("user_id, last_checkin_date, streak_days, cycle_day, week_index")
      .eq("user_id", userId)
      .maybeSingle();

    if (!error && data) {
      const synced: CheckInState = {
        userId: String(data.user_id),
        lastCheckInDate: data.last_checkin_date
          ? String(data.last_checkin_date)
          : null,
        streakDays: Math.max(0, Number(data.streak_days ?? 0)),
        cycleDay: Math.max(0, Math.min(7, Number(data.cycle_day ?? 0))),
        weekIndex: Math.max(0, Number(data.week_index ?? 0)),
      };
      writeLocalState(synced);
      return synced;
    }
  } catch {
    // usa fallback local se a tabela ainda não existir
  }

  return fallback;
}

/** Verifica se o usuário ainda pode fazer check-in hoje (após 00:00). */
export function canCheckInToday(
  state: CheckInState,
  now: Date = new Date()
): boolean {
  const todayKey = getLocalDateKey(now);
  return state.lastCheckInDate !== todayKey;
}

/**
 * Calcula qual será o próximo estado caso o usuário faça check-in hoje.
 * Não altera o banco; serve para mostrar a prévia visual no modal.
 */
export function getNextCheckInPreview(
  state: CheckInState,
  now: Date = new Date()
): {
  alreadyCheckedIn: boolean;
  nextCycleDay: number;
  nextWeekIndex: number;
  nextStreakDays: number;
  nextXp: number;
  days: CheckInRewardPreview[];
} {
  const todayKey = getLocalDateKey(now);
  const alreadyCheckedIn = state.lastCheckInDate === todayKey;

  if (alreadyCheckedIn) {
    const currentDay = Math.max(1, state.cycleDay || 1);
    const currentWeek = Math.max(0, state.weekIndex);
    const days: CheckInRewardPreview[] = Array.from({ length: 7 }, (_, i) => {
      const day = i + 1;
      return {
        day,
        xp: getXpForDay(day, currentWeek),
        isSeventhDay: day === 7,
        status: day <= currentDay ? "claimed" : "upcoming",
      };
    });

    return {
      alreadyCheckedIn: true,
      nextCycleDay: currentDay,
      nextWeekIndex: currentWeek,
      nextStreakDays: state.streakDays,
      nextXp: getXpForDay(currentDay, currentWeek),
      days,
    };
  }

  let nextStreakDays = 1;
  let nextCycleDay = 1;
  let nextWeekIndex = 0;

  if (state.lastCheckInDate) {
    const gap = diffDays(state.lastCheckInDate, todayKey);
    if (gap === 1) {
      // Manteve a sequência diária!
      nextStreakDays = state.streakDays + 1;
      if (state.cycleDay >= 7) {
        // Chegou no dia 8: reseta para Dia 1 e avança a semana (+3 EXP no próximo Dia 7)
        nextCycleDay = 1;
        nextWeekIndex = state.weekIndex + 1;
      } else {
        nextCycleDay = state.cycleDay + 1;
        nextWeekIndex = state.weekIndex;
      }
    }
    // Se gap > 1, quebrou a sequência -> volta para Dia 1 e Semana 1 (weekIndex = 0)
  }

  const nextXp = getXpForDay(nextCycleDay, nextWeekIndex);
  const days: CheckInRewardPreview[] = Array.from({ length: 7 }, (_, i) => {
    const day = i + 1;
    let status: "claimed" | "today" | "upcoming" = "upcoming";
    if (day < nextCycleDay) status = "claimed";
    if (day === nextCycleDay) status = "today";
    return {
      day,
      xp: getXpForDay(day, nextWeekIndex),
      isSeventhDay: day === 7,
      status,
    };
  });

  return {
    alreadyCheckedIn: false,
    nextCycleDay,
    nextWeekIndex,
    nextStreakDays,
    nextXp,
    days,
  };
}

/** Realiza o check-in diário do usuário e salva no Supabase + localStorage. */
export async function performDailyCheckIn(
  userId: string,
  now: Date = new Date()
): Promise<PerformCheckInResult> {
  const current = await fetchCheckInState(userId);
  const preview = getNextCheckInPreview(current, now);

  if (preview.alreadyCheckedIn) {
    return {
      ok: false,
      alreadyCheckedIn: true,
      xpEarned: 0,
      state: current,
      message: "Você já realizou o check-in de hoje!",
    };
  }

  const todayKey = getLocalDateKey(now);
  const nextState: CheckInState = {
    userId,
    lastCheckInDate: todayKey,
    streakDays: preview.nextStreakDays,
    cycleDay: preview.nextCycleDay,
    weekIndex: preview.nextWeekIndex,
  };

  writeLocalState(nextState);

  try {
    await supabase.from("daily_checkins").upsert(
      {
        user_id: userId,
        last_checkin_date: todayKey,
        streak_days: nextState.streakDays,
        cycle_day: nextState.cycleDay,
        week_index: nextState.weekIndex,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
  } catch {
    // já está salvo localmente
  }

  return {
    ok: true,
    alreadyCheckedIn: false,
    xpEarned: preview.nextXp,
    state: nextState,
    message: `Check-in realizado! +${preview.nextXp} EXP`,
  };
}
