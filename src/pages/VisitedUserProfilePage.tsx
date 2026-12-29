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

export const PROFILE_UPDATED_EVENT = "gioartes:profile-updated";

export function notifyProfileUpdated(detail?: {
  userId?: string;
  fullName?: string | null;
  avatarUrl?: string | null;
  xp?: number;
}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(PROFILE_UPDATED_EVENT, { detail: detail ?? {} })
  );
}

const PROFILE_ADMIN_USER_IDS = new Set<string>([
  // Cole aqui o UUID do(s) administrador(es) em `profiles.id` / Auth, ex.:
  // "11111111-1111-1111-1111-111111111111",
  "usr_1798133597018_e8yxz",
]);

const PROFILE_ADMIN_EMAILS = new Set<string>([
  // Cole aqui o(s) e-mail(s) de administrador em minúsculas, ex.:
  // "admin@dominio.com",
  "gvittorazze@icloud.com"
]);

function isProfileAdminAccount(input?: {
  userId?: string | null;
  email?: string | null;
  role?: string | null;
  isAdmin?: boolean | null;
}): boolean {
  if (!input) return false;
  if (input.isAdmin) return true;
  if (String(input.role || "").trim().toLowerCase() === "admin") return true;

  const uid = String(input.userId || "").trim();
  if (uid && PROFILE_ADMIN_USER_IDS.has(uid)) return true;

  const email = String(input.email || "").trim().toLowerCase();
  if (email && PROFILE_ADMIN_EMAILS.has(email)) return true;

  return false;
}

function AdminProfileBadge() {
  return (
    <span className="admin-badge-pill" title="Administrador do Atelier">
      <span className="admin-badge-crown" aria-hidden="true">
        ♛
      </span>
      <span>Administrador</span>
    </span>
  );
}

interface ProfileData {
  id: string;
  full_name: string;
  email?: string | null;
  role?: string | null;
  is_admin?: boolean | null;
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
  const [reloadNonce, setReloadNonce] = useState(0);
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

