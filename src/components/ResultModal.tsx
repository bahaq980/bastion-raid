import React from 'react';
import { Star, Trophy, RotateCcw, Home } from 'lucide-react';
import type { BattleResult } from '../game/types';

interface ResultModalProps {
  result: BattleResult;
  onReturnBase: () => void;
  onNewRaid: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = React.memo(({
  result,
  onReturnBase,
  onNewRaid,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 text-center">
          <h2 className="text-2xl font-bold text-white">
            {result.stars > 0 ? 'Победа в рейде!' : 'Рейд отбит'}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Разрушено {result.destructionPct}% • Время: {result.durationSec}с
          </p>
        </div>

        <div className="mb-6 flex justify-center gap-3">
          {[1, 2, 3].map((s) => (
            <Star
              key={s}
              className={`h-10 w-10 transition-transform ${
                s <= result.stars
                  ? 'fill-amber-400 text-amber-400 scale-110'
                  : 'text-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="mb-6 grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-center">
          <div>
            <div className="text-xs text-slate-400">Сплав</div>
            <div className="mt-1 text-lg font-bold text-sky-400">+{result.lootAlloy}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Кристаллы</div>
            <div className="mt-1 text-lg font-bold text-amber-400">+{result.lootCrystal}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Кубки</div>
            <div
              className={`mt-1 flex items-center justify-center gap-1 text-lg font-bold ${
                result.trophyDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              <Trophy className="h-4 w-4" />
              {result.trophyDelta >= 0 ? `+${result.trophyDelta}` : result.trophyDelta}
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onReturnBase}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 font-semibold text-slate-100 hover:bg-slate-700"
          >
            <Home className="h-4 w-4" />
            На базу
          </button>
          <button
            onClick={onNewRaid}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 font-semibold text-slate-950 hover:bg-amber-400"
          >
            <RotateCcw className="h-4 w-4" />
            Новый рейд
          </button>
        </div>
      </div>
    </div>
  );
});
