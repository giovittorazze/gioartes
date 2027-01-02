import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../services/supabase";
import { calculateLevelFromXp } from "../lib/levelSystem";
import { DEFAULT_USER_AVATAR } from "../services/database";
import { awardXpAndSyncProfile, type XpToastPayload } from "../services/xpReward";
import { AvatarWithFrame } from "./AvatarWithFrame";
import { BadgeIcon } from "./BadgeIcon";
import { getActiveBadgeForUser } from "../pages/VisitedUserProfilePage";
import type { AtelierPost } from "../types/atelier";

export const ADMIN_USER_IDS = new Set<string>([
  "usr_1798133597018_e8yxz",
]);

export const ADMIN_EMAILS = new Set<string>([
  "gvittorazze@icloud.com"
]);

export function isAdminAccount(input?: {
  userId?: string | null;
  email?: string | null;
  role?: string | null;
  isAdmin?: boolean | null;
}): boolean {
  if (!input) return false;
  if (input.isAdmin) return true;
  if (String(input.role || "").trim().toLowerCase() === "admin") return true;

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

function AdminBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={compact ? "admin-badge-pill compact" : "admin-badge-pill"}
      title="Administrador do Atelier"
    >
      <span className="admin-badge-crown" aria-hidden="true">
        ♛
      </span>
      <span>Administrador</span>
    </span>
  );
}

function CommentBubbleIconSvg() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

export interface AtelierFeedUser {
  id: string;
  name: string;
  email?: string | null;
  avatarUrl?: string | null;
  xp?: number;
}

export interface AtelierCommentFocusTarget {
  postId: string;
  commentId: string;
  replyId?: string | null;
  nonce?: number;
}

interface AtelierCommentItem {
  id: string;
  post_id: string;
  user_id: string;
  author_name: string;
  author_avatar?: string | null;
  content: string;
  created_at: string;
}

interface AtelierCommentReplyItem {
  id: string;
  comment_id: string;
  post_id: string;
  user_id: string;
  author_name: string;
  author_avatar?: string | null;
  content: string;
  created_at: string;
}

interface AuthorProfileMeta {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  level: number;
}

type AtelierMediaItem = AtelierPost["media"][number] & {
  type: "image" | "video" | "vimeo" | string;
  src: string;
  alt?: string;
  hash?: string;
  poster?: string;
};

interface AtelierLightboxState {
  postTitle: string;
  items: AtelierMediaItem[];
  index: number;
}

interface AtelierFeedProps {
  posts: AtelierPost[];
  currentUser: AtelierFeedUser | null;
  onRequireAuth: () => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenPostLikes?: (postId: string, postTitle: string) => void;
  onProfileXpUpdated?: (nextXp: number, nextLevel: number) => void;
  onShowXpToast?: (toast: XpToastPayload) => void;
  focusTarget?: AtelierCommentFocusTarget | null;
  onClearFocusTarget?: () => void;
}

const ATELIER_LIKE_XP = 50;
const ATELIER_COMMENT_XP = 10;
const ATELIER_COMMENT_LIKE_XP = 3;
const ATELIER_COMMENT_REPLY_XP = 1;

const LINK_REGEX =
  /(?:https?:\/\/|www\.)\S+|\b(?:[a-z0-9-]+\.)+(?:com|com\.br|net|org|io|co|me|gg|tv|app|dev|xyz|link|ly|be|gl|site|store|shop|online|info|biz|br)(?:\/[^\s]*)?/i;

function containsLink(text: string): boolean {
  const normalized = (text || "").trim();
  if (!normalized) return false;
  return LINK_REGEX.test(normalized);
}

function extractVimeoId(urlOrId: string): string | null {
  const trimmed = String(urlOrId || "").trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return trimmed;

  const match = trimmed.match(
    /(?:vimeo\.com\/(?:video\/|channels\/[^/]+\/|groups\/[^/]+\/videos\/|album\/\d+\/video\/|ondemand\/[^/]+\/)?)(\d+)/i
  );
  return match?.[1] ?? null;
}

function getVimeoEmbedUrl(
  urlOrId: string,
  options?: { hash?: string; autoplay?: boolean }
): string | null {
  const trimmed = String(urlOrId || "").trim();
  const id = extractVimeoId(trimmed);
  if (!id) return null;

  let hash = options?.hash?.trim() || "";
  if (!hash && trimmed.includes("?")) {
    try {
      const parsed = new URL(trimmed);
      hash = parsed.searchParams.get("h") || "";
    } catch {
      // ignora URL inválida ao ler query
    }
  }

  const params = new URLSearchParams();
  if (hash) params.set("h", hash);
  params.set("dnt", "1");
  if (options?.autoplay) {
    params.set("autoplay", "1");
  }

  const queryString = params.toString();
  return `https://player.vimeo.com/video/${id}${
    queryString ? `?${queryString}` : ""
  }`;
}

