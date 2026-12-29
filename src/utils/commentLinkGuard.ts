const LINK_REGEX =
  /(?:https?:\/\/|www\.)\S+|\b(?:[a-z0-9-]+\.)+(?:com|com\.br|net|org|io|co|me|gg|tv|app|dev|xyz|link|ly|be|gl|site|store|shop|online|info|biz|br)(?:\/[^\s]*)?/i;

const LINK_ERROR_MESSAGE =
  "Não é permitido enviar links nos comentários.";

export function containsLink(text: string): boolean {
  const normalized = (text || "").trim();
  if (!normalized) return false;
  return LINK_REGEX.test(normalized);
}

export function validateCommentWithoutLinks(text: string): {
  ok: boolean;
  message?: string;
} {
  if (containsLink(text)) {
    return {
      ok: false,
      message: LINK_ERROR_MESSAGE,
    };
  }
  return { ok: true };
}
