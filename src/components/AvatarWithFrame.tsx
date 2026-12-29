import React from "react";
import { getFrameByLevel, type LevelFrameConfig } from "../lib/levelSystem";
import { DEFAULT_USER_AVATAR } from "../services/database";

export type AvatarFrameSize = "xs" | "sm" | "md" | "lg";

interface AvatarWithFrameProps {
  src?: string | null;
  name: string;
  level: number;
  size?: AvatarFrameSize;
  onClick?: () => void;
  className?: string;
}

const SIZE_MAP: Record<
  AvatarFrameSize,
  { box: number; padding: number; fontSize: string }
> = {
  xs: { box: 28, padding: 2, fontSize: "0.72rem" },
  sm: { box: 38, padding: 3, fontSize: "0.85rem" },
  md: { box: 56, padding: 4, fontSize: "1.1rem" },
  lg: { box: 92, padding: 5, fontSize: "1.6rem" },
};

interface FrameVisualStyle {
  ringBackground: string;
  outerGlow: string;
  innerBorder: string;
  accentRingColor: string;
  tier: number;
}

const CHAKRA_SPECTRUM =
  "#dc2626, #f97316, #facc15, #22c55e, #0ea5e9, #4f46e5, #a855f7, #dc2626";

function getFrameVisualStyle(frame: LevelFrameConfig): FrameVisualStyle {
  switch (frame.visualKey) {
    case "transcendente":
      return {
        ringBackground: `conic-gradient(from 180deg, ${CHAKRA_SPECTRUM})`,
        outerGlow:
          "0 0 0 2px rgba(168, 85, 247, 0.35), 0 8px 24px rgba(79, 70, 229, 0.38)",
        innerBorder: "2px solid #ffffff",
        accentRingColor: "rgba(168, 85, 247, 0.65)",
        tier: 5,
      };

    case "diamante":
      return {
        ringBackground:
          "linear-gradient(135deg, #7dd3fc 0%, #3b82f6 34%, #1d4ed8 62%, #6366f1 84%, #bae6fd 100%)",
        outerGlow:
          "0 0 0 2px rgba(96, 165, 250, 0.52), 0 8px 22px rgba(37, 99, 235, 0.45)",
        innerBorder: "2px solid #eff6ff",
        accentRingColor: "rgba(125, 211, 252, 0.75)",
        tier: 4,
      };

    case "esmeralda":
      return {
        ringBackground:
          "linear-gradient(135deg, #6ee7b7 0%, #059669 38%, #064e3b 72%, #34d399 100%)",
        outerGlow:
          "0 0 0 2px rgba(52, 211, 153, 0.42), 0 6px 18px rgba(5, 150, 105, 0.36)",
        innerBorder: "2px solid #ecfdf5",
        accentRingColor: "rgba(52, 211, 153, 0.65)",
        tier: 3,
      };

    case "platina":
      return {
        ringBackground:
          "linear-gradient(135deg, #67e8f9 0%, #0e7490 42%, #155e75 72%, #38bdf8 100%)",
        outerGlow:
          "0 0 0 2px rgba(34, 211, 238, 0.35), 0 6px 16px rgba(14, 116, 144, 0.35)",
        innerBorder: "2px solid #ecfeff",
        accentRingColor: "rgba(34, 211, 238, 0.55)",
        tier: 3,
      };

    case "ouro":
      return {
        ringBackground:
          "linear-gradient(135deg, #fef08a 0%, #eab308 42%, #ca8a04 78%, #fef9c3 100%)",
        outerGlow:
          "0 0 0 2px rgba(234, 179, 8, 0.32), 0 6px 14px rgba(202, 138, 4, 0.28)",
        innerBorder: "2px solid #fffbeb",
        accentRingColor: "rgba(234, 179, 8, 0.5)",
        tier: 3,
      };

    case "prata":
      return {
        ringBackground:
          "linear-gradient(135deg, #f8fafc 0%, #cbd5e1 45%, #94a3b8 80%, #f1f5f9 100%)",
        outerGlow:
          "0 0 0 2px rgba(148, 163, 184, 0.28), 0 4px 12px rgba(100, 116, 139, 0.22)",
        innerBorder: "2px solid #ffffff",
        accentRingColor: "rgba(148, 163, 184, 0.45)",
        tier: 2,
      };

    case "bronze":
    default:
      return {
        ringBackground:
          "linear-gradient(135deg, #fed7aa 0%, #c27838 55%, #9a3412 100%)",
        outerGlow: "0 3px 10px rgba(154, 52, 18, 0.2)",
        innerBorder: "2px solid #fff7ed",
        accentRingColor: "rgba(194, 120, 56, 0.4)",
        tier: 1,
      };
  }
}

export const AvatarWithFrame: React.FC<AvatarWithFrameProps> = ({
  src,
  name,
  level,
  size = "md",
  onClick,
  className = "",
}) => {
  const frame = getFrameByLevel(level);
  const dims = SIZE_MAP[size];
  const visual = getFrameVisualStyle(frame);
  const resolvedSrc = src && src.trim().length > 0 ? src : DEFAULT_USER_AVATAR;

  const content = (
    <span
      className={`avatar-framed-wrapper avatar-frame-tier-${visual.tier} ${className}`}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: `${dims.box}px`,
        height: `${dims.box}px`,
        padding: `${dims.padding}px`,
        borderRadius: "50%",
        background: visual.ringBackground,
        boxShadow: visual.outerGlow,
        flexShrink: 0,
        transition: "transform 0.2s ease, box-shadow 0.2s ease",
      }}
    >
      {visual.tier >= 2 && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: visual.tier >= 4 ? "-4px" : "-3px",
            borderRadius: "50%",
            border:
              visual.tier >= 4
                ? `1.5px dashed ${visual.accentRingColor}`
                : `1.5px solid ${visual.accentRingColor}`,
            pointerEvents: "none",
          }}
        />
      )}

      <span
        style={{
          position: "relative",
          display: "block",
          width: "100%",
          height: "100%",
          borderRadius: "50%",
          overflow: "hidden",
          border: visual.innerBorder,
          backgroundColor: "#e2e8f0",
        }}
      >
        <img
          src={resolvedSrc}
          alt={name}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "center top",
            display: "block",
          }}
        />
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`Abrir perfil de ${name}`}
        style={{
          background: "transparent",
          border: "none",
          padding: 0,
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "50%",
        }}
      >
        {content}
      </button>
    );
  }

  return content;
};
