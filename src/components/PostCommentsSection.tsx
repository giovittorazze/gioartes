import React, { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { calculateLevelFromXp } from "../lib/levelSystem";
import { grantXpForAction, type AwardXpFeedback } from "../services/levelService";
import { AvatarWithFrame } from "./AvatarWithFrame";
import { BadgeIcon } from "./BadgeIcon";
import { getActiveBadgeForUser } from "../pages/VisitedUserProfilePage";

interface CommentRow {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

interface AuthorProfileMeta {
  fullName: string;
  avatarUrl: string | null;
  level: number;
}

interface PostCommentsSectionProps {
  postId: string;
  currentUserId: string | null;
  onOpenUserProfile?: (userId: string) => void;
  onXpFeedback?: (feedback: AwardXpFeedback) => void;
}

export const PostCommentsSection: React.FC<PostCommentsSectionProps> = ({
  postId,
  currentUserId,
  onOpenUserProfile,
  onXpFeedback,
}) => {
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [authorsById, setAuthorsById] = useState<
    Record<string, AuthorProfileMeta>
  >({});
  const [newComment, setNewComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadCommentsAndProfiles = async () => {
    setLoading(true);
    try {
      const { data: rows } = await supabase
        .from("comments")
        .select("id, post_id, user_id, content, created_at")
        .eq("post_id", postId)
        .order("created_at", { ascending: true });

      const list: CommentRow[] = Array.isArray(rows) ? rows : [];
      setComments(list);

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
  }, [postId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !newComment.trim() || submitting) return;

    setSubmitting(true);
    try {
      const text = newComment.trim();
      const { data: inserted } = await supabase
        .from("comments")
        .insert({
          post_id: postId,
          user_id: currentUserId,
          content: text,
        })
        .select("id, post_id, user_id, content, created_at")
        .single();

      setNewComment("");

      if (inserted) {
        setComments((prev) => [...prev, inserted]);
      } else {
        await loadCommentsAndProfiles();
      }

      const xpRes = await grantXpForAction(
        currentUserId,
        "comment_post",
        inserted?.id ? String(inserted.id) : `${postId}-${Date.now()}`
      );
      if (xpRes && onXpFeedback) {
        onXpFeedback(xpRes);
      }
      await loadCommentsAndProfiles();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      {loading ? (
        <p style={{ fontSize: "0.85rem", color: "#64748b" }}>
          Carregando comentários...
        </p>
      ) : comments.length === 0 ? (
        <p style={{ fontSize: "0.85rem", color: "#64748b" }}>
          Ainda não há comentários nesta obra.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {comments.map((comment) => {
            const meta = authorsById[String(comment.user_id)] ?? {
              fullName: "Membro",
              avatarUrl: null,
              level: 0,
            };
            const badge = getActiveBadgeForUser(
              String(comment.user_id),
              meta.level
            );

            return (
              <div
                key={comment.id}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  padding: "10px 12px",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafc",
                  border: "1px solid #e2e8f0",
                }}
              >
                <AvatarWithFrame
                  src={meta.avatarUrl}
                  name={meta.fullName}
                  level={meta.level}
                  size="xs"
                  onClick={
                    onOpenUserProfile
                      ? () => onOpenUserProfile(String(comment.user_id))
                      : undefined
                  }
                />

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      flexWrap: "wrap",
                      marginBottom: "3px",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onOpenUserProfile?.(String(comment.user_id))
                      }
                      style={{
                        background: "none",
                        border: "none",
                        padding: 0,
                        fontWeight: 700,
                        fontSize: "0.84rem",
                        color: "#0f172a",
                        cursor: onOpenUserProfile ? "pointer" : "default",
                      }}
                    >
                      {meta.fullName}
                    </button>

                    {badge && (
                      <span
                        title={`${badge.title} (Nível ${badge.levelRequired})`}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "1px 8px",
                          borderRadius: "999px",
                          fontSize: "0.7rem",
                          fontWeight: 700,
                          backgroundColor: badge.bgTint,
                          color: badge.accentColor,
                        }}
                      >
                        <BadgeIcon badgeId={badge.id} size={14} />
                        <span>{badge.title}</span>
                      </span>
                    )}
                  </div>

                  <p
                    style={{
                      fontSize: "0.84rem",
                      color: "#334155",
                      lineHeight: 1.45,
                      margin: 0,
                      wordBreak: "break-word",
                    }}
                  >
                    {comment.content}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {currentUserId ? (
        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", gap: "8px", marginTop: "4px" }}
        >
          <input
            type="text"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Escreva um comentário..."
            disabled={submitting}
            style={{
              flex: 1,
              padding: "9px 12px",
              borderRadius: "10px",
              border: "1px solid #cbd5e1",
              fontSize: "0.86rem",
            }}
          />
          <button
            type="submit"
            disabled={submitting || !newComment.trim()}
            style={{
              padding: "9px 16px",
              borderRadius: "10px",
              border: "none",
              backgroundColor: "#2563eb",
              color: "#ffffff",
              fontWeight: 700,
              fontSize: "0.84rem",
              cursor: submitting ? "wait" : "pointer",
            }}
          >
            {submitting ? "Enviando..." : "Comentar"}
          </button>
        </form>
      ) : (
        <p style={{ fontSize: "0.8rem", color: "#64748b", margin: 0 }}>
          Faça login para comentar e ganhar EXP.
        </p>
      )}
    </div>
  );
};
