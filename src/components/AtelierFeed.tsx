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
  // Cole aqui o seu UUID do Supabase Auth / profiles.id, ex.:
  // "11111111-1111-1111-1111-111111111111",
  "usr_1798133597018_e8yxz",
]);

export const ADMIN_EMAILS = new Set<string>([
  // Cole aqui o seu e-mail de administrador em minúsculas, ex.:
  // "seu-email@dominio.com",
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

interface AtelierCommentItem {
  id: string;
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

interface AtelierLightboxState {
  postTitle: string;
  items: AtelierPost["media"];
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
}

const ATELIER_LIKE_XP = 50;
const ATELIER_COMMENT_XP = 10;

const LINK_REGEX =
  /(?:https?:\/\/|www\.)\S+|\b(?:[a-z0-9-]+\.)+(?:com|com\.br|net|org|io|co|me|gg|tv|app|dev|xyz|link|ly|be|gl|site|store|shop|online|info|biz|br)(?:\/[^\s]*)?/i;

function containsLink(text: string): boolean {
  const normalized = (text || "").trim();
  if (!normalized) return false;
  return LINK_REGEX.test(normalized);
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
}: AtelierFeedProps) {
  const [likesByPost, setLikesByPost] = useState<Record<string, string[]>>({});
  const [commentsByPost, setCommentsByPost] = useState<
    Record<string, AtelierCommentItem[]>
  >({});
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
  const [commentDraft, setCommentDraft] = useState("");
  const [commentError, setCommentError] = useState<string | null>(null);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [busyCommentId, setBusyCommentId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<AtelierLightboxState | null>(null);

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

  const activeCommentsPost = openCommentsPostId
    ? posts.find((p) => String(p.id) === String(openCommentsPostId)) ?? null
    : null;
  const activePostComments = activeCommentsPost
    ? commentsByPost[String(activeCommentsPost.id)] ?? []
    : [];

  const handleOpenCommentsModal = (postId: string) => {
    setCommentDraft("");
    setCommentError(null);
    setOpenCommentsPostId(String(postId));
    if (currentUser?.id) {
      void loadAuthorsMeta([String(currentUser.id)]);
    }
  };

  const handleCloseCommentsModal = () => {
    setOpenCommentsPostId(null);
    setCommentDraft("");
    setCommentError(null);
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

        return (
          <article
            key={pid}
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

            {post.media.length > 0 && (
              <div className="atelier-post-media-grid">
                {post.media.map((media, mediaIdx) => (
                  <figure key={media.id} className="atelier-post-media-item">
                    {media.type === "video" ? (
                      <div className="atelier-media-slot">
                        <video src={media.src} controls playsInline />
                        <button
                          type="button"
                          className="atelier-media-expand"
                          aria-label={`Ampliar vídeo ${media.alt || post.title}`}
                          onClick={() =>
                            setLightbox({
                              postTitle: post.title,
                              items: post.media,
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
                        aria-label={`Ampliar foto ${media.alt || post.title}`}
                        onClick={() =>
                          setLightbox({
                            postTitle: post.title,
                            items: post.media,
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
                        <span className="atelier-media-expand" aria-hidden="true">
                          ⤢
                        </span>
                      </button>
                    )}
                    {media.alt && <figcaption>{media.alt}</figcaption>}
                  </figure>
                ))}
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
            {currentLightboxItem.type === "video" ? (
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

                    return (
                      <div
                        key={cid}
                        data-comment-id={cid}
                        className={
                          isCommentAuthorAdmin
                            ? "art-comment-item admin-comment-item"
                            : "art-comment-item"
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
    </div>
  );
}

export default AtelierFeed;
