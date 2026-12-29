import React, { useCallback, useEffect, useState } from "react";
import { DEFAULT_USER_AVATAR } from "../services/database";
import { supabase } from "../services/supabaseClient";
import { calculateLevelFromXp } from "../lib/levelSystem";
import { AvatarWithFrame } from "./AvatarWithFrame";
import { BadgeIcon } from "./BadgeIcon";
import { getActiveBadgeForUser } from "../pages/VisitedUserProfilePage";
import type {
  AtelierComment,
  AtelierEngagementState,
  AtelierMediaItem,
  AtelierPost,
} from "../types/atelier";

export type AtelierCurrentUser = {
  id: string;
  name: string;
  avatarUrl?: string | null;
};

type AtelierFeedProps = {
  posts: AtelierPost[];
  currentUser: AtelierCurrentUser | null;
  onRequireAuth: () => void;
  onOpenUserProfile?: (userId: string) => void;
};

type ActiveMediaState = {
  postTitle: string;
  items: AtelierMediaItem[];
  index: number;
} | null;

interface DbAtelierLikeRow {
  post_id: string;
  user_id: string;
}

interface DbAtelierCommentRow {
  id: string;
  post_id: string;
  user_id: string;
  author_name: string;
  author_avatar: string | null;
  content: string;
  created_at: string;
}

interface AuthorProfileMeta {
  fullName: string;
  avatarUrl: string | null;
  level: number;
}

function resolveAvatarUrl(...candidates: Array<string | null | undefined>): string {
  for (const src of candidates) {
    if (!src) continue;
    const trimmed = src.trim();
    if (!trimmed) continue;
    if (
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://") ||
      trimmed.startsWith("data:image/") ||
      trimmed.startsWith("blob:") ||
      trimmed.startsWith("/")
    ) {
      return trimmed;
    }
  }
  return DEFAULT_USER_AVATAR;
}

function mapAtelierCommentRow(row: DbAtelierCommentRow): AtelierComment {
  return {
    id: String(row.id),
    postId: String(row.post_id),
    userId: String(row.user_id),
    authorName: String(row.author_name || "Usuário"),
    authorAvatar: resolveAvatarUrl(row.author_avatar),
    content: String(row.content || ""),
    createdAt: String(row.created_at || ""),
  };
}