  // Atualiza imediatamente se o `fallbackName` ou `fallbackAvatar` mudar via props
  useEffect(() => {
    if (!fallbackName && !fallbackAvatar) return;
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        full_name: fallbackName?.trim() || prev.full_name,
        avatar_url: fallbackAvatar ?? prev.avatar_url,
      };
    });
  }, [fallbackName, fallbackAvatar]);

  // Escuta evento customizado, storage, foco da janela e Realtime do Supabase
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleProfileUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<{
        userId?: string;
        fullName?: string | null;
        avatarUrl?: string | null;
        xp?: number;
      }>;
      const eventUserId = customEvent.detail?.userId;
      if (!eventUserId || String(eventUserId) === String(userId)) {
        setProfile((prev) => {
          if (!prev) return prev;
          const nextName =
            customEvent.detail?.fullName !== undefined
              ? String(customEvent.detail.fullName || "").trim() || prev.full_name
              : prev.full_name;
          const nextAvatar =
            customEvent.detail?.avatarUrl !== undefined
              ? customEvent.detail.avatarUrl || null
              : prev.avatar_url;
          const nextXp =
            typeof customEvent.detail?.xp === "number"
              ? Math.max(0, customEvent.detail.xp)
              : prev.xp;
          const progress = getXpProgress(nextXp);
          return {
            ...prev,
            full_name: nextName,
            avatar_url: nextAvatar,
            xp: nextXp,
            level: progress.level,
          };
        });
        setReloadNonce((n) => n + 1);
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (!event.key) {
        setReloadNonce((n) => n + 1);
        return;
      }
      if (event.key === getSelectedBadgeStorageKey(userId)) {
        setSelectedBadgeId(event.newValue);
      } else if (
        event.key.includes("profile") ||
        event.key.includes("user") ||
        event.key.includes("gioartes")
      ) {
        setReloadNonce((n) => n + 1);
      }
    };

    const handleFocusOrVisibility = () => {
      if (document.visibilityState === "visible") {
        setReloadNonce((n) => n + 1);
      }
    };

    const intervalId = window.setInterval(() => {
      setReloadNonce((n) => n + 1);
    }, 3000);

    window.addEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdated);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleFocusOrVisibility);
    document.addEventListener("visibilitychange", handleFocusOrVisibility);

    const channel = supabase
      .channel(`profile-sync-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${userId}`,
        },
        (payload) => {
          const nextRow = (payload.new || {}) as Record<string, unknown>;
          setProfile((prev) => {
            const xpNum = Number(
              nextRow.xp ?? prev?.xp ?? (fallbackXp > 0 ? fallbackXp : 0)
            );
            const lvlNum = Number(
              nextRow.level ?? getXpProgress(xpNum).level
            );
            return {
              id: String(nextRow.id || userId),
              full_name:
                String(nextRow.full_name || "").trim() ||
                prev?.full_name ||
                fallbackName?.trim() ||
                "Membro do Atelier",
              email:
                typeof nextRow.email === "string"
                  ? nextRow.email
                  : prev?.email ?? null,
              role:
                typeof nextRow.role === "string"
                  ? nextRow.role
                  : prev?.role ?? null,
              is_admin:
                typeof nextRow.is_admin === "boolean"
                  ? nextRow.is_admin
                  : prev?.is_admin ?? null,
              avatar_url:
                (typeof nextRow.avatar_url === "string" &&
                  nextRow.avatar_url) ||
                prev?.avatar_url ||
                fallbackAvatar ||
                null,
              xp: xpNum,
              level: lvlNum,
            };
          });
        }
      )
      .subscribe();

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdated);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleFocusOrVisibility);
      document.removeEventListener("visibilitychange", handleFocusOrVisibility);
      void supabase.removeChannel(channel);
    };
  }, [userId, fallbackName, fallbackAvatar, fallbackXp]);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading((prev) => (profile ? prev : true));
      try {
        const { data } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", userId)
          .maybeSingle();

        if (!active) return;

        if (data) {
          const row = data as Record<string, unknown>;
          const xpNum = Number(
            row.xp ?? (fallbackXp > 0 ? fallbackXp : 0)
          );
          const resolvedName =
            String(row.full_name || "").trim() ||
            fallbackName?.trim() ||
            "Membro do Atelier";
          const resolvedAvatar =
            (typeof row.avatar_url === "string" && row.avatar_url) ||
            fallbackAvatar ||
            null;

          setProfile((prev) => {
            if (
              prev &&
              prev.id === String(row.id) &&
              prev.full_name === resolvedName &&
              prev.avatar_url === resolvedAvatar &&
              prev.xp === xpNum &&
              prev.level === Number(row.level ?? getXpProgress(xpNum).level)
            ) {
              return prev;
            }
            return {
              id: String(row.id),
              full_name: resolvedName,
              email: typeof row.email === "string" ? row.email : null,
              role: typeof row.role === "string" ? row.role : null,
              is_admin:
                typeof row.is_admin === "boolean" ? row.is_admin : null,
              avatar_url: resolvedAvatar,
              xp: xpNum,
              level: Number(row.level ?? getXpProgress(xpNum).level),
            };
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
  }, [userId, fallbackName, fallbackAvatar, fallbackXp, reloadNonce]);

  if (loading && !profile) {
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

  const displayedName =
    profile.full_name || fallbackName?.trim() || "Membro do Atelier";
  const displayedAvatar = profile.avatar_url ?? fallbackAvatar ?? null;
  const displayedXp =
    typeof fallbackXp === "number" && fallbackXp > 0
      ? fallbackXp
      : profile.xp;

  const progress = getXpProgress(displayedXp);
  const frame = getFrameByLevel(progress.level);
  const unlockedBadges = getUnlockedBadges(progress.level);
  const isAdmin = isProfileAdminAccount({
    userId: profile.id,
    email: profile.email,
    role: profile.role,
    isAdmin: profile.is_admin,
  });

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
  const totalXp = Math.max(0, Number(displayedXp ?? progress.currentXp ?? 0));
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
      {/* Cabeçalho com moldura + selo de Administrador + badge em destaque */}
      <div
        className={isAdmin ? "admin-profile-ring" : undefined}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "18px",
          flexWrap: "wrap",
          padding: "18px 20px",
          borderRadius: "16px",
          background: isAdmin
            ? "linear-gradient(135deg, #fffdf7 0%, #f5efe0 100%)"
            : "linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)",
          border: isAdmin ? "1px solid #d4af37" : "1px solid #dbeafe",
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
          <div
            className={isAdmin ? "admin-profile-ring" : undefined}
            style={{ borderRadius: "50%" }}
          >
            <AvatarWithFrame
              src={displayedAvatar}
              name={displayedName}
              level={progress.level}
              size="lg"
            />
          </div>

          <div style={{ flex: 1, minWidth: "180px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                flexWrap: "wrap",
                marginBottom: "6px",
              }}
            >
              <h1
                style={{
                  fontSize: "1.18rem",
                  fontWeight: 800,
                  color: "#0f172a",
                  letterSpacing: "-0.01em",
                  margin: 0,
                }}
              >
                {displayedName}
              </h1>
              {isAdmin && <AdminProfileBadge />}
            </div>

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
            border: isAdmin ? "1px solid #d4af37" : "1px solid #cbd5e1",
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
              : `Faltam ${remainingXp.toLocaleString("pt-BR")} EXP para o Nível ${progress.level + 1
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