export function formatFullDateAndTime(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function generateCommentId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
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

function resolveAvatarUrl(...candidates: Array<string | null | undefined>): string {
  for (const candidate of candidates) {
    if (isValidImageSource(candidate)) {
      return candidate!.trim();
    }
  }
  return DEFAULT_USER_AVATAR;
}

function extractPostAuthorId(post: AtelierPost): string | null {
  const raw = post as AtelierPost & {
    userId?: string | null;
    user_id?: string | null;
    authorId?: string | null;
    author_id?: string | null;
  };
  const found = raw.userId || raw.user_id || raw.authorId || raw.author_id;
  return found ? String(found) : null;
}

export function AtelierFeed({
  posts,
  currentUser,
  onRequireAuth,
  onOpenUserProfile,
  onOpenPostLikes,
  onProfileXpUpdated,
  onShowXpToast,
  focusTarget,
  onClearFocusTarget,
}: AtelierFeedProps) {
  const [likesByPost, setLikesByPost] = useState<Record<string, string[]>>({});
  const [commentsByPost, setCommentsByPost] = useState<
    Record<string, AtelierCommentItem[]>
  >({});
  const [repliesByCommentId, setRepliesByCommentId] = useState<
    Record<string, AtelierCommentReplyItem[]>
  >({});
  const [expandedRepliesCommentId, setExpandedRepliesCommentId] = useState<
    string | null
  >(null);
  const [replyingToCommentId, setReplyingToCommentId] = useState<string | null>(
    null
  );
  const [replyDraft, setReplyDraft] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [busyReplyCommentId, setBusyReplyCommentId] = useState<string | null>(
    null
  );
  const [busyDeleteReplyId, setBusyDeleteReplyId] = useState<string | null>(
    null
  );
  const [likersByCommentId, setLikersByCommentId] = useState<
    Record<string, string[]>
  >({});
  const [togglingCommentLikeId, setTogglingCommentLikeId] = useState<
    string | null
  >(null);
  const [likesModalCommentId, setLikesModalCommentId] = useState<string | null>(
    null
  );
  const [authorsById, setAuthorsById] = useState<
    Record<string, AuthorProfileMeta>
  >({});
  const [authorIdByName, setAuthorIdByName] = useState<Record<string, string>>(
    {}
  );
  const [brokenAvatarIds, setBrokenAvatarIds] = useState<Record<string, boolean>>(
    {}
  );
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(
    null
  );
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(
    null
  );
  const [highlightedReplyId, setHighlightedReplyId] = useState<string | null>(
    null
  );
  const [commentDraft, setCommentDraft] = useState("");
  const [commentError, setCommentError] = useState<string | null>(null);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [busyCommentId, setBusyCommentId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<AtelierLightboxState | null>(null);
  const [vimeoThumbnails, setVimeoThumbnails] = useState<Record<string, string>>(
    {}
  );

  useEffect(() => {
    let active = true;

    const vimeoItems = posts.flatMap((post) =>
      (post.media as AtelierMediaItem[])
        .filter((m) => m.type === "vimeo" && m.src)
        .map((m) => ({
          key: `${String(post.id)}:${String(m.id)}`,
          src: m.src,
          poster: m.poster,
        }))
    );

    if (vimeoItems.length === 0) return;

    (async () => {
      const entries = await Promise.all(
        vimeoItems.map(async (item) => {
          if (item.poster) {
            return [item.key, item.poster] as const;
          }
          try {
            const endpoint = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(
              item.src
            )}&width=1280`;
            const res = await fetch(endpoint);
            if (!res.ok) return [item.key, ""] as const;
            const data = (await res.json()) as { thumbnail_url?: string };
            return [item.key, String(data.thumbnail_url || "")] as const;
          } catch {
            return [item.key, ""] as const;
          }
        })
      );

      if (!active) return;

      setVimeoThumbnails((prev) => {
        const next = { ...prev };
        for (const [k, url] of entries) {
          if (url) next[k] = url;
        }
        return next;
      });
    })();

    return () => {
      active = false;
    };
  }, [posts]);

  useEffect(() => {
    if (!lightbox) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightbox(null);
      } else if (event.key === "ArrowRight" && lightbox.items.length > 1) {
        setLightbox((prev) =>
          prev
            ? { ...prev, index: (prev.index + 1) % prev.items.length }
            : null
        );
      } else if (event.key === "ArrowLeft" && lightbox.items.length > 1) {
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index:
                  (prev.index - 1 + prev.items.length) % prev.items.length,
              }
            : null
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightbox]);

  const loadAuthorsMeta = async (userIds: string[]) => {
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;

    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, avatar_url, xp, level")
      .in("id", uniqueIds);

    if (Array.isArray(profiles)) {
      setAuthorsById((prev) => {
        const next = { ...prev };
        for (const p of profiles) {
          const idStr = String(p.id);
          const xpVal = Number(p.xp ?? 0);
          const lvlVal = Number(p.level ?? calculateLevelFromXp(xpVal));
          next[idStr] = {
            id: idStr,
            fullName: String(p.full_name || "Membro"),
            avatarUrl: p.avatar_url || null,
            level: lvlVal,
          };
        }
        return next;
      });

      setAuthorIdByName((prev) => {
        const next = { ...prev };
        for (const p of profiles) {
          const nameKey = String(p.full_name || "").trim().toLowerCase();
          if (nameKey) {
            next[nameKey] = String(p.id);
          }
        }
        return next;
      });
    }
  };

  const loadCommentLikesForIds = async (commentIds: string[]) => {
    const uniqueIds = Array.from(new Set(commentIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      setLikersByCommentId({});
      return;
    }

    const { data, error } = await supabase
      .from("comment_likes")
      .select("comment_id, user_id")
      .in("comment_id", uniqueIds);

    if (error || !Array.isArray(data)) return;

    const grouped: Record<string, string[]> = {};
    const likerUserIds: string[] = [];

    for (const row of data as Array<{ comment_id: string; user_id: string }>) {
      const cId = String(row.comment_id);
      const uId = String(row.user_id);
      if (!grouped[cId]) grouped[cId] = [];
      if (!grouped[cId].includes(uId)) {
        grouped[cId].push(uId);
        likerUserIds.push(uId);
      }
    }

    setLikersByCommentId(grouped);
    if (likerUserIds.length > 0) {
      await loadAuthorsMeta(likerUserIds);
    }
  };

  const loadCommentRepliesForIds = async (commentIds: string[]) => {
    const uniqueIds = Array.from(new Set(commentIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      setRepliesByCommentId({});
      return;
    }

    const { data, error } = await supabase
      .from("comment_replies")
      .select(
        "id, comment_id, post_id, user_id, author_name, author_avatar, content, created_at"
      )
      .in("comment_id", uniqueIds)
      .order("created_at", { ascending: true });

    if (error || !Array.isArray(data)) return;

    const grouped: Record<string, AtelierCommentReplyItem[]> = {};
    const replyUserIds: string[] = [];

    for (const row of data as AtelierCommentReplyItem[]) {
      const cId = String(row.comment_id);
      const uId = String(row.user_id);
      if (!grouped[cId]) grouped[cId] = [];
      grouped[cId].push({
        ...row,
        id: String(row.id),
        comment_id: cId,
        post_id: String(row.post_id),
        user_id: uId,
      });
      if (uId) replyUserIds.push(uId);
    }

    setRepliesByCommentId(grouped);
    if (replyUserIds.length > 0) {
      await loadAuthorsMeta(replyUserIds);
    }
  };

  const createCommentNotification = async (params: {
    recipientUserId: string;
    type: "like" | "reply";
    postId: string;
    commentId: string;
    replyId?: string | null;
    previewText?: string | null;
  }) => {
    if (!currentUser) return;
    const actorId = String(currentUser.id);
    const recipientId = String(params.recipientUserId || "").trim();
    if (!recipientId || recipientId === actorId) return;

    const actorName = currentUser.name?.trim() || "Membro";
    const actorAvatar = resolveAvatarUrl(currentUser.avatarUrl);
    const notifId = generateCommentId();

    await supabase.from("comment_notifications").insert({
      id: notifId,
      recipient_user_id: recipientId,
      actor_user_id: actorId,
      actor_name: actorName,
      actor_avatar: actorAvatar,
      type: params.type,
      post_id: String(params.postId),
      comment_id: String(params.commentId),
      reply_id: params.replyId ? String(params.replyId) : null,
      preview_text: params.previewText ? params.previewText.slice(0, 140) : null,
      is_read: false,
    });
  };

  useEffect(() => {
    let active = true;

    (async () => {
      const postNames = posts
        .map((p) => String(p.author || "").trim())
        .filter(Boolean);

      if (postNames.length > 0 && active) {
        const { data: namedProfiles } = await supabase
          .from("profiles")
          .select("id, full_name, avatar_url, xp, level")
          .in("full_name", Array.from(new Set(postNames)));

        if (active && Array.isArray(namedProfiles)) {
          setAuthorsById((prev) => {
            const next = { ...prev };
            for (const p of namedProfiles) {
              const idStr = String(p.id);
              const xpVal = Number(p.xp ?? 0);
              const lvlVal = Number(p.level ?? calculateLevelFromXp(xpVal));
              next[idStr] = {
                id: idStr,
                fullName: String(p.full_name || "Membro"),
                avatarUrl: p.avatar_url || null,
                level: lvlVal,
              };
            }
            return next;
          });

          setAuthorIdByName((prev) => {
            const next = { ...prev };
            for (const p of namedProfiles) {
              const nameKey = String(p.full_name || "").trim().toLowerCase();
              if (nameKey) {
                next[nameKey] = String(p.id);
              }
            }
            return next;
          });
        }
      }

      const [
        { data: likesData, error: likesError },
        { data: commentsData, error: commentsError },
      ] = await Promise.all([
        supabase.from("atelier_post_likes").select("post_id, user_id"),
        supabase
          .from("atelier_post_comments")
          .select(
            "id, post_id, user_id, author_name, author_avatar, content, created_at"
          )
          .order("created_at", { ascending: true }),
      ]);

      if (!active) return;

      if (!likesError && likesData) {
        const map: Record<string, string[]> = {};
        for (const row of likesData as Array<{
          post_id: string;
          user_id: string;
        }>) {
          const pid = String(row.post_id);
          const uid = String(row.user_id);
          if (!map[pid]) map[pid] = [];
          if (!map[pid].includes(uid)) {
            map[pid].push(uid);
          }
        }
        setLikesByPost(map);
      }

      if (!commentsError && commentsData) {
        const list = commentsData as AtelierCommentItem[];
        const grouped: Record<string, AtelierCommentItem[]> = {};
        for (const row of list) {
          const pid = String(row.post_id);
          if (!grouped[pid]) grouped[pid] = [];
          grouped[pid].push({
            ...row,
            id: String(row.id),
            post_id: pid,
            user_id: String(row.user_id),
          });
        }
        setCommentsByPost(grouped);

        const commentIds = list.map((c) => String(c.id));
        await Promise.all([
          loadCommentLikesForIds(commentIds),
          loadCommentRepliesForIds(commentIds),
        ]);

        const authorIds = list.map((c) => String(c.user_id));
        for (const p of posts) {
          const explicitId = extractPostAuthorId(p);
          if (explicitId) authorIds.push(explicitId);
        }
        if (currentUser?.id) authorIds.push(String(currentUser.id));
        await loadAuthorsMeta(authorIds);
      } else if (currentUser?.id) {
        await loadAuthorsMeta([String(currentUser.id)]);
      }
    })();

    return () => {
      active = false;
    };
  }, [posts, currentUser?.id]);

  useEffect(() => {
    if (!focusTarget?.postId || !focusTarget?.commentId) return;

    const pid = String(focusTarget.postId);
    const cid = String(focusTarget.commentId);
    const rid = focusTarget.replyId ? String(focusTarget.replyId) : null;

    setOpenCommentsPostId(pid);
    setExpandedRepliesCommentId(cid);
    setHighlightedCommentId(cid);
    setHighlightedReplyId(rid);
    setLikesModalCommentId(null);

    void Promise.all([
      loadCommentLikesForIds([cid]),
      loadCommentRepliesForIds([cid]),
    ]);

    const timer = window.setTimeout(() => {
      const targetEl = rid
        ? document.querySelector(`[data-reply-id="${rid}"]`) ||
          document.querySelector(`[data-comment-id="${cid}"]`)
        : document.querySelector(`[data-comment-id="${cid}"]`);
      if (targetEl instanceof HTMLElement) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      onClearFocusTarget?.();
    }, 180);

    const clearHighlightTimer = window.setTimeout(() => {
      setHighlightedCommentId(null);
      setHighlightedReplyId(null);
    }, 2600);

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearHighlightTimer);
    };
  }, [focusTarget?.postId, focusTarget?.commentId, focusTarget?.replyId, focusTarget?.nonce]);

  const activeCommentsPost = openCommentsPostId
    ? posts.find((p) => String(p.id) === String(openCommentsPostId)) ?? null
    : null;
  const activePostComments = activeCommentsPost
    ? commentsByPost[String(activeCommentsPost.id)] ?? []
    : [];

  const activeLikesModalUsers = likesModalCommentId
    ? likersByCommentId[String(likesModalCommentId)] ?? []
    : [];

  const findCommentOwnerId = (commentId: string): string | null => {
    const cid = String(commentId);
    for (const list of Object.values(commentsByPost)) {
      const found = list.find((c) => String(c.id) === cid);
      if (found) return String(found.user_id);
    }
    return null;
  };

  const handleOpenCommentLikesModal = (commentId: string) => {
    const cid = String(commentId);
    setLikesModalCommentId(cid);
    const ids = likersByCommentId[cid] ?? [];
    if (ids.length > 0) {
      void loadAuthorsMeta(ids);
    }
  };

  const handleToggleRepliesSection = (commentId: string) => {
    const cid = String(commentId);
    setReplyError(null);
    setExpandedRepliesCommentId((prev) => (prev === cid ? null : cid));
    if (repliesByCommentId[cid] === undefined) {
      void loadCommentRepliesForIds([cid]);
    }
  };

  const handleStartReplyToComment = (commentId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const cid = String(commentId);
    setReplyError(null);
    setExpandedRepliesCommentId(cid);
    setReplyingToCommentId((prev) => (prev === cid ? null : cid));
    setReplyDraft("");
    if (currentUser.id) {
      void loadAuthorsMeta([String(currentUser.id)]);
    }
  };

  const handleReplySubmit = async (
    event: FormEvent<HTMLFormElement>,
    postId: string,
    commentId: string
  ) => {
    event.preventDefault();
    setReplyError(null);

    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const pid = String(postId);
    const cid = String(commentId);
    const uid = String(currentUser.id);
    const text = replyDraft.trim();
    if (!text || busyReplyCommentId === cid) return;

    if (containsLink(text)) {
      setReplyError("Não é permitido enviar links nas respostas.");
      return;
    }

    setBusyReplyCommentId(cid);

    try {
      let resolvedName = currentUser.name?.trim() || "";
      let resolvedAvatar = currentUser.avatarUrl?.trim() || "";

      if (!resolvedName || !isValidImageSource(resolvedAvatar)) {
        const { data: profileRow } = await supabase
          .from("profiles")
          .select("full_name, avatar_url")
          .eq("id", uid)
          .maybeSingle();

        if (!resolvedName) {
          resolvedName = String(profileRow?.full_name || "").trim() || "Membro";
        }
        if (!isValidImageSource(resolvedAvatar)) {
          resolvedAvatar = String(profileRow?.avatar_url || "").trim();
        }
      }

      const finalAvatar = resolveAvatarUrl(currentUser.avatarUrl, resolvedAvatar);
      const replyId = generateCommentId();

      const { data, error } = await supabase
        .from("comment_replies")
        .insert({
          id: replyId,
          comment_id: cid,
          post_id: pid,
          user_id: uid,
          author_name: resolvedName,
          author_avatar: finalAvatar,
          content: text,
        })
        .select(
          "id, comment_id, post_id, user_id, author_name, author_avatar, content, created_at"
        )
        .single();

      if (error) {
        setReplyError(error.message || "Não foi possível enviar a resposta.");
        return;
      }

      const created: AtelierCommentReplyItem = data
        ? {
            ...(data as AtelierCommentReplyItem),
            id: String((data as AtelierCommentReplyItem).id),
            comment_id: String((data as AtelierCommentReplyItem).comment_id),
            post_id: String((data as AtelierCommentReplyItem).post_id),
            user_id: String((data as AtelierCommentReplyItem).user_id),
          }
        : {
            id: replyId,
            comment_id: cid,
            post_id: pid,
            user_id: uid,
            author_name: resolvedName,
            author_avatar: finalAvatar,
            content: text,
            created_at: new Date().toISOString(),
          };

      setRepliesByCommentId((prev) => ({
        ...prev,
        [cid]: [...(prev[cid] ?? []), created],
      }));
      setExpandedRepliesCommentId(cid);
      setReplyingToCommentId(null);
      setReplyDraft("");

      const commentOwnerId = findCommentOwnerId(cid);
      if (commentOwnerId) {
        void createCommentNotification({
          recipientUserId: commentOwnerId,
          type: "reply",
          postId: pid,
          commentId: cid,
          replyId: created.id,
          previewText: text,
        });
      }

      await loadAuthorsMeta([uid]);

      if (onProfileXpUpdated && onShowXpToast) {
        await awardXpAndSyncProfile({
          userId: uid,
          currentXp: currentUser.xp ?? 0,
          xpAmount: ATELIER_COMMENT_REPLY_XP,
          reason: "Respondeu um comentário (+1 EXP)",
          onProfileXpUpdated,
          onShowXpToast,
        });
      }
    } finally {
      setBusyReplyCommentId(null);
    }
  };

  const handleDeleteReply = async (commentId: string, replyId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const cid = String(commentId);
    const rid = String(replyId);
    const uid = String(currentUser.id);
    if (busyDeleteReplyId === rid) return;
    setBusyDeleteReplyId(rid);
    setReplyError(null);

    try {
      const { error } = await supabase
        .from("comment_replies")
        .delete()
        .eq("id", rid)
        .eq("user_id", uid);

      if (!error) {
        setRepliesByCommentId((prev) => ({
          ...prev,
          [cid]: (prev[cid] ?? []).filter((item) => String(item.id) !== rid),
        }));

        if (onProfileXpUpdated && onShowXpToast) {
          await awardXpAndSyncProfile({
            userId: uid,
            currentXp: currentUser.xp ?? 0,
            xpAmount: -ATELIER_COMMENT_REPLY_XP,
            reason: "Perdeu EXP por apagar a resposta (-1 EXP)",
            onProfileXpUpdated,
            onShowXpToast,
          });
        }
      }
    } finally {
      setBusyDeleteReplyId(null);
    }
  };

  const handleOpenCommentsModal = (postId: string) => {
    setCommentDraft("");
    setCommentError(null);
    setLikesModalCommentId(null);
    setReplyingToCommentId(null);
    setExpandedRepliesCommentId(null);
    setReplyDraft("");
    setReplyError(null);
    setOpenCommentsPostId(String(postId));
    const postCommentIds = (commentsByPost[String(postId)] ?? []).map((c) =>
      String(c.id)
    );
    if (postCommentIds.length > 0) {
      void Promise.all([
        loadCommentLikesForIds(postCommentIds),
        loadCommentRepliesForIds(postCommentIds),
      ]);
    }
    if (currentUser?.id) {
      void loadAuthorsMeta([String(currentUser.id)]);
    }
  };

  const handleCloseCommentsModal = () => {
    setOpenCommentsPostId(null);
    setLikesModalCommentId(null);
    setReplyingToCommentId(null);
    setExpandedRepliesCommentId(null);
    setReplyDraft("");
    setReplyError(null);
    setCommentDraft("");
    setCommentError(null);
  };

  const handleToggleCommentLike = async (commentId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const cid = String(commentId);
    const uid = String(currentUser.id);
    if (!cid || togglingCommentLikeId === cid) return;

    const currentLikers = likersByCommentId[cid] ?? [];
    const alreadyLiked = currentLikers.includes(uid);

    setTogglingCommentLikeId(cid);
    setLikersByCommentId((prev) => ({
      ...prev,
      [cid]: alreadyLiked
        ? (prev[cid] ?? []).filter((id) => id !== uid)
        : Array.from(new Set([...(prev[cid] ?? []), uid])),
    }));

    try {
      if (alreadyLiked) {
        const { error } = await supabase
          .from("comment_likes")
          .delete()
          .eq("comment_id", cid)
          .eq("user_id", uid);

        if (error) {
          setLikersByCommentId((prev) => ({
            ...prev,
            [cid]: currentLikers,
          }));
        } else if (onProfileXpUpdated && onShowXpToast) {
          await awardXpAndSyncProfile({
            userId: uid,
            currentXp: currentUser.xp ?? 0,
            xpAmount: -ATELIER_COMMENT_LIKE_XP,
            reason: "Perdeu EXP por descurtir o comentário (-3 EXP)",
            onProfileXpUpdated,
            onShowXpToast,
          });
        }
      } else {
        const { error } = await supabase.from("comment_likes").insert({
          comment_id: cid,
          user_id: uid,
        });

        if (error) {
          setLikersByCommentId((prev) => ({
            ...prev,
            [cid]: currentLikers,
          }));
        } else {
          const commentOwnerId = findCommentOwnerId(cid);
          if (commentOwnerId && activeCommentsPost) {
            void createCommentNotification({
              recipientUserId: commentOwnerId,
              type: "like",
              postId: String(activeCommentsPost.id),
              commentId: cid,
            });
          }
          void loadAuthorsMeta([uid]);

          if (onProfileXpUpdated && onShowXpToast) {
            await awardXpAndSyncProfile({
              userId: uid,
              currentXp: currentUser.xp ?? 0,
              xpAmount: ATELIER_COMMENT_LIKE_XP,
              reason: "Curtiu um comentário (+3 EXP)",
              onProfileXpUpdated,
              onShowXpToast,
            });
          }
        }
      }
    } finally {
      setTogglingCommentLikeId(null);
    }
  };

  const handleLikeClick = async (postId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const pid = String(postId);
    const uid = String(currentUser.id);
    if (busyPostId === pid) return;
    setBusyPostId(pid);

    try {
      const currentLikes = likesByPost[pid] ?? [];
      const existing = currentLikes.includes(uid);

      if (existing) {
        const { error: deleteError } = await supabase
          .from("atelier_post_likes")
          .delete()
          .eq("post_id", pid)
          .eq("user_id", uid);

        if (!deleteError) {
          setLikesByPost((prev) => ({
            ...prev,
            [pid]: (prev[pid] ?? []).filter((id) => id !== uid),
          }));

          if (onProfileXpUpdated && onShowXpToast) {
            await awardXpAndSyncProfile({
              userId: uid,
              currentXp: currentUser.xp ?? 0,
              xpAmount: -ATELIER_LIKE_XP,
              reason: "Perdeu EXP por descurtir a foto",
              onProfileXpUpdated,
              onShowXpToast,
            });
          }
        }
      } else {
        const { error: insertError } = await supabase
          .from("atelier_post_likes")
          .insert({
            post_id: pid,
            user_id: uid,
          });

        if (!insertError) {
          setLikesByPost((prev) => ({
            ...prev,
            [pid]: [...(prev[pid] ?? []), uid],
          }));

          if (onProfileXpUpdated && onShowXpToast) {
            await awardXpAndSyncProfile({
              userId: uid,
              currentXp: currentUser.xp ?? 0,
              xpAmount: ATELIER_LIKE_XP,
              reason: "Curtiu uma foto do Atelier",
              onProfileXpUpdated,
              onShowXpToast,
            });
          }
        }
      }
    } finally {
      setBusyPostId(null);
    }
  };

  const handleCommentSubmit = async (
    event: FormEvent<HTMLFormElement>,
    postId: string
  ) => {
    event.preventDefault();
    setCommentError(null);

    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const pid = String(postId);
    const uid = String(currentUser.id);
    const text = commentDraft.trim();
    if (!text || busyPostId === pid) return;

    if (containsLink(text)) {
      setCommentError("Não é permitido enviar links nos comentários.");
      return;
    }

    setBusyPostId(pid);

    try {
      let resolvedName = currentUser.name?.trim() || "";
      let resolvedAvatar = currentUser.avatarUrl?.trim() || "";

      if (!resolvedName || !isValidImageSource(resolvedAvatar)) {
        const { data: profileRow } = await supabase
          .from("profiles")
          .select("full_name, avatar_url")
          .eq("id", uid)
          .maybeSingle();

        if (!resolvedName) {
          resolvedName = String(profileRow?.full_name || "").trim() || "Membro";
        }
        if (!isValidImageSource(resolvedAvatar)) {
          resolvedAvatar = String(profileRow?.avatar_url || "").trim();
        }
      }

      const finalAvatar = resolveAvatarUrl(currentUser.avatarUrl, resolvedAvatar);
      const commentId = generateCommentId();

      const { data, error } = await supabase
        .from("atelier_post_comments")
        .insert({
          id: commentId,
          post_id: pid,
          user_id: uid,
          author_name: resolvedName,
          author_avatar: finalAvatar,
          content: text,
        })
        .select(
          "id, post_id, user_id, author_name, author_avatar, content, created_at"
        )
        .single();

      if (error) {
        setCommentError(
          error.message || "Não foi possível publicar o comentário."
        );
        return;
      }

      const created: AtelierCommentItem = data
        ? {
            ...(data as AtelierCommentItem),
            id: String((data as AtelierCommentItem).id),
            post_id: String((data as AtelierCommentItem).post_id),
            user_id: String((data as AtelierCommentItem).user_id),
          }
        : {
            id: commentId,
            post_id: pid,
            user_id: uid,
            author_name: resolvedName,
            author_avatar: finalAvatar,
            content: text,
            created_at: new Date().toISOString(),
          };

      setCommentsByPost((prev) => ({
        ...prev,
        [pid]: [...(prev[pid] ?? []), created],
      }));
      setLikersByCommentId((prev) => ({
        ...prev,
        [created.id]: prev[created.id] ?? [],
      }));
      setRepliesByCommentId((prev) => ({
        ...prev,
        [created.id]: prev[created.id] ?? [],
      }));
      setCommentDraft("");

      await loadAuthorsMeta([uid]);

      if (onProfileXpUpdated && onShowXpToast) {
        await awardXpAndSyncProfile({
          userId: uid,
          currentXp: currentUser.xp ?? 0,
          xpAmount: ATELIER_COMMENT_XP,
          reason: "Comentou no Atelier (+10 EXP)",
          onProfileXpUpdated,
          onShowXpToast,
        });
      }
    } finally {
      setBusyPostId(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const pid = String(postId);
    const cid = String(commentId);
    const uid = String(currentUser.id);
    if (busyCommentId === cid) return;
    setBusyCommentId(cid);
    setCommentError(null);

    try {
      const { error } = await supabase
        .from("atelier_post_comments")
        .delete()
        .eq("id", cid)
        .eq("user_id", uid);

      if (!error) {
        setCommentsByPost((prev) => ({
          ...prev,
          [pid]: (prev[pid] ?? []).filter((item) => String(item.id) !== cid),
        }));
        setLikersByCommentId((prev) => {
          const next = { ...prev };
          delete next[cid];
          return next;
        });
        setRepliesByCommentId((prev) => {
          const next = { ...prev };
          delete next[cid];
          return next;
        });
        if (likesModalCommentId === cid) {
          setLikesModalCommentId(null);
        }
        if (replyingToCommentId === cid) {
          setReplyingToCommentId(null);
        }
        if (expandedRepliesCommentId === cid) {
          setExpandedRepliesCommentId(null);
        }

        if (onProfileXpUpdated && onShowXpToast) {
          await awardXpAndSyncProfile({
            userId: uid,
            currentXp: currentUser.xp ?? 0,
            xpAmount: -ATELIER_COMMENT_XP,
            reason: "Perdeu EXP por apagar o comentário (-10 EXP)",
            onProfileXpUpdated,
            onShowXpToast,
          });
        }
      }
    } finally {
      setBusyCommentId(null);
    }
  };

  const handleRequestFullscreen = () => {
    const target =
      (document.getElementById("atelier-vimeo-fullscreen-frame") as HTMLElement | null) ||
      (document.querySelector(".lightbox-stage .lightbox-media") as HTMLElement | null) ||
      (document.querySelector(".lightbox-overlay") as HTMLElement | null);
    if (!target) return;

    const anyEl = target as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
      msRequestFullscreen?: () => Promise<void> | void;
    };

    if (target.requestFullscreen) {
      void target.requestFullscreen().catch(() => {});
    } else if (anyEl.webkitRequestFullscreen) {
      void anyEl.webkitRequestFullscreen();
    } else if (anyEl.msRequestFullscreen) {
      void anyEl.msRequestFullscreen();
    }
  };

  const currentLightboxItem = lightbox
    ? lightbox.items[lightbox.index] ?? null
    : null;

  return (
    <div className="atelier-feed">
      {posts.map((post) => {
        const pid = String(post.id);
        const postLikes = likesByPost[pid] ?? [];
        const isLiked = currentUser
          ? postLikes.includes(String(currentUser.id))
          : false;
        const postComments = commentsByPost[pid] ?? [];
        const authorNameKey = String(post.author || "").trim().toLowerCase();
        const resolvedAuthorId =
          extractPostAuthorId(post) ||
          (authorNameKey ? authorIdByName[authorNameKey] : null) ||
          (currentUser &&
          authorNameKey &&
          String(currentUser.name || "").trim().toLowerCase() === authorNameKey
            ? String(currentUser.id)
            : null) ||
          (authorNameKey ? `name:${encodeURIComponent(authorNameKey)}` : null);

        const isPostAuthorAdmin = isAdminAccount({
          userId: resolvedAuthorId,
          email:
            currentUser && String(currentUser.id) === String(resolvedAuthorId)
              ? currentUser.email
              : null,
        });

        const postMediaItems = post.media as AtelierMediaItem[];

        return (
          <article
            key={pid}
            id={`atelier-post-${pid}`}
            data-post-id={pid}
            className={
              isPostAuthorAdmin
                ? "atelier-post-card admin-post-card"
                : "atelier-post-card"
            }
          >
            <header className="atelier-post-header">
              <div>
                <h3>{post.title}</h3>
                <span className="atelier-post-meta">
                  {onOpenUserProfile && resolvedAuthorId ? (
                    <button
                      type="button"
                      className="comment-author-btn"
                      onClick={() => onOpenUserProfile(resolvedAuthorId)}
                    >
                      {post.author}
                    </button>
                  ) : (
                    <span>{post.author}</span>
                  )}
                  {isPostAuthorAdmin && <AdminBadge compact />} •{" "}
                  {post.publishedAt}
                </span>
              </div>
            </header>

            <p className="atelier-post-description">{post.description}</p>

            {postMediaItems.length > 0 && (
              <div className="atelier-post-media-grid">
                {postMediaItems.map((media, mediaIdx) => {
                  const thumbUrl =
                    vimeoThumbnails[`${pid}:${String(media.id)}`] ||
                    media.poster;

                  return (
                    <figure key={media.id} className="atelier-post-media-item">
                      {media.type === "vimeo" ? (
                        <button
                          type="button"
                          className="atelier-media-slot atelier-vimeo-preview-btn"
                          aria-label={`Assistir vídeo Vimeo ${
                            media.alt || post.title
                          }`}
                          onClick={() =>
                            setLightbox({
                              postTitle: post.title,
                              items: postMediaItems,
                              index: mediaIdx,
                            })
                          }
                          style={{
                            width: "100%",
                            aspectRatio: "16 / 9",
                            display: "block",
                            position: "relative",
                            padding: 0,
                            border: 0,
                            borderRadius: "12px",
                            overflow: "hidden",
                            cursor: "pointer",
                          }}
                        >
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={media.alt || post.title}
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                display: "block",
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: "100%",
                                height: "100%",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                background: "#111827",
                                color: "#fff",
                                fontSize: "1rem",
                                fontWeight: 600,
                              }}
                            >
                              ▶ Assistir vídeo no Vimeo
                            </div>
                          )}
                          <span
                            className="atelier-media-expand"
                            aria-hidden="true"
                          >
                            ⤢
                          </span>
                        </button>
                      ) : media.type === "video" ? (
                        <div className="atelier-media-slot">
                          <video src={media.src} controls playsInline />
                          <button
                            type="button"
                            className="atelier-media-expand"
                            aria-label={`Ampliar vídeo ${
                              media.alt || post.title
                            }`}
                            onClick={() =>
                              setLightbox({
                                postTitle: post.title,
                                items: postMediaItems,
                                index: mediaIdx,
                              })
                            }
                          >
                            ⤢
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="atelier-media-slot"
                          aria-label={`Ampliar foto ${
                            media.alt || post.title
                          }`}
                          onClick={() =>
                            setLightbox({
                              postTitle: post.title,
                              items: postMediaItems,
                              index: mediaIdx,
                            })
                          }
                        >
                          <img
                            src={media.src}
                            alt={media.alt}
                            className="atelier-media-thumb"
                            loading="lazy"
                          />
                          <span
                            className="atelier-media-expand"
                            aria-hidden="true"
                          >
                            ⤢
                          </span>
                        </button>
                      )}
                      {media.alt && <figcaption>{media.alt}</figcaption>}
                    </figure>
                  );
                })}
              </div>
            )}

            <div className="art-social-row">
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <button
                  type="button"
                  className={`art-like-btn ${isLiked ? "liked" : ""}`}
                  disabled={busyPostId === pid}
                  onClick={() => handleLikeClick(pid)}
                  aria-label={
                    isLiked
                      ? `Descurtir ${post.title}`
                      : `Curtir ${post.title}`
                  }
                  title={isLiked ? "Remover curtida" : "Curtir"}
                >
                  <span className="art-like-heart">{isLiked ? "♥" : "♡"}</span>
                </button>

                <button
                  type="button"
                  className="art-comment-btn"
                  onClick={() => onOpenPostLikes?.(pid, post.title)}
                  aria-label={`Ver quem curtiu ${post.title} (${postLikes.length})`}
                  title="Ver quem curtiu"
                >
                  <span className="art-social-count">{postLikes.length}</span>
                </button>
              </div>

              <button
                type="button"
                className="art-comment-btn"
                onClick={() => handleOpenCommentsModal(pid)}
                aria-label={`Comentários (${postComments.length})`}
                title="Comentários"
              >
                <CommentBubbleIconSvg />
                <span className="art-social-count">{postComments.length}</span>
              </button>
            </div>
          </article>
        );
      })}

      {lightbox && currentLightboxItem && (
        <div
          className="lightbox-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={currentLightboxItem.alt || lightbox.postTitle}
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            className="lightbox-fullscreen"
            aria-label="Tela cheia"
            title="Tela cheia"
            style={{
              position: "fixed",
              top: "16px",
              right: "64px",
              zIndex: 1300,
              background: "rgba(17, 24, 39, 0.85)",
              color: "#fff",
              border: "1px solid rgba(255,255,255,0.25)",
              borderRadius: "999px",
              padding: "8px 12px",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
            onClick={(event) => {
              event.stopPropagation();
              handleRequestFullscreen();
            }}
          >
            ⛶ Tela cheia
          </button>

          <button
            type="button"
            className="lightbox-close"
            aria-label="Fechar visualização ampliada"
            onClick={() => setLightbox(null)}
          >
            ✕
          </button>

          {lightbox.items.length > 1 && (
            <button
              type="button"
              className="lightbox-nav lightbox-prev"
              aria-label="Mídia anterior"
              onClick={(event) => {
                event.stopPropagation();
                setLightbox((prev) =>
                  prev
                    ? {
                        ...prev,
                        index:
                          (prev.index - 1 + prev.items.length) %
                          prev.items.length,
                      }
                    : null
                );
              }}
            >
              ‹
            </button>
          )}

          <div
            className="lightbox-stage"
            onClick={(event) => event.stopPropagation()}
          >
            {currentLightboxItem.type === "vimeo" ? (
              getVimeoEmbedUrl(currentLightboxItem.src, {
                hash: currentLightboxItem.hash,
                autoplay: true,
              }) ? (
                <iframe
                  id="atelier-vimeo-fullscreen-frame"
                  src={
                    getVimeoEmbedUrl(currentLightboxItem.src, {
                      hash: currentLightboxItem.hash,
                      autoplay: true,
                    })!
                  }
                  title={currentLightboxItem.alt || lightbox.postTitle}
                  className="lightbox-media"
                  style={{
                    width: "min(96vw, 960px)",
                    height: "min(84vh, 780px)",
                    maxWidth: "100%",
                    maxHeight: "86vh",
                    border: 0,
                    borderRadius: "12px",
                  }}
                  allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media"
                  allowFullScreen
                />
              ) : (
                <div className="lightbox-media" style={{ padding: 24, color: "#fff" }}>
                  Link do Vimeo inválido: {currentLightboxItem.src}
                </div>
              )
            ) : currentLightboxItem.type === "video" ? (
              <video
                src={currentLightboxItem.src}
                className="lightbox-media"
                controls
                autoPlay
                playsInline
              />
            ) : (
              <img
                src={currentLightboxItem.src}
                alt={currentLightboxItem.alt || lightbox.postTitle}
                className="lightbox-media"
              />
            )}
          </div>

          {lightbox.items.length > 1 && (
            <button
              type="button"
              className="lightbox-nav lightbox-next"
              aria-label="Próxima mídia"
              onClick={(event) => {
                event.stopPropagation();
                setLightbox((prev) =>
                  prev
                    ? { ...prev, index: (prev.index + 1) % prev.items.length }
                    : null
                );
              }}
            >
              ›
            </button>
          )}

          {lightbox.items.length > 1 && (
            <div className="lightbox-counter">
              {lightbox.index + 1} / {lightbox.items.length}
            </div>
          )}
        </div>
      )}

      {activeCommentsPost && (
        <div
          className="shop-modal-backdrop"
          onClick={handleCloseCommentsModal}
        >
          <div
            className="shop-modal-card art-comments-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="shop-modal-header">
              <h2>Comentários — {activeCommentsPost.title}</h2>
              <button
                type="button"
                className="shop-modal-close"
                aria-label="Fechar comentários"
                onClick={handleCloseCommentsModal}
              >
                ✕
              </button>
            </header>

            <div
              className="post-comments-modern"
              onErrorCapture={(e) => {
                const target = e.target as HTMLImageElement | null;
                if (target && target.tagName === "IMG") {
                  const commentEl = target.closest("[data-comment-id]") as
                    | HTMLElement
                    | null;
                  const cId = commentEl?.dataset.commentId;
                  if (cId && !brokenAvatarIds[cId]) {
                    setBrokenAvatarIds((prev) => ({ ...prev, [cId]: true }));
                    target.src = DEFAULT_USER_AVATAR;
                  }
                }
              }}
            >
              <div className="art-comments-list">
                {activePostComments.length === 0 ? (
                  <div className="art-comments-empty">
                    Ainda não há comentários nesta obra. Seja o primeiro a
                    compartilhar sua impressão!
                  </div>
                ) : (
                  activePostComments.map((comment) => {
                    const cid = String(comment.id);
                    const uid = String(comment.user_id);
                    const isCurrentUserComment =
                      Boolean(currentUser?.id) &&
                      uid === String(currentUser?.id);
                    const profileMeta = authorsById[uid];
                    const isCommentAuthorAdmin = isAdminAccount({
                      userId: uid,
                      email: isCurrentUserComment ? currentUser?.email : null,
                    });

                    const displayName =
                      (isCurrentUserComment ? currentUser?.name : null) ||
                      profileMeta?.fullName ||
                      comment.author_name ||
                      "Membro";

                    const displayAvatar = brokenAvatarIds[cid]
                      ? DEFAULT_USER_AVATAR
                      : isCurrentUserComment &&
                        isValidImageSource(currentUser?.avatarUrl)
                        ? resolveAvatarUrl(
                            currentUser?.avatarUrl,
                            profileMeta?.avatarUrl,
                            comment.author_avatar
                          )
                        : resolveAvatarUrl(
                            profileMeta?.avatarUrl,
                            comment.author_avatar
                          );

                    const displayLevel = profileMeta?.level ?? 0;
                    const formattedDateTime = formatFullDateAndTime(
                      comment.created_at
                    );
                    const badge = getActiveBadgeForUser(uid, displayLevel);
                    const commentLikers = likersByCommentId[cid] ?? [];
                    const isCommentLiked = currentUser
                      ? commentLikers.includes(String(currentUser.id))
                      : false;
                    const commentLikeCount = commentLikers.length;
                    const commentReplies = repliesByCommentId[cid] ?? [];
                    const commentReplyCount = commentReplies.length;
                    const isRepliesExpanded = expandedRepliesCommentId === cid;
                    const isReplyingHere = replyingToCommentId === cid;
                    const isCommentHighlighted = highlightedCommentId === cid;

                    return (
                      <div
                        key={cid}
                        data-comment-id={cid}
                        className={
                          isCommentAuthorAdmin
                            ? "art-comment-item admin-comment-item"
                            : "art-comment-item"
                        }
                        style={
                          isCommentHighlighted
                            ? {
                                backgroundColor: "rgba(251, 191, 36, 0.16)",
                                borderRadius: "10px",
                              }
                            : undefined
                        }
                      >
                        <AvatarWithFrame
                          src={displayAvatar}
                          name={displayName}
                          level={displayLevel}
                          size="sm"
                          onClick={
                            onOpenUserProfile
                              ? () => onOpenUserProfile(uid)
                              : undefined
                          }
                        />

                        <div className="art-comment-body">
                          <div className="art-comment-meta">
                            <div className="comment-author-row">
                              <button
                                type="button"
                                className="comment-author-btn"
                                onClick={() => onOpenUserProfile?.(uid)}
                              >
                                {displayName}
                              </button>

                              {isCommentAuthorAdmin && <AdminBadge compact />}

                              {badge && (
                                <span
                                  title={`${badge.title} (Nível ${badge.levelRequired})`}
                                  className="comment-badge-pill"
                                  style={{
                                    backgroundColor: badge.bgTint,
                                    color: badge.accentColor,
                                  }}
                                >
                                  <BadgeIcon badgeId={badge.id} size={13} />
                                  <span>{badge.title}</span>
                                </span>
                              )}
                            </div>

                            {formattedDateTime && (
                              <span>{formattedDateTime}</span>
                            )}
                          </div>

                          <p className="art-comment-text">{comment.content}</p>

                          <div
                            className="comment-actions-row"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "10px",
                              flexWrap: "wrap",
                            }}
                          >
                            <div
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                              }}
                            >
                              <button
                                type="button"
                                disabled={togglingCommentLikeId === cid}
                                onClick={() => void handleToggleCommentLike(cid)}
                                aria-pressed={isCommentLiked}
                                aria-label={
                                  isCommentLiked
                                    ? "Descurtir comentário"
                                    : "Curtir comentário"
                                }
                                title={
                                  isCommentLiked ? "Remover curtida" : "Curtir"
                                }
                                style={{
                                  background: "transparent",
                                  border: "none",
                                  padding: "2px 4px",
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  color: isCommentLiked ? "#e11d48" : "inherit",
                                  fontSize: "0.95rem",
                                  lineHeight: 1,
                                }}
                              >
                                <span aria-hidden="true">
                                  {isCommentLiked ? "♥" : "♡"}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenCommentLikesModal(cid)}
                                aria-label={`Ver quem curtiu o comentário (${commentLikeCount})`}
                                title="Ver quem curtiu"
                                style={{
                                  background: "transparent",
                                  border: "none",
                                  padding: "2px 4px",
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  fontSize: "0.85rem",
                                  fontWeight: 600,
                                  color: "inherit",
                                  lineHeight: 1,
                                }}
                              >
                                <span>{commentLikeCount}</span>
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleToggleRepliesSection(cid)}
                              aria-label={`Ver respostas do comentário (${commentReplyCount})`}
                              title="Ver respostas"
                              style={{
                                background: "transparent",
                                border: "none",
                                padding: "2px 4px",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "5px",
                                fontSize: "0.85rem",
                                fontWeight: 600,
                                color: "inherit",
                                lineHeight: 1,
                              }}
                            >
                              <CommentBubbleIconSvg />
                              <span>{commentReplyCount}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleStartReplyToComment(cid)}
                              style={{
                                background: "transparent",
                                border: "none",
                                padding: "2px 4px",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                fontSize: "0.8rem",
                                fontWeight: 600,
                                color: "inherit",
                                opacity: 0.85,
                                lineHeight: 1,
                              }}
                            >
                              Responder
                            </button>
                          </div>

                          {(isRepliesExpanded || isReplyingHere) && (
                            <div
                              style={{
                                marginTop: "8px",
                                paddingLeft: "10px",
                                borderLeft:
                                  "2px solid rgba(148, 163, 184, 0.35)",
                                display: "flex",
                                flexDirection: "column",
                                gap: "8px",
                              }}
                            >
                              {commentReplies.map((reply) => {
                                const rid = String(reply.id);
                                const rUid = String(reply.user_id);
                                const isCurrentUserReply =
                                  Boolean(currentUser?.id) &&
                                  rUid === String(currentUser?.id);
                                const rMeta = authorsById[rUid];
                                const isReplyAuthorAdmin = isAdminAccount({
                                  userId: rUid,
                                  email: isCurrentUserReply
                                    ? currentUser?.email
                                    : null,
                                });
                                const rName =
                                  (isCurrentUserReply
                                    ? currentUser?.name
                                    : null) ||
                                  rMeta?.fullName ||
                                  reply.author_name ||
                                  "Membro";
                                const rAvatar = isCurrentUserReply
                                  ? resolveAvatarUrl(
                                      currentUser?.avatarUrl,
                                      rMeta?.avatarUrl,
                                      reply.author_avatar
                                    )
                                  : resolveAvatarUrl(
                                      rMeta?.avatarUrl,
                                      reply.author_avatar
                                    );
                                const rLevel = rMeta?.level ?? 0;
                                const rTime = formatFullDateAndTime(
                                  reply.created_at
                                );
                                const isReplyHighlighted =
                                  highlightedReplyId === rid;

                                return (
                                  <div
                                    key={rid}
                                    data-reply-id={rid}
                                    className="art-comment-item"
                                    style={{
                                      padding: "6px",
                                      alignItems: "flex-start",
                                      backgroundColor: isReplyHighlighted
                                        ? "rgba(251, 191, 36, 0.22)"
                                        : undefined,
                                      borderRadius: isReplyHighlighted
                                        ? "8px"
                                        : undefined,
                                    }}
                                  >
                                    <AvatarWithFrame
                                      src={rAvatar}
                                      name={rName}
                                      level={rLevel}
                                      size="sm"
                                      onClick={
                                        onOpenUserProfile
                                          ? () => onOpenUserProfile(rUid)
                                          : undefined
                                      }
                                    />

                                    <div className="art-comment-body">
                                      <div className="art-comment-meta">
                                        <div className="comment-author-row">
                                          <button
                                            type="button"
                                            className="comment-author-btn"
                                            onClick={() =>
                                              onOpenUserProfile?.(rUid)
                                            }
                                          >
                                            {rName}
                                          </button>
                                          {isReplyAuthorAdmin && (
                                            <AdminBadge compact />
                                          )}
                                        </div>
                                        {rTime && <span>{rTime}</span>}
                                      </div>

                                      <p className="art-comment-text">
                                        {reply.content}
                                      </p>
                                    </div>

                                    {isCurrentUserReply && (
                                      <button
                                        type="button"
                                        className="art-comment-delete-btn"
                                        disabled={busyDeleteReplyId === rid}
                                        onClick={() =>
                                          void handleDeleteReply(cid, rid)
                                        }
                                      >
                                        {busyDeleteReplyId === rid
                                          ? "Excluindo..."
                                          : "Excluir"}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}

                              {isReplyingHere && currentUser && (
                                <form
                                  className="comment-composer-form"
                                  style={{ marginTop: "2px" }}
                                  onSubmit={(event) =>
                                    void handleReplySubmit(
                                      event,
                                      String(activeCommentsPost.id),
                                      cid
                                    )
                                  }
                                >
                                  <input
                                    type="text"
                                    className="comment-composer-input"
                                    placeholder={`Responder a ${displayName}...`}
                                    value={replyDraft}
                                    maxLength={500}
                                    disabled={busyReplyCommentId === cid}
                                    onChange={(event) => {
                                      setReplyDraft(event.target.value);
                                      if (replyError) setReplyError(null);
                                    }}
                                  />
                                  <button
                                    type="submit"
                                    className="comment-composer-submit"
                                    disabled={
                                      busyReplyCommentId === cid ||
                                      !replyDraft.trim()
                                    }
                                  >
                                    {busyReplyCommentId === cid
                                      ? "Enviando..."
                                      : "Responder"}
                                  </button>
                                </form>
                              )}

                              {replyError && (
                                <div className="form-feedback form-feedback-error">
                                  {replyError}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {isCurrentUserComment && (
                          <button
                            type="button"
                            className="art-comment-delete-btn"
                            disabled={busyCommentId === cid}
                            onClick={() =>
                              handleDeleteComment(
                                String(activeCommentsPost.id),
                                cid
                              )
                            }
                          >
                            {busyCommentId === cid ? "Excluindo..." : "Excluir"}
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {commentError && (
                <div className="form-feedback form-feedback-error">
                  {commentError}
                </div>
              )}

              {currentUser ? (
                <form
                  className="comment-composer-form"
                  onSubmit={(event) =>
                    handleCommentSubmit(event, String(activeCommentsPost.id))
                  }
                >
                  <input
                    type="text"
                    className="comment-composer-input"
                    placeholder="Escreva um comentário..."
                    value={commentDraft}
                    maxLength={500}
                    disabled={busyPostId === String(activeCommentsPost.id)}
                    onChange={(event) => {
                      setCommentDraft(event.target.value);
                      if (commentError) setCommentError(null);
                    }}
                  />
                  <button
                    type="submit"
                    className="comment-composer-submit"
                    disabled={
                      busyPostId === String(activeCommentsPost.id) ||
                      !commentDraft.trim()
                    }
                  >
                    {busyPostId === String(activeCommentsPost.id)
                      ? "Enviando..."
                      : "Comentar"}
                  </button>
                </form>
              ) : (
                <div className="art-comment-login-prompt">
                  <span>Faça login para comentar e ganhar EXP.</span>
                  <button
                    type="button"
                    className="switch-to-register-btn"
                    onClick={onRequireAuth}
                  >
                    Entrar para comentar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {likesModalCommentId && (
        <div
          className="shop-modal-backdrop"
          style={{ zIndex: 1200 }}
          onClick={() => setLikesModalCommentId(null)}
        >
          <div
            className="shop-modal-card"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="shop-modal-header">
              <h2>Quem curtiu ({activeLikesModalUsers.length})</h2>
              <button
                type="button"
                className="shop-modal-close"
                aria-label="Fechar quem curtiu"
                onClick={() => setLikesModalCommentId(null)}
              >
                ✕
              </button>
            </header>

            <div className="art-comments-list">
              {activeLikesModalUsers.length === 0 ? (
                <div className="art-comments-empty">
                  Nenhuma curtida neste comentário ainda.
                </div>
              ) : (
                activeLikesModalUsers.map((likerId) => {
                  const meta = authorsById[likerId];
                  const isMe =
                    Boolean(currentUser?.id) &&
                    String(currentUser?.id) === likerId;
                  const likerName =
                    (isMe ? currentUser?.name : null) ||
                    meta?.fullName ||
                    "Membro";
                  const likerAvatar = isMe
                    ? resolveAvatarUrl(currentUser?.avatarUrl, meta?.avatarUrl)
                    : resolveAvatarUrl(meta?.avatarUrl);
                  const likerLevel = meta?.level ?? 0;

                  return (
                    <div key={likerId} className="art-comment-item">
                      <AvatarWithFrame
                        src={likerAvatar}
                        name={likerName}
                        level={likerLevel}
                        size="sm"
                        onClick={
                          onOpenUserProfile
                            ? () => {
                                setLikesModalCommentId(null);
                                onOpenUserProfile(likerId);
                              }
                            : undefined
                        }
                      />

                      <div className="art-comment-body">
                        <div className="comment-author-row">
                          {onOpenUserProfile ? (
                            <button
                              type="button"
                              className="comment-author-btn"
                              onClick={() => {
                                setLikesModalCommentId(null);
                                onOpenUserProfile(likerId);
                              }}
                            >
                              {likerName}
                            </button>
                          ) : (
                            <span>{likerName}</span>
                          )}
                          {isAdminAccount({
                            userId: likerId,
                            email: isMe ? currentUser?.email : null,
                          }) && <AdminBadge compact />}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AtelierFeed;
