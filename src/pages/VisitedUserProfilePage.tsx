import React, { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import {
  BADGE_MILESTONES,
  getFrameByLevel,
  getHighestUnlockedBadge,
  getUnlockedBadges,
  getXpProgress,
} from "../lib/levelSystem";
import { AvatarWithFrame } from "../components/AvatarWithFrame";
import { BadgeIcon } from "../components/BadgeIcon";

interface ProfileData {
  id: string;
  full_name: string;
  avatar_url: string | null;
  xp: number;
  level: number;
}

interface VisitedUserProfilePageProps {
  userId: string;
  fallbackName?: string | null;
  fallbackAvatar?: string | null;
  fallbackXp?: number;
}

export function getSelectedBadgeStorageKey(userId: string): string {
  return `gioartes_selected_badge_${userId}`;
}

export function getActiveBadgeForUser(userId: string, level: number) {
  const unlocked = getUnlockedBadges(level);
  if (unlocked.length === 0) return null;

  if (typeof window !== "undefined") {
    const savedId = window.localStorage.getItem(
      getSelectedBadgeStorageKey(userId)
    );
    if (savedId) {
      const found = unlocked.find((b) => b.id === savedId);
      if (found) return found;
    }
  }

  return getHighestUnlockedBadge(level);
}

export const VisitedUserProfilePage: React.FC<VisitedUserProfilePageProps> = ({
  userId,
  fallbackName = null,
  fallbackAvatar = null,
  fallbackXp = 0,
}) => {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(getSelectedBadgeStorageKey(userId));
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    setSelectedBadgeId(
      window.localStorage.getItem(getSelectedBadgeStorageKey(userId))
    );
  }, [userId]);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      try {
        const { data } = await supabase
          .from("profiles")
          .select("id, full_name, avatar_url, xp, level")
          .eq("id", userId)
          .maybeSingle();

        if (!active) return;

        if (data) {
          const xpNum = Number(data.xp ?? fallbackXp ?? 0);
          setProfile({
            id: String(data.id),
            full_name:
              String(data.full_name || "").trim() ||
              fallbackName ||
              "Membro do Atelier",
            avatar_url: data.avatar_url || fallbackAvatar || null,
            xp: xpNum,
            level: Number(data.level ?? getXpProgress(xpNum).level),
          });
        } else {
          const xpNum = Number(fallbackXp ?? 0);
          setProfile({
            id: userId,
            full_name: fallbackName?.trim() || "Membro do Atelier",
            avatar_url: fallbackAvatar || null,
            xp: xpNum,
            level: getXpProgress(xpNum).level,
          });
        }
      } catch {
        if (!active) return;
        const xpNum = Number(fallbackXp ?? 0);
        setProfile({
          id: userId,
          full_name: fallbackName?.trim() || "Membro do Atelier",
          avatar_url: fallbackAvatar || null,
          xp: xpNum,
          level: getXpProgress(xpNum).level,
        });
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [userId, fallbackName, fallbackAvatar, fallbackXp]);

  if (loading) {
    return (
      <div
        style={{
          padding: "28px 16px",
          textAlign: "center",
          fontSize: "0.9rem",
          fontWeight: 600,
          color: "#475569",
        }}
      >
        Carregando perfil...
      </div>
    );
  }

  if (!profile) {
    return (
      <div
        style={{
          padding: "28px 16px",
          textAlign: "center",
          fontSize: "0.9rem",
          fontWeight: 600,
          color: "#475569",
        }}
      >
        Perfil não encontrado.
      </div>
    );
  }

  const progress = getXpProgress(profile.xp);
  const frame = getFrameByLevel(progress.level);
  const unlockedBadges = getUnlockedBadges(progress.level);

  const activeBadge =
    unlockedBadges.find((b) => b.id === selectedBadgeId) ??
    getHighestUnlockedBadge(progress.level);

  const handleSelectBadge = (badgeId: string) => {
    setSelectedBadgeId(badgeId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(getSelectedBadgeStorageKey(userId), badgeId);
    }
  };

  const isMaxLevel = Boolean(progress.isMaxLevel) || progress.level >= 15;
  const totalXp = Math.max(0, Number(profile.xp ?? progress.currentXp ?? 0));
  const computedPercent = progress.progressPercent;
  const remainingXp = progress.xpRemaining;

  return (
    <section
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "16px",
        padding: "4px 0",
      }}
    >
      {/* Cabeçalho com moldura + espaço para personalização / badge em destaque */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "18px",
          flexWrap: "wrap",
          padding: "18px 20px",
          borderRadius: "16px",
          background: "linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)",
          border: "1px solid #dbeafe",
          boxShadow: "0 6px 18px rgba(15, 23, 42, 0.05)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "18px",
            flex: 1,
            minWidth: "240px",
            flexWrap: "wrap",
          }}
        >
          <AvatarWithFrame
            src={profile.avatar_url}
            name={profile.full_name}
            level={progress.level}
            size="lg"
          />

          <div style={{ flex: 1, minWidth: "180px" }}>
            <h1
              style={{
                fontSize: "1.18rem",
                fontWeight: 800,
                color: "#0f172a",
                letterSpacing: "-0.01em",
                marginBottom: "6px",
              }}
            >
              {profile.full_name}
            </h1>

            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "4px 12px",
                borderRadius: "999px",
                backgroundColor: "#ffffff",
                border: "1px solid #bfdbfe",
                color: "#1d4ed8",
                fontSize: "0.8rem",
                fontWeight: 700,
                marginBottom: "6px",
              }}
            >
              <span>Nível {progress.level}</span>
              <span>·</span>
              <span>{frame.name}</span>
            </div>

            <p
              style={{
                fontSize: "0.8rem",
                color: "#475569",
                lineHeight: 1.45,
              }}
            >
              {frame.description}
            </p>
          </div>
        </div>

        {/* Quadro ao lado no perfil para personalizar / exibir a badge */}
        <div
          style={{
            minWidth: "175px",
            padding: "12px 14px",
            borderRadius: "14px",
            backgroundColor: "#ffffff",
            border: "1px solid #cbd5e1",
            boxShadow: "0 4px 12px rgba(15, 23, 42, 0.04)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            textAlign: "center",
          }}
        >
          <span
            style={{
              fontSize: "0.7rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
              color: "#64748b",
            }}
          >
            Badge em destaque
          </span>

          {activeBadge ? (
            <>
              <BadgeIcon badgeId={activeBadge.id} size={42} />
              <div>
                <div
                  style={{
                    fontSize: "0.86rem",
                    fontWeight: 800,
                    color: "#0f172a",
                  }}
                >
                  {activeBadge.title}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#64748b" }}>
                  Nível {activeBadge.levelRequired}
                </div>
              </div>
            </>
          ) : (
            <>
              <div
                style={{
                  width: "42px",
                  height: "42px",
                  borderRadius: "10px",
                  border: "1.5px dashed #cbd5e1",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#94a3b8",
                  fontSize: "0.85rem",
                  fontWeight: 700,
                }}
              >
                —
              </div>
              <span style={{ fontSize: "0.74rem", color: "#64748b" }}>
                Alcance o Nível 1 para ganhar Serafim
              </span>
            </>
          )}
        </div>
      </div>

      {/* Barra de EXP branca preenchida de azul */}
      <div
        style={{
          padding: "18px 20px",
          borderRadius: "16px",
          backgroundColor: "#ffffff",
          border: "1px solid #e2e8f0",
          boxShadow: "0 6px 18px rgba(15, 23, 42, 0.05)",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              fontSize: "0.92rem",
              fontWeight: 800,
              color: "#0f172a",
            }}
          >
            {isMaxLevel
              ? `${totalXp.toLocaleString("pt-BR")} EXP (Máximo obtido)`
              : `${totalXp.toLocaleString(
                  "pt-BR"
                )} / ${progress.nextLevelXp.toLocaleString(
                  "pt-BR"
                )} EXP (${computedPercent}%)`}
          </span>

          <span
            style={{
              fontSize: "0.76rem",
              fontWeight: 700,
              color: "#2563eb",
              backgroundColor: "#eff6ff",
              padding: "3px 10px",
              borderRadius: "999px",
              border: "1px solid #dbeafe",
            }}
          >
            Nível {progress.level} · {frame.name}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={computedPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso de experiência"
          style={{
            width: "100%",
            height: "16px",
            borderRadius: "999px",
            backgroundColor: "#ffffff",
            border: "1px solid #cbd5e1",
            boxShadow: "inset 0 2px 4px rgba(15, 23, 42, 0.08)",
            overflow: "hidden",
            padding: "2px",
          }}
        >
          <div
            style={{
              width: `${computedPercent}%`,
              height: "100%",
              borderRadius: "999px",
              background:
                "linear-gradient(90deg, #2563eb 0%, #3b82f6 55%, #0284c7 100%)",
              boxShadow: "0 2px 8px rgba(37, 99, 235, 0.35)",
              transition: "width 0.35s ease",
            }}
          />
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
            fontSize: "0.78rem",
            color: "#64748b",
            fontWeight: 500,
          }}
        >
          <span>
            {isMaxLevel
              ? "Máximo obtido"
              : `Faltam ${remainingXp.toLocaleString("pt-BR")} EXP para o Nível ${
                  progress.level + 1
                }`}
          </span>
        </div>
      </div>

      {/* Sistema de Badges por Nível */}
      <div
        style={{
          padding: "18px 20px",
          borderRadius: "16px",
          border: "1px solid #e2e8f0",
          backgroundColor: "#ffffff",
          boxShadow: "0 6px 18px rgba(15, 23, 42, 0.05)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            marginBottom: "14px",
            flexWrap: "wrap",
          }}
        >
          <h2
            style={{
              fontSize: "0.98rem",
              fontWeight: 800,
              color: "#0f172a",
            }}
          >
            Badges ({unlockedBadges.length} de {BADGE_MILESTONES.length}{" "}
            desbloqueadas)
          </h2>
          {unlockedBadges.length > 0 && (
            <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
              Clique em uma badge desbloqueada para destacar
            </span>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "12px",
          }}
        >
          {BADGE_MILESTONES.map((badge) => {
            const isUnlocked = progress.level >= badge.levelRequired;
            const isSelected = activeBadge?.id === badge.id;

            return (
              <button
                key={badge.id}
                type="button"
                disabled={!isUnlocked}
                onClick={() => isUnlocked && handleSelectBadge(badge.id)}
                style={{
                  textAlign: "left",
                  padding: "12px 14px",
                  borderRadius: "14px",
                  border: isSelected
                    ? "2px solid #2563eb"
                    : isUnlocked
                    ? "1px solid #bfdbfe"
                    : "1px solid #e2e8f0",
                  backgroundColor: isSelected
                    ? "#eff6ff"
                    : isUnlocked
                    ? "#f8fbff"
                    : "#f8fafc",
                  opacity: isUnlocked ? 1 : 0.68,
                  cursor: isUnlocked ? "pointer" : "default",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  transition: "border-color 0.2s ease, background-color 0.2s ease",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <BadgeIcon badgeId={badge.id} size={24} />
                    <span
                      className={badge.chipClass}
                      style={{
                        padding: "3px 10px",
                        borderRadius: "999px",
                        fontSize: "0.76rem",
                        fontWeight: 700,
                        backgroundColor: badge.bgTint,
                        color: badge.accentColor,
                      }}
                    >
                      {badge.title}
                    </span>
                  </div>

                  <span
                    style={{
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      color: isUnlocked ? "#1d4ed8" : "#64748b",
                    }}
                  >
                    {isSelected
                      ? "Ativa"
                      : isUnlocked
                      ? "Desbloqueada"
                      : `Nível ${badge.levelRequired}`}
                  </span>
                </div>

                <p
                  style={{
                    fontSize: "0.76rem",
                    color: "#475569",
                    lineHeight: 1.4,
                  }}
                >
                  {badge.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
