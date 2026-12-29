export interface LevelFrameConfig {
  id: string;
  name: string;
  minLevel: number;
  description: string;
  visualKey:
    | "bronze"
    | "prata"
    | "ouro"
    | "platina"
    | "esmeralda"
    | "diamante"
    | "transcendente";
}

export interface BadgeConfig {
  id: string;
  levelRequired: number;
  title: string;
  description: string;
  chipClass: string;
  accentColor: string;
  bgTint: string;
}

export type BadgeMilestone = BadgeConfig;

export const MAX_LEVEL = 15;

/** EXP acumulado total necessário para alcançar cada nível (índice = nível 0..15). */
export const LEVEL_XP_THRESHOLDS: number[] = [
  0,     // Nível 0
  1000,  // Nível 1
  2100,  // Nível 2
  3300,  // Nível 3
  4600,  // Nível 4
  6000,  // Nível 5
  7500,  // Nível 6
  9100,  // Nível 7
  10800, // Nível 8
  12600, // Nível 9
  14500, // Nível 10
  16500, // Nível 11
  18600, // Nível 12
  22000, // Nível 13
  25000, // Nível 14
  30000, // Nível 15
];

export function getXpStepForLevel(targetLevel: number): number {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(targetLevel)));
  return LEVEL_XP_THRESHOLDS[clamped] - LEVEL_XP_THRESHOLDS[clamped - 1];
}

export function getCumulativeXpForLevel(level: number): number {
  const clamped = Math.max(0, Math.min(MAX_LEVEL, Math.floor(level)));
  return LEVEL_XP_THRESHOLDS[clamped];
}

export const XP_REWARDS = {
  like_post: 50,
  comment_post: 100,
  reply_comment: 75,
  like_comment: 25,
  daily_visit: 30,
  create_post: 150,
  likePost: 50,
  commentPost: 100,
  replyComment: 75,
  likeComment: 25,
} as const;

export const LEVEL_FRAMES: LevelFrameConfig[] = [
  {
    id: "iniciado",
    name: "Iniciado",
    minLevel: 0,
    description: "Primeiros passos no atelier e na jornada criativa.",
    visualKey: "bronze",
  },
  {
    id: "consagrado",
    name: "Consagrado",
    minLevel: 2,
    description: "Presença constante e participação ativa na comunidade.",
    visualKey: "prata",
  },
  {
    id: "iluminado",
    name: "Iluminado",
    minLevel: 5,
    description: "Trajetória sólida acompanhando obras e criações.",
    visualKey: "ouro",
  },
  {
    id: "ascendente",
    name: "Ascendente",
    minLevel: 7,
    description: "Sintonia elevada com as artes, símbolos e processos.",
    visualKey: "platina",
  },
  {
    id: "guardiao",
    name: "Guardião",
    minLevel: 11,
    description: "Referência constante de apoio e troca no atelier.",
    visualKey: "esmeralda",
  },
  {
    id: "celestial",
    name: "Celestial",
    minLevel: 14,
    description: "Domínio avançado na jornada de níveis do atelier.",
    visualKey: "diamante",
  },
  {
    id: "transcendente",
    name: "Transcendente",
    minLevel: 15,
    description: "Ápice da jornada com a energia dos 7 chakras.",
    visualKey: "transcendente",
  },
];

