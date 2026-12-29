import React from "react";
import { getXpProgress, getFrameByLevel, getCurrentBadge } from "../lib/levelSystem";

interface LevelProgressBarProps {
  xp: number;
  compact?: boolean;
}

export const LevelProgressBar: React.FC<LevelProgressBarProps> = ({
  xp,
  compact = false,
}) => {
  const progress = getXpProgress(xp);
  const frame = getFrameByLevel(progress.level);
  const currentBadge = getCurrentBadge(progress.level);

  return (
    <div className="w-full rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-slate-800">
          <span>Nível {progress.level}</span>
          <span className="text-slate-400">•</span>
          <span className="text-slate-600">{frame.name}</span>
          {currentBadge && (
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${currentBadge.chipClass}`}
            >
              {currentBadge.title}
            </span>
          )}
        </div>

        <div className="font-medium text-slate-600">
          {progress.isMaxLevel ? (
            <span>Nível Máximo ({progress.currentXp.toLocaleString("pt-BR")} EXP)</span>
          ) : (
            <span>
              {progress.currentXp.toLocaleString("pt-BR")} /{" "}
              {progress.nextLevelXp.toLocaleString("pt-BR")} EXP ({progress.progressPercent}%)
            </span>
          )}
        </div>
      </div>

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-500 via-emerald-500 to-sky-500 transition-all duration-500"
          style={{ width: `${progress.progressPercent}%` }}
        />
      </div>

      {!compact && (
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            {progress.isMaxLevel
              ? "Você atingiu o topo da jornada artística."
              : `Faltam ${progress.xpRemaining.toLocaleString("pt-BR")} EXP para o Nível ${
                  progress.level + 1
                }`}
          </span>
          <span>Máx: Nível 15</span>
        </div>
      )}
    </div>
  );
};
