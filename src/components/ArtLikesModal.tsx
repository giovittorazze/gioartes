import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { calculateLevelFromXp } from "../lib/levelSystem";
import { DEFAULT_USER_AVATAR } from "../services/database";
import { AvatarWithFrame } from "./AvatarWithFrame";

interface LikeUserItem {
  userId: string;
  fullName: string;
  avatarUrl: string;
  level: number;
}

interface ArtLikesModalProps {
  source: "art" | "atelier";
  targetId: string | number | null;
  targetTitle: string;
  isOpen: boolean;
  onClose: () => void;
  onOpenUserProfile?: (userId: string) => void;
}

export function ArtLikesModal({
  source,
  targetId,
  targetTitle,
  isOpen,
  onClose,
  onOpenUserProfile,
}: ArtLikesModalProps) {
  const [users, setUsers] = useState<LikeUserItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || targetId == null || String(targetId).trim() === "") return;

    let active = true;
    setLoading(true);

    (async () => {
      try {
        const tableName =
          source === "atelier" ? "atelier_post_likes" : "art_likes";
        const filterColumn = source === "atelier" ? "post_id" : "art_id";
        const filterValue =
          source === "atelier" ? String(targetId) : Number(targetId);

        const { data: likeRows, error: likesError } = await supabase
          .from(tableName)
          .select("user_id")
          .eq(filterColumn, filterValue);

        if (!active) return;

        if (likesError || !Array.isArray(likeRows) || likeRows.length === 0) {
          setUsers([]);
          return;
        }

        const uniqueIds = Array.from(
          new Set(
            likeRows
              .map((r) => String((r as { user_id?: string }).user_id || ""))
              .filter(Boolean)
          )
        );

        if (uniqueIds.length === 0) {
          setUsers([]);
          return;
        }

        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name, avatar_url, xp, level")
          .in("id", uniqueIds);

        if (!active) return;

        const profileMap = new Map<
          string,
          { fullName: string; avatarUrl: string; level: number }
        >();

        if (Array.isArray(profiles)) {
          for (const p of profiles) {
            const idStr = String(p.id);
            const xpVal = Number(p.xp ?? 0);
            const lvlVal = Number(p.level ?? calculateLevelFromXp(xpVal));
            profileMap.set(idStr, {
              fullName: String(p.full_name || "Membro"),
              avatarUrl: String(p.avatar_url || DEFAULT_USER_AVATAR),
              level: lvlVal,
            });
          }
        }

        const list: LikeUserItem[] = uniqueIds.map((uid) => {
          const prof = profileMap.get(uid);
          return {
            userId: uid,
            fullName: prof?.fullName || "Membro",
            avatarUrl: prof?.avatarUrl || DEFAULT_USER_AVATAR,
            level: prof?.level ?? 0,
          };
        });

        setUsers(list);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [isOpen, source, targetId]);

  if (!isOpen || targetId == null || String(targetId).trim() === "") {
    return null;
  }

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Curtidas de ${targetTitle}`}
      onClick={onClose}
    >
      <div
        className="shop-modal-card"
        style={{ maxWidth: "440px", width: "100%" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shop-modal-header">
          <div>
            <h2>Curtidas</h2>
            <p
              style={{
                margin: "2px 0 0",
                fontSize: "0.82rem",
                color: "#64748b",
              }}
            >
              {targetTitle}
            </p>
          </div>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar lista de curtidas"
          >
            ✕
          </button>
        </div>

        {loading ? (
          <div className="art-comments-empty">Carregando curtidas...</div>
        ) : users.length === 0 ? (
          <div className="art-comments-empty">
            Nenhuma curtida registrada ainda.
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              maxHeight: "55vh",
              overflowY: "auto",
            }}
          >
            {users.map((u) => (
              <div
                key={u.userId}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "8px 10px",
                  borderRadius: "12px",
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    minWidth: 0,
                  }}
                >
                  <AvatarWithFrame
                    src={u.avatarUrl}
                    name={u.fullName}
                    level={u.level}
                    size="sm"
                    onClick={
                      onOpenUserProfile
                        ? () => {
                            onClose();
                            onOpenUserProfile(u.userId);
                          }
                        : undefined
                    }
                  />
                  <button
                    type="button"
                    className="comment-author-btn"
                    onClick={() => {
                      onClose();
                      onOpenUserProfile?.(u.userId);
                    }}
                    style={{ textAlign: "left" }}
                  >
                    {u.fullName}
                  </button>
                </div>

                <span
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    color: "#64748b",
                    flexShrink: 0,
                  }}
                >
                  Nv. {u.level}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