export const AtelierFeed: React.FC<AtelierFeedProps> = ({
  posts,
  currentUser,
  onRequireAuth,
  onOpenUserProfile,
}) => {
  const [likesCountByPost, setLikesCountByPost] = useState<
    Record<string, number>
  >({});
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<
    Record<string, AtelierComment[]>
  >({});
  const [authorsById, setAuthorsById] = useState<
    Record<string, AuthorProfileMeta>
  >({});
  const [likeBusyIds, setLikeBusyIds] = useState<Record<string, boolean>>({});

  const [activeMedia, setActiveMedia] = useState<ActiveMediaState>(null);
  const [commentsPost, setCommentsPost] = useState<AtelierPost | null>(null);
  const [commentText, setCommentText] = useState("");
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  const applyEngagement = (state: AtelierEngagementState) => {
    setLikesCountByPost(state.likesCountByPost);
    setLikedPostIds(state.likedPostIds);
    setCommentsByPost(state.commentsByPost);
  };

  const loadProfilesForComments = useCallback(
    async (commentsList: AtelierComment[]) => {
      const uniqueIds = Array.from(
        new Set(commentsList.map((c) => String(c.userId)).filter(Boolean))
      );

      if (uniqueIds.length === 0) return;

      const { data: profiles, error } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url, xp, level")
        .in("id", uniqueIds);

      if (error || !Array.isArray(profiles)) return;

      setAuthorsById((prev) => {
        const nextMap: Record<string, AuthorProfileMeta> = { ...prev };
        for (const p of profiles) {
          const xpVal = Number(p.xp ?? 0);
          const lvlVal =
            p.level !== null && p.level !== undefined
              ? Number(p.level)
              : calculateLevelFromXp(xpVal);
          nextMap[String(p.id)] = {
            fullName: String(p.full_name || "Membro"),
            avatarUrl: p.avatar_url || null,
            level: Number.isFinite(lvlVal) ? lvlVal : 1,
          };
        }
        return nextMap;
      });
    },
    []
  );

  const loadEngagement = useCallback(async () => {
    const postIds = posts.map((p) => p.id);
    if (postIds.length === 0) {
      applyEngagement({
        likesCountByPost: {},
        likedPostIds: [],
        commentsByPost: {},
      });
      return;
    }

    const [
      { data: likesData, error: likesError },
      { data: commentsData, error: commentsError },
    ] = await Promise.all([
      supabase
        .from("atelier_post_likes")
        .select("post_id, user_id")
        .in("post_id", postIds),
      supabase
        .from("atelier_post_comments")
        .select("*")
        .in("post_id", postIds)
        .order("created_at", { ascending: true }),
    ]);

    if (!likesError) {
      const nextLikesCount: Record<string, number> = {};
      const likedSet = new Set<string>();

      for (const row of (likesData ?? []) as DbAtelierLikeRow[]) {
        const pId = String(row.post_id);
        nextLikesCount[pId] = (nextLikesCount[pId] ?? 0) + 1;
        if (currentUser && row.user_id === currentUser.id) {
          likedSet.add(pId);
        }
      }

      setLikesCountByPost(nextLikesCount);
      setLikedPostIds(Array.from(likedSet));
    }

    if (!commentsError) {
      const allMapped: AtelierComment[] = [];
      const nextCommentsByPost: Record<string, AtelierComment[]> = {};
      for (const raw of (commentsData ?? []) as DbAtelierCommentRow[]) {
        const mapped = mapAtelierCommentRow(raw);
        allMapped.push(mapped);
        if (!nextCommentsByPost[mapped.postId]) {
          nextCommentsByPost[mapped.postId] = [];
        }
        nextCommentsByPost[mapped.postId].push(mapped);
      }

      setCommentsByPost(nextCommentsByPost);
      await loadProfilesForComments(allMapped);
    }
  }, [currentUser, loadProfilesForComments, posts]);

  useEffect(() => {
    void loadEngagement();
  }, [loadEngagement]);

  useEffect(() => {
    if (!commentsPost) return;
    const postComments = commentsByPost[commentsPost.id] ?? [];
    if (postComments.length > 0) {
      void loadProfilesForComments(postComments);
    }
  }, [commentsByPost, commentsPost, loadProfilesForComments]);

  useEffect(() => {
    if (!activeMedia) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveMedia(null);
      } else if (event.key === "ArrowRight") {
        setActiveMedia((prev) => {
          if (!prev || prev.items.length <= 1) return prev;
          return { ...prev, index: (prev.index + 1) % prev.items.length };
        });
      } else if (event.key === "ArrowLeft") {
        setActiveMedia((prev) => {
          if (!prev || prev.items.length <= 1) return prev;
          return {
            ...prev,
            index: (prev.index - 1 + prev.items.length) % prev.items.length,
          };
        });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeMedia]);

  const handleLikeClick = async (postId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    if (likeBusyIds[postId]) return;
    setLikeBusyIds((prev) => ({ ...prev, [postId]: true }));

    try {
      const { data: existing } = await supabase
        .from("atelier_post_likes")
        .select("post_id")
        .eq("post_id", postId)
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (existing) {
        await supabase
          .from("atelier_post_likes")
          .delete()
          .eq("post_id", postId)
          .eq("user_id", currentUser.id);
      } else {
        await supabase.from("atelier_post_likes").insert({
          post_id: postId,
          user_id: currentUser.id,
        });
      }

      await loadEngagement();
    } finally {
      setLikeBusyIds((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const handleOpenComments = (post: AtelierPost) => {
    setCommentError(null);
    setCommentText("");
    setCommentsPost(post);
  };

  const handleSelectAuthorProfile = (userId: string) => {
    if (!userId || !onOpenUserProfile) return;
    setCommentsPost(null);
    onOpenUserProfile(userId);
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setCommentsPost(null);
      onRequireAuth();
      return;
    }
    if (!commentsPost) return;

    const cleanText = commentText.trim();
    if (!cleanText) {
      setCommentError("Escreva um comentário antes de enviar.");
      return;
    }

    setCommentSubmitting(true);
    setCommentError(null);

    try {
      const generatedId = `acmt_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      const { error } = await supabase.from("atelier_post_comments").insert({
        id: generatedId,
        post_id: commentsPost.id,
        user_id: currentUser.id,
        author_name: currentUser.name,
        author_avatar: resolveAvatarUrl(currentUser.avatarUrl),
        content: cleanText,
        created_at: new Date().toISOString(),
      });

      if (error) {
        setCommentError("Não foi possível salvar o comentário.");
        return;
      }

      setCommentText("");
      await loadEngagement();
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleDeleteComment = async (comment: AtelierComment) => {
    if (!currentUser || comment.userId !== currentUser.id) return;

    const { error } = await supabase
      .from("atelier_post_comments")
      .delete()
      .eq("id", comment.id)
      .eq("user_id", currentUser.id);

    if (error) {
      setCommentError("Não foi possível excluir o comentário.");
      return;
    }

    await loadEngagement();
  };

  const currentMedia = activeMedia ? activeMedia.items[activeMedia.index] : null;
  const activePostComments = commentsPost
    ? commentsByPost[commentsPost.id] ?? []
    : [];

  return (
    <div className="atelier-feed-wrapper">
      <div className="atelier-feed-header">
        <span className="atelier-pill">Bastidores &amp; Criação</span>
        <h1 className="atelier-page-title">Dia-a-dia no Atelier</h1>
      </div>

      <div className="atelier-feed-list">
        {posts.map((post) => {
          const isLiked = likedPostIds.includes(post.id);
          const likesCount = likesCountByPost[post.id] ?? post.likesCount ?? 0;
          const commentsCount =
            (commentsByPost[post.id] ?? []).length || (post.commentsCount ?? 0);

          return (
            <article key={post.id} className="atelier-post-card">
              <div className="atelier-post-top">
                <span className="atelier-post-tag">Processo criativo</span>
                <span className="atelier-post-date">{post.publishedAt}</span>
              </div>

              <div className="atelier-post-copy">
                <h2 className="atelier-post-title">{post.title}</h2>
                {post.description && (
                  <p className="atelier-post-description">{post.description}</p>
                )}
              </div>

              <div
                className={`atelier-media-grid ${
                  post.media.length === 1 ? "single-media" : "multi-media"
                }`}
              >
                {post.media.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    className="atelier-media-slot"
                    onClick={() =>
                      setActiveMedia({
                        postTitle: post.title,
                        items: post.media,
                        index: idx,
                      })
                    }
                    aria-label={`Abrir mídia ${idx + 1} de ${post.title}`}
                  >
                    {item.type === "video" ? (
                      <video
                        src={item.src}
                        muted
                        playsInline
                        preload="metadata"
                        className="atelier-media-thumb"
                      />
                    ) : (
                      <img
                        src={item.src}
                        alt={item.alt}
                        className="atelier-media-thumb"
                      />
                    )}
                    <span className="atelier-media-expand" aria-hidden="true">
                      {item.type === "video" ? "▶" : "⤢"}
                    </span>
                  </button>
                ))}
              </div>

              <p className="atelier-post-meta">
                {post.publishedAt} - postado por{" "}
                <strong>{post.author || "Giovanni Vittorazze"}</strong>
              </p>

              <div className="atelier-post-footer">
                <div className="art-social-row atelier-social-inline">
                  <button
                    type="button"
                    className={`art-like-btn ${isLiked ? "liked" : ""} ${
                      !currentUser ? "guest-lock" : ""
                    }`}
                    onClick={() => handleLikeClick(post.id)}
                    aria-label={
                      currentUser
                        ? `Curtir ${post.title}`
                        : `Entre para curtir ${post.title}`
                    }
                    title={
                      currentUser
                        ? isLiked
                          ? "Remover curtida"
                          : "Curtir postagem"
                        : "Faça login para curtir"
                    }
                  >
                    <span className="art-like-heart">
                      {isLiked ? "♥" : "♡"}
                    </span>
                    <span>Curtir</span>
                    <span className="art-social-count">{likesCount}</span>
                  </button>

                  <button
                    type="button"
                    className="art-comment-btn"
                    onClick={() => handleOpenComments(post)}
                    aria-label={`Ver comentários de ${post.title}`}
                  >
                    <span>Comentários</span>
                    <span className="art-social-count">{commentsCount}</span>
                  </button>
                </div>

                {!currentUser && (
                  <button
                    type="button"
                    className="atelier-guest-badge"
                    onClick={onRequireAuth}
                  >
                    Registre-se para curtir e comentar
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {activeMedia && currentMedia && (
        <div
          className="lightbox-overlay"
          onClick={() => setActiveMedia(null)}
          role="dialog"
          aria-modal="true"
          aria-label={activeMedia.postTitle}
        >
          <button
            type="button"
            className="lightbox-close"
            onClick={(e) => {
              e.stopPropagation();
              setActiveMedia(null);
            }}
            aria-label="Fechar visualizador"
          >
            ✕
          </button>

          {activeMedia.items.length > 1 && (
            <button
              type="button"
              className="lightbox-nav lightbox-prev"
              onClick={(e) => {
                e.stopPropagation();
                setActiveMedia((prev) => {
                  if (!prev) return null;
                  return {
                    ...prev,
                    index:
                      (prev.index - 1 + prev.items.length) % prev.items.length,
                  };
                });
              }}
              aria-label="Mídia anterior"
            >
              ‹
            </button>
          )}

          <div
            className="lightbox-stage"
            onClick={(e) => e.stopPropagation()}
          >
            {currentMedia.type === "video" ? (
              <video
                key={currentMedia.src}
                src={currentMedia.src}
                controls
                autoPlay
                playsInline
                className="lightbox-media"
              />
            ) : (
              <img
                src={currentMedia.src}
                alt={currentMedia.alt}
                className="lightbox-media"
              />
            )}
          </div>

          {activeMedia.items.length > 1 && (
            <button
              type="button"
              className="lightbox-nav lightbox-next"
              onClick={(e) => {
                e.stopPropagation();
                setActiveMedia((prev) => {
                  if (!prev) return null;
                  return {
                    ...prev,
                    index: (prev.index + 1) % prev.items.length,
                  };
                });
              }}
              aria-label="Próxima mídia"
            >
              ›
            </button>
          )}

          <div className="lightbox-counter">
            {activeMedia.postTitle} • {activeMedia.index + 1} /{" "}
            {activeMedia.items.length}
            {currentMedia.type === "video" ? " (Vídeo)" : ""}
          </div>
        </div>
      )}

      {commentsPost && (
        <div
          className="shop-modal-backdrop"
          onClick={() => setCommentsPost(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Comentários em ${commentsPost.title}`}
        >
          <div
            className="shop-modal-card art-comments-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shop-modal-header">
              <h2>Comentários — {commentsPost.title}</h2>
              <button
                type="button"
                className="shop-modal-close"
                onClick={() => setCommentsPost(null)}
                aria-label="Fechar comentários"
              >
                ✕
              </button>
            </div>

            {commentError && (
              <div className="form-feedback form-feedback-error">
                {commentError}
              </div>
            )}

            <div className="art-comments-list">
              {activePostComments.length === 0 ? (
                <p className="art-comments-empty">
                  Ainda não há comentários nesta postagem. Seja o primeiro a
                  comentar!
                </p>
              ) : (
                activePostComments.map((item) => {
                  const isCurrentUserComment =
                    Boolean(currentUser?.id) &&
                    String(item.userId) === String(currentUser?.id);
                  const profileMeta = authorsById[String(item.userId)];
                  const canOpenProfile =
                    Boolean(onOpenUserProfile) && Boolean(item.userId);

                  const displayName =
                    (isCurrentUserComment ? currentUser?.name : null) ||
                    profileMeta?.fullName ||
                    item.authorName ||
                    "Membro";

                  const displayAvatar = resolveAvatarUrl(
                    isCurrentUserComment ? currentUser?.avatarUrl : null,
                    profileMeta?.avatarUrl,
                    item.authorAvatar
                  );

                  const displayLevel = profileMeta?.level ?? 1;
                  const badge = getActiveBadgeForUser(
                    String(item.userId),
                    displayLevel
                  );

                  return (
                    <div key={item.id} className="art-comment-item">
                      <AvatarWithFrame
                        src={displayAvatar}
                        name={displayName}
                        level={displayLevel}
                        size="sm"
                        onClick={
                          canOpenProfile
                            ? () => handleSelectAuthorProfile(String(item.userId))
                            : undefined
                        }
                      />

                      <div className="art-comment-body">
                        <div className="art-comment-meta">
                          <div className="comment-author-row">
                            {canOpenProfile ? (
                              <button
                                type="button"
                                className="atelier-comment-author-btn"
                                onClick={() =>
                                  handleSelectAuthorProfile(String(item.userId))
                                }
                              >
                                {displayName}
                              </button>
                            ) : (
                              <strong>{displayName}</strong>
                            )}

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

                          <span>
                            {item.createdAt
                              ? new Date(item.createdAt).toLocaleDateString(
                                  "pt-BR"
                                )
                              : ""}
                          </span>
                        </div>

                        <p className="art-comment-text">{item.content}</p>
                      </div>

                      {isCurrentUserComment && (
                        <button
                          type="button"
                          className="art-comment-delete-btn"
                          onClick={() => handleDeleteComment(item)}
                        >
                          Excluir
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {currentUser ? (
              <form className="art-comment-form" onSubmit={handleCommentSubmit}>
                <textarea
                  rows={3}
                  placeholder="Escreva seu comentário sobre esta postagem..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  disabled={commentSubmitting}
                />
                <button
                  type="submit"
                  className="primary-submit-btn"
                  disabled={commentSubmitting}
                >
                  {commentSubmitting ? "Enviando..." : "Publicar comentário"}
                </button>
              </form>
            ) : (
              <div className="art-comment-login-prompt">
                <p>Para curtir e comentar, é necessário estar registrado.</p>
                <button
                  type="button"
                  className="primary-submit-btn"
                  onClick={() => {
                    setCommentsPost(null);
                    onRequireAuth();
                  }}
                >
                  Entrar ou registrar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};