export const BADGE_MILESTONES: BadgeConfig[] = [
  {
    id: "serafim",
    levelRequired: 1,
    title: "Serafim",
    description: "Conquistada ao alcançar o Nível 1.",
    chipClass: "badge-chip-serafim",
    accentColor: "#b45309",
    bgTint: "#fef3c7",
  },
  {
    id: "querubim",
    levelRequired: 2,
    title: "Querubim",
    description: "Conquistada ao alcançar o Nível 2.",
    chipClass: "badge-chip-querubim",
    accentColor: "#92400e",
    bgTint: "#ffedd5",
  },
  {
    id: "ofanim",
    levelRequired: 3,
    title: "Ofanim",
    description: "Conquistada ao alcançar o Nível 3.",
    chipClass: "badge-chip-ofanim",
    accentColor: "#a16207",
    bgTint: "#fef9c3",
  },
  {
    id: "dominio",
    levelRequired: 5,
    title: "Domínio",
    description: "Conquistada ao alcançar o Nível 5.",
    chipClass: "badge-chip-dominio",
    accentColor: "#047857",
    bgTint: "#d1fae5",
  },
  {
    id: "anjo",
    levelRequired: 7,
    title: "Anjo",
    description: "Conquistada ao alcançar o Nível 7.",
    chipClass: "badge-chip-anjo",
    accentColor: "#0f766e",
    bgTint: "#ccfbf1",
  },
  {
    id: "arcanjo",
    levelRequired: 9,
    title: "Arcanjo",
    description: "Conquistada ao alcançar o Nível 9.",
    chipClass: "badge-chip-arcanjo",
    accentColor: "#059669",
    bgTint: "#a7f3d0",
  },
  {
    id: "rafael",
    levelRequired: 11,
    title: "Rafael",
    description: "Conquistada ao alcançar o Nível 11.",
    chipClass: "badge-chip-rafael",
    accentColor: "#0369a1",
    bgTint: "#e0f2fe",
  },
  {
    id: "uriel",
    levelRequired: 13,
    title: "Uriel",
    description: "Conquistada ao alcançar o Nível 13.",
    chipClass: "badge-chip-uriel",
    accentColor: "#1d4ed8",
    bgTint: "#dbeafe",
  },
  {
    id: "mikael",
    levelRequired: 14,
    title: "Mikael",
    description: "Conquistada ao alcançar o Nível 14.",
    chipClass: "badge-chip-mikael",
    accentColor: "#1e40af",
    bgTint: "#e0e7ff",
  },
  {
    id: "metatron",
    levelRequired: 15,
    title: "Metatron",
    description: "Conquistada ao alcançar o Nível Máximo.",
    chipClass: "badge-chip-metatron",
    accentColor: "#7e22ce",
    bgTint: "#f3e8ff",
  },
];

export function calculateLevelFromXp(xp: number): number {
  const safeXp = Math.max(0, Number(xp) || 0);
  let level = 0;

  for (let lvl = 1; lvl <= MAX_LEVEL; lvl += 1) {
    if (safeXp >= LEVEL_XP_THRESHOLDS[lvl]) {
      level = lvl;
    } else {
      break;
    }
  }

  return level;
}

export function getXpProgress(xp: number) {
  const safeXp = Math.max(0, Number(xp) || 0);
  const level = calculateLevelFromXp(safeXp);
  const isMaxLevel = level >= MAX_LEVEL;

  const currentLevelXp = LEVEL_XP_THRESHOLDS[level];
  const nextLevelXp = isMaxLevel
    ? LEVEL_XP_THRESHOLDS[MAX_LEVEL]
    : LEVEL_XP_THRESHOLDS[level + 1];

  const xpNeededForNextStep = isMaxLevel
    ? getXpStepForLevel(MAX_LEVEL)
    : Math.max(1, nextLevelXp - currentLevelXp);

  const gainedInLevel = isMaxLevel
    ? xpNeededForNextStep
    : Math.max(0, safeXp - currentLevelXp);

  const xpRemaining = isMaxLevel ? 0 : Math.max(0, nextLevelXp - safeXp);

  const progressPercent = isMaxLevel
    ? 100
    : Math.min(
        100,
        Math.max(0, Math.round((gainedInLevel / xpNeededForNextStep) * 100))
      );

  return {
    level,
    isMaxLevel,
    currentXp: safeXp,
    currentLevelXp,
    nextLevelXp,
    gainedInLevel,
    xpNeededForNextStep,
    xpRemaining,
    progressPercent,
  };
}

export function getFrameByLevel(level: number): LevelFrameConfig {
  const safeLevel = Math.max(0, Number(level) || 0);
  let selected = LEVEL_FRAMES[0];

  for (const frame of LEVEL_FRAMES) {
    if (safeLevel >= frame.minLevel) {
      selected = frame;
    }
  }

  return selected;
}

export function getUnlockedBadges(level: number): BadgeConfig[] {
  const safeLevel = Math.max(0, Number(level) || 0);
  return BADGE_MILESTONES.filter((badge) => safeLevel >= badge.levelRequired);
}

export function getCurrentBadge(level: number): BadgeConfig | null {
  const unlocked = getUnlockedBadges(level);
  if (unlocked.length === 0) return null;
  return unlocked[unlocked.length - 1];
}

export function getHighestUnlockedBadge(level: number): BadgeConfig | null {
  return getCurrentBadge(level);
}

export function getNewlyUnlockedBadges(
  oldLevel: number,
  newLevel: number
): BadgeConfig[] {
  const prevLevel = Math.max(0, Number(oldLevel) || 0);
  const nextLevel = Math.max(0, Number(newLevel) || 0);
  if (nextLevel <= prevLevel) return [];

  return BADGE_MILESTONES.filter(
    (badge) =>
      badge.levelRequired > prevLevel && badge.levelRequired <= nextLevel
  );
}
