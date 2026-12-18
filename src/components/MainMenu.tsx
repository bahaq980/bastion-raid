import React, { useState } from 'react';
import { BookOpen, GraduationCap, Play, Swords, Trophy, Zap } from 'lucide-react';
import type { PlayerProfile } from '../game/types';

interface MainMenuProps {
  profile: PlayerProfile;
  onPlay: () => void;
  onRaid: () => void;
  onPractice: () => void;
  onTutorial: () => void;
  onLegend: () => void;
  onChallengeCode: (code: string) => string | null;
}

export const MainMenu: React.FC<MainMenuProps> = React.memo(({
  profile,
  onPlay,
  onRaid,
  onPractice,
  onTutorial,
  onLegend,
  onChallengeCode,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const handleAttackCode = () => {
    const err = onChallengeCode(codeInput);
    setCodeError(err);
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0b0f17] p-4 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-700/70 bg-slate-900/80 p-6 shadow-2xl backdrop-blur-md sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-400">
            <Zap className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-wider text-white">BASTION RAID</h1>
          <p className="mt-2 text-sm text-slate-400">
            Строй энергосеть, обороняй Ядро и отключай базы соперников
          </p>
        </div>

        <div className="mb-6 grid grid-cols-3 gap-2 rounded-xl border border-slate-700/70 bg-slate-950/70 p-3 text-center text-xs">
          <div>
            <div className="text-slate-400">Кубки</div>
            <div className="mt-1 flex items-center justify-center gap-1 text-sm font-bold text-emerald-400">
              <Trophy className="h-3.5 w-3.5" />
              {profile.trophies}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Сплав</div>
            <div className="mt-1 text-sm font-bold text-sky-400">{profile.alloy}</div>
          </div>
          <div>
            <div className="text-slate-400">Кристаллы</div>
            <div className="mt-1 text-sm font-bold text-amber-400">{profile.crystal}</div>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            onClick={onPlay}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-950/40 hover:from-amber-400 hover:to-amber-300"
          >
            <Play className="h-4 w-4 fill-current" />
            Моя база
          </button>
          <button
            onClick={onRaid}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-600/20 px-4 py-2.5 text-sm font-semibold text-rose-200 hover:bg-rose-600/30"
          >
            <Swords className="h-4 w-4" />
            В рейд
          </button>
          <button
            onClick={onPractice}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-600/15 px-4 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-600/25"
          >
            Обучающий бой (тренировка)
          </button>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              onClick={onTutorial}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-800/80 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700/80"
            >
              <GraduationCap className="h-4 w-4 text-sky-400" />
              Обучение
            </button>
            <button
              onClick={onLegend}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-800/80 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700/80"
            >
              <BookOpen className="h-4 w-4 text-amber-400" />
              Справочник
            </button>
          </div>
          <div className="mt-3 border-t border-slate-800 pt-3">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Атака по коду / ссылке</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value);
                  if (codeError) setCodeError(null);
                }}
                placeholder="BR1:... или ?base=..."
                className="min-w-0 flex-1 rounded-xl border border-slate-700/70 bg-slate-950/80 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <button
                onClick={handleAttackCode}
                className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Напасть
              </button>
            </div>
            {codeError && <div className="mt-1 text-[11px] text-rose-400">{codeError}</div>}
          </div>
        </div>
      </div>
    </div>
  );
});
