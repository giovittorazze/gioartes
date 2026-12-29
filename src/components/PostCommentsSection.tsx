import React, { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { calculateLevelFromXp } from "../lib/levelSystem";
import { grantXpForAction, type AwardXpFeedback } from "../services/levelService";
import { DEFAULT_USER_AVATAR } from "../services/database";
import { AvatarWithFrame } from "./AvatarWithFrame";
import { BadgeIcon } from "./BadgeIcon";
import { getActiveBadgeForUser } from "../pages/VisitedUserProfilePage";

interface CommentRow {
  id: string;
  art_id: number;
  user_id: string;
  author_name: string;
  author_avatar: string;
  content: string;
  created_at: string;
}

interface AuthorProfileMeta {
  fullName: string;
  avatarUrl: string | null;
  level: number;
}

interface PostCommentsSectionProps {
  postId: string | number;
  currentUserId: string | null;
  currentUserName?: string | null;
  currentUserAvatar?: string | null;
  onOpenUserProfile?: (userId: string) => void;
  onXpFeedback?: (feedback: AwardXpFeedback) => void;
  onCommentsCountChange?: (count: number) => void;
}

const LINK_REGEX =
  /(?:https?:\/\/|www\.)\S+|\b(?:[a-z0-9-]+\.)+(?:com|com\.br|net|org|io|co|me|gg|tv|app|dev|xyz|link|ly|be|gl|site|store|shop|online|info|biz|br)(?:\/[^\s]*)?/i;

function containsLink(text: string): boolean {
  const normalized = (text || "").trim();
  if (!normalized) return false;
  return LINK_REGEX.test(normalized);
}

function createCommentId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `comment_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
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

function formatCommentTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function fetchArtCommentCounts(
  artIds: Array<string | number>
): Promise<Record<string, number>> {
  const numericIds = Array.from(
    new Set(
      artIds
        .map((id) => Number(id))
        .filter((id) => Number.isFinite(id) && id > 0)
    )
  );

  if (numericIds.length === 0) return {};

  const { data, error } = await supabase
    .from("art_comments")
    .select("art_id")
    .in("art_id", numericIds);

  if (error || !Array.isArray(data)) return {};

  const counts: Record<string, number> = {};
  for (const row of data) {
    const key = String(row.art_id);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

export const PostCommentsSection: React.FC<PostCommentsSectionProps> = ({
  postId,
  currentUserId,
  currentUserName = null,
  currentUserAvatar = null,
  onOpenUserProfile,
  onXpFeedback,
  onCommentsCountChange,
}) => {
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [authorsById, setAuthorsById] = useState<
    Record<string, AuthorProfileMeta>
  >({});
  const [likeCountsByCommentId, setLikeCountsByCommentId] = useState<
    Record<string, number>
  >({});
  const [likedCommentIds, setLikedCommentIds] = useState<string[]>([]);
  const [togglingLikeId, setTogglingLikeId] = useState<string | null>(null);
  const [newComment, setNewComment] = useState("");
  const [commentError, setCommentError] = useState<string | null>(null);
  const [brokenAvatarIds, setBrokenAvatarIds] = useState<Record<string, boolean>>(
    {}
  );
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const numericArtId = Number(postId);

  const syncCount = (nextList: CommentRow[]) => {
    onCommentsCountChange?.(nextList.length);
  };

  const loadCommentLikes = async (commentIds: string[]) => {
    if (commentIds.length === 0) {
      setLikeCountsByCommentId({});
      setLikedCommentIds([]);
      return;
    }

    const { data, error } = await supabase
      .from("comment_likes")
      .select("comment_id, user_id")
      .in("comment_id", commentIds);

    if (error || !Array.isArray(data)) {
      return;
    }

    const nextCounts: Record<string, number> = {};
    const nextLiked = new Set<string>();

    for (const row of data) {
      const cId = String(row.comment_id);
      nextCounts[cId] = (nextCounts[cId] ?? 0) + 1;
      if (currentUserId && String(row.user_id) === String(currentUserId)) {
        nextLiked.add(cId);
      }
    }

    setLikeCountsByCommentId(nextCounts);
    setLikedCommentIds(Array.from(nextLiked));
  };

  const loadCommentsAndProfiles = async () => {
    setLoading(true);
    try {
      const { data: rows, error } = await supabase
        .from("art_comments")
        .select(
          "id, art_id, user_id, author_name, author_avatar, content, created_at"
        )
        .eq("art_id", numericArtId)
        .order("created_at", { ascending: true });

      if (error) {
        return;
      }

      const list: CommentRow[] = Array.isArray(rows) ? rows : [];
      setComments(list);
      syncCount(list);

      await loadCommentLikes(list.map((c) => String(c.id)));

      const uniqueIds = Array.from(
        new Set(list.map((c) => String(c.user_id)).filter(Boolean))
      );

      if (uniqueIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name, avatar_url, xp, level")
          .in("id", uniqueIds);

        const nextMap: Record<string, AuthorProfileMeta> = {};
        if (Array.isArray(profiles)) {
          for (const p of profiles) {
            const xpVal = Number(p.xp ?? 0);
            const lvlVal = Number(p.level ?? calculateLevelFromXp(xpVal));
            nextMap[String(p.id)] = {
              fullName: String(p.full_name || "Membro"),
              avatarUrl: p.avatar_url || null,
              level: lvlVal,
            };
          }
        }
        setAuthorsById(nextMap);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCommentsAndProfiles();
  }, [postId, currentUserId]);

  useEffect(() => {
    if (currentUserAvatar && isValidImageSource(currentUserAvatar)) {
      setBrokenAvatarIds({});
    }
  }, [currentUserAvatar]);

  const handleToggleCommentLike = async (commentId: string) => {
    if (!currentUserId || !commentId || togglingLikeId === commentId) return;

    const alreadyLiked = likedCommentIds.includes(commentId);
    const prevCount = likeCountsByCommentId[commentId] ?? 0;

    setTogglingLikeId(commentId);
    setLikedCommentIds((prev) =>
      alreadyLiked ? prev.filter((id) => id !== commentId) : [...prev, commentId]
    );
    setLikeCountsByCommentId((prev) => ({
      ...prev,
      [commentId]: Math.max(0, prevCount + (alreadyLiked ? -1 : 1)),
    }));

    try {
      if (alreadyLiked) {
        const { error } = await supabase
          .from("comment_likes")
          .delete()
          .eq("comment_id", commentId)
          .eq("user_id", String(currentUserId));

        if (error) {
          setLikedCommentIds((prev) => [...prev, commentId]);
          setLikeCountsByCommentId((prev) => ({
            ...prev,
            [commentId]: prevCount,
          }));
        }
      } else {
        const { error } = await supabase
          .from("comment_likes")
          .insert({
            comment_id: commentId,
            user_id: String(currentUserId),
          });

        if (error) {
          setLikedCommentIds((prev) => prev.filter((id) => id !== commentId));
          setLikeCountsByCommentId((prev) => ({
            ...prev,
            [commentId]: prevCount,
          }));
        } else {
          const xpRes = await grantXpForAction(
            String(currentUserId),
            "like_comment",
            commentId
          );
          if (xpRes && onXpFeedback) {
            onXpFeedback(xpRes);
          }
        }
      }
    } finally {
      setTogglingLikeId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !newComment.trim() || submitting) return;

    const text = newComment.trim();
    if (containsLink(text)) {
      setCommentError("Não é permitido enviar links nos comentários.");
      return;
    }

    setCommentError(null);
    setSubmitting(true);
    try {
      const commentId = createCommentId();

      let resolvedName = currentUserName?.trim() || "";
      let resolvedAvatar = currentUserAvatar?.trim() || "";

      if (!resolvedName || !isValidImageSource(resolvedAvatar)) {
        const { data: currentProfile } = await supabase
          .from("profiles")
          .select("full_name, avatar_url")
          .eq("id", currentUserId)
          .maybeSingle();

        if (!resolvedName) {
          resolvedName =
            String(currentProfile?.full_name || "").trim() || "Membro";
        }
        if (!isValidImageSource(resolvedAvatar)) {
          resolvedAvatar = String(currentProfile?.avatar_url || "").trim();
        }
      }

      const finalAvatar = resolveAvatarUrl(currentUserAvatar, resolvedAvatar);

      const payload: CommentRow = {
        id: commentId,
        art_id: numericArtId,
        user_id: String(currentUserId),
        author_name: resolvedName,
        author_avatar: finalAvatar,
        content: text,
        created_at: new Date().toISOString(),
      };

      const { data: inserted, error } = await supabase
        .from("art_comments")
        .insert(payload)
        .select(
          "id, art_id, user_id, author_name, author_avatar, content, created_at"
        )
        .single();

      if (error) {
        setCommentError("Não foi possível enviar o comentário.");
        return;
      }

      const createdId = String(inserted?.id || commentId);
      const nextList = [...comments, inserted ?? payload];
      setNewComment("");
      setComments(nextList);
      syncCount(nextList);

      const xpRes = await grantXpForAction(
        String(currentUserId),
        "comment_post",
        createdId
      );
      if (xpRes && onXpFeedback) {
        onXpFeedback(xpRes);
      }
      await loadCommentsAndProfiles();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!commentId || deletingId) return;
    setDeletingId(commentId);
    try {
      const { error } = await supabase
        .from("art_comments")
        .delete()
        .eq("id", commentId);

      if (!error) {
        const nextList = comments.filter((item) => item.id !== commentId);
        setComments(nextList);
        syncCount(nextList);

        if (currentUserId) {
          const xpRes = await grantXpForAction(
            String(currentUserId),
            "uncomment_post",
            String(commentId)
          );
          if (xpRes && onXpFeedback) {
            onXpFeedback(xpRes);
          }
          await loadCommentsAndProfiles();
        }
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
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
      {loading ? (
        <div className="art-comments-empty">Carregando comentários...</div>
      ) : comments.length === 0 ? (
        <div className="art-comments-empty">
          Ainda não há comentários nesta obra. Seja o primeiro a compartilhar
          sua impressão!
        </div>
      ) : (
        <div className="art-comments-list">
          {comments.map((comment) => {
            const isCurrentUserComment =
              Boolean(currentUserId) &&
              String(comment.user_id) === String(currentUserId);
            const profileMeta = authorsById[String(comment.user_id)];
            const displayName =
              (isCurrentUserComment ? currentUserName : null) ||
              profileMeta?.fullName ||
              comment.author_name ||
              "Membro";

            const displayAvatar = brokenAvatarIds[comment.id]
              ? DEFAULT_USER_AVATAR
              : isCurrentUserComment && isValidImageSource(currentUserAvatar)
              ? resolveAvatarUrl(
                  currentUserAvatar,
                  profileMeta?.avatarUrl,
                  comment.author_avatar
                )
              : resolveAvatarUrl(
                  profileMeta?.avatarUrl,
                  comment.author_avatar
                );

            const displayLevel = profileMeta?.level ?? 0;
            const formattedTime = formatCommentTime(comment.created_at);

            const badge = getActiveBadgeForUser(
              String(comment.user_id),
              displayLevel
            );

            const isCommentLiked = likedCommentIds.includes(String(comment.id));
            const commentLikeCount = likeCountsByCommentId[String(comment.id)] ?? 0;

            return (
              <div
                key={comment.id}
                data-comment-id={comment.id}
                className="art-comment-item"
              >
                <AvatarWithFrame
                  src={displayAvatar}
                  name={displayName}
                  level={displayLevel}
                  size="sm"
                  onClick={
                    onOpenUserProfile
                      ? () => onOpenUserProfile(String(comment.user_id))
                      : undefined
                  }
                />

                <div className="art-comment-body">
                  <div className="art-comment-meta">
                    <div className="comment-author-row">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenUserProfile?.(String(comment.user_id))
                        }
                        className="comment-author-btn"
                      >
                        {displayName}
                      </button>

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

                    {formattedTime && <span>{formattedTime}</span>}
                  </div>

                  <p className="art-comment-text">{comment.content}</p>

                  <div className="comment-actions-row">
                    <button
                      type="button"
                      disabled={!currentUserId || togglingLikeId === comment.id}
                      onClick={() => void handleToggleCommentLike(String(comment.id))}
                      aria-pressed={isCommentLiked}
                      aria-label={
                        isCommentLiked
                          ? "Descurtir comentário"
                          : "Curtir comentário"
                      }
                      className={`comment-like-btn ${isCommentLiked ? "liked" : ""}`}
                    >
                      <span aria-hidden="true">
                        {isCommentLiked ? "♥" : "♡"}
                      </span>
                      <span>{commentLikeCount}</span>
                    </button>
                  </div>
                </div>

                {isCurrentUserComment && (
                  <button
                    type="button"
                    disabled={deletingId === comment.id}
                    onClick={() => void handleDeleteComment(comment.id)}
                    className="art-comment-delete-btn"
                  >
                    {deletingId === comment.id ? "Excluindo..." : "Excluir"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {currentUserId ? (
        <div className="comment-composer-wrapper">
          <form onSubmit={handleSubmit} className="comment-composer-form">
            <input
              type="text"
              value={newComment}
              onChange={(e) => {
                setNewComment(e.target.value);
                if (commentError) setCommentError(null);
              }}
              placeholder="Escreva um comentário..."
              disabled={submitting}
              className="comment-composer-input"
            />
            <button
              type="submit"
              disabled={submitting || !newComment.trim()}
              className="comment-composer-submit"
            >
              {submitting ? "Enviando..." : "Comentar"}
            </button>
          </form>

          {commentError && (
            <p
              role="alert"
              style={{
                margin: "6px 0 0",
                fontSize: "0.78rem",
                fontWeight: 600,
                color: "#b91c1c",
              }}
            >
              {commentError}
            </p>
          )}
        </div>
      ) : (
        <div className="art-comment-login-prompt">
          <span>Faça login para comentar e ganhar EXP.</span>
        </div>
      )}
    </div>
  );
};
