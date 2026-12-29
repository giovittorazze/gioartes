export interface RecentCommentSample {
  content: string;
  created_at: string;
}

const LINK_REGEX =
  /(https?:\/\/[^\s]+|www\.[^\s]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\b|t\.me\/|bit\.ly\/|tinyurl\.com\/)/i;

const BLOCKED_TERMS = [
  "fdp",
  "filho da puta",
  "caralho",
  "porra",
  "buceta",
  "cacete",
  "arrombado",
  "desgraca",
  "desgraça",
  "vagabundo",
  "vagabunda",
  "otario",
  "otário",
  "idiota",
  "imbecil",
  "lixo",
  "merda",
  "puta",
  "viado",
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/0/g, "o")
    .replace(/1|!/g, "i")
    .replace(/3/g, "e")
    .replace(/4|@/g, "a")
    .replace(/5|\$/g, "s")
    .replace(/7/g, "t")
    .replace(/\s+/g, " ")
    .trim();
}

export function validateCommentContent(rawText: string): {
  ok: boolean;
  cleanContent?: string;
  error?: string;
} {
  const cleanContent = rawText.replace(/\s+/g, " ").trim();

  if (!cleanContent) {
    return { ok: false, error: "Escreva um comentário antes de enviar." };
  }

  if (cleanContent.length > 500) {
    return {
      ok: false,
      error: "O comentário pode ter no máximo 500 caracteres.",
    };
  }

  if (LINK_REGEX.test(cleanContent)) {
    return {
      ok: false,
      error: "Não é permitido enviar links nos comentários.",
    };
  }

  const normalized = normalizeText(cleanContent);

  const hasBlockedWord = BLOCKED_TERMS.some((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|\\b|[^a-z0-9])${escaped}(?=\\b|[^a-z0-9]|$)`, "i").test(
      normalized
    );
  });

  if (hasBlockedWord) {
    return {
      ok: false,
      error: "Não é permitido usar palavrões ou linguagem ofensiva.",
    };
  }

  return { ok: true, cleanContent };
}

export function detectSpamPattern(
  newContent: string,
  recentComments: RecentCommentSample[],
  nowMs = Date.now()
): boolean {
  const normalizedNew = normalizeText(newContent);

  const last30s = recentComments.filter(
    (c) => nowMs - new Date(c.created_at).getTime() <= 30_000
  );
  if (last30s.length >= 3) {
    return true;
  }

  const last2m = recentComments.filter(
    (c) => nowMs - new Date(c.created_at).getTime() <= 120_000
  );
  const repeatedCount = last2m.filter(
    (c) => normalizeText(c.content) === normalizedNew
  ).length;

  if (repeatedCount >= 1) {
    return true;
  }

  const charCount = newContent.length;
  if (charCount >= 12) {
    const uniqueChars = new Set(normalizedNew.replace(/[^a-z0-9]/g, "")).size;
    if (uniqueChars <= 2) {
      return true;
    }
  }

  return false;
}

export function formatRemainingMute(mutedUntilIso: string, nowMs = Date.now()): string {
  const diffMs = Math.max(0, new Date(mutedUntilIso).getTime() - nowMs);
  const totalMinutes = Math.ceil(diffMs / 60_000);

  if (totalMinutes < 60) {
    return `${totalMinutes} minuto(s)`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}min` : `${hours} hora(s)`;
}
