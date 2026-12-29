import React, { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { calculateLevelFromXp } from "../lib/levelSystem";
import { AvatarWithFrame } from "./AvatarWithFrame";
import { BadgeIcon } from "./BadgeIcon";
import { getActiveBadgeForUser } from "../pages/VisitedUserProfilePage";

interface ArtLikesModalProps {
  isOpen: boolean;
  artId: string | number;
  artTitle?: string;
  onClose: () => void;
  onOpenUserProfile?: (userId: string) => void;
}

interface LikedUserItem {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  level: number;
}

export const ArtLikesModal: React.FC<ArtLikesModalProps> = ({
  isOpen,
  artId,
  artTitle,
  onClose,
  onOpenUserProfile,
}) => {
  const [users, setUsers] = useState<LikedUserItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    async function loadLikers() {
      setLoading(true);
      try {
        const numericArtId = Number(artId);
        const { data: likeRows } = await supabase
          .from("art_likes")
          .select("user_id")
          .eq("art_id", numericArtId);

        const userIds = Array.from(
          new Set(
            (Array.isArray(likeRows) ? likeRows : [])
              .map((r) => String(r.user_id || ""))
              .filter(Boolean)
          )
        );

        if (!active) return;

        if (userIds.length === 0) {
          setUsers([]);
          return;
        }

        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name, avatar_url, xp, level")
          .in("id", userIds);

        if (!active) return;

        const profileMap = new Map<
          string,
          { fullName: string; avatarUrl: string | null; level: number }
        >();

        if (Array.isArray(profiles)) {
          for (const p of profiles) {
            const xpVal = Number(p.xp ?? 0);
            const lvlVal = Number(p.level ?? calculateLevelFromXp(xpVal));
            profileMap.set(String(p.id), {
              fullName: String(p.full_name || "Membro"),
              avatarUrl: p.avatar_url || null,
              level: lvlVal,
            });
          }
        }

        const list: LikedUserItem[] = userIds.map((uid) => {
          const meta = profileMap.get(uid);
          return {
            userId: uid,
            fullName: meta?.fullName || "Membro",
            avatarUrl: meta?.avatarUrl || null,
            level: meta?.level ?? 0,
          };
        });

        setUsers(list);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadLikers();
    return () => {
      active = false;
    };
  }, [isOpen, artId]);

  if (!isOpen) return null;

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Quem curtiu esta obra"
      onClick={onClose}
    >
      <div className="shop-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="shop-modal-header">
          <h2>
            Curtidas {artTitle ? `— ${artTitle}` : ""} ({users.length})
          </h2>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>

        {loading ? (
          <p style={{ fontSize: "0.85rem", color: "#64748b" }}>
            Carregando curtidas...
          </p>
        ) : users.length === 0 ? (
          <p style={{ fontSize: "0.85rem", color: "#64748b" }}>
            Nenhuma curtida registrada nesta obra ainda.
          </p>
        ) : (
          <div className="art-likes-list">
            {users.map((u) => {
              const badge = getActiveBadgeForUser(u.userId, u.level);

              return (
                <div key={u.userId} className="art-like-user-row">
                  <div className="art-like-user-info">
                    <AvatarWithFrame
                      src={u.avatarUrl}
                      name={u.fullName}
                      level={u.level}
                      size="xs"
                      onClick={
                        onOpenUserProfile
                          ? () => {
                              onClose();
                              onOpenUserProfile(u.userId);
                            }
                          : undefined
                      }
                    />
                    <span className="art-like-user-name">{u.fullName}</span>
                    {badge && (
                      <span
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

                  {onOpenUserProfile && (
                    <button
                      type="button"
                      className="art-comment-btn"
                      onClick={() => {
                        onClose();
                        onOpenUserProfile(u.userId);
                      }}
                    >
                      Ver perfil
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
