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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4 text-slate-100">
      {/* Ambient tactical glow orbs */}
      <div className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-amber-500/12 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-1/4 h-80 w-80 rounded-full bg-sky-500/12 blur-3xl" />

      <div className="bastion-panel relative w-full max-w-md rounded-2xl p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3.5 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/60 bg-gradient-to-br from-amber-500/30 via-amber-500/15 to-slate-950 text-amber-300 shadow-[0_0_28px_rgba(245,158,11,0.35)]">
            <Zap className="h-9 w-9 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]" />
          </div>
          <h1 className="bg-gradient-to-b from-white via-slate-100 to-slate-400 bg-clip-text text-4xl font-black tracking-widest text-transparent">
            BASTION RAID
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Строй энергосеть, обороняй Ядро и отключай базы соперников
          </p>
        </div>

        <div className="mb-6 grid grid-cols-3 gap-2 rounded-xl border border-slate-600/50 bg-slate-950/75 p-3 text-center text-xs shadow-inner">
          <div className="rounded-lg bg-slate-900/80 py-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Кубки</div>
            <div className="mt-1 flex items-center justify-center gap-1 text-base font-extrabold text-emerald-400">
              <Trophy className="h-4 w-4" />
              {profile.trophies}
            </div>
          </div>
          <div className="rounded-lg bg-slate-900/80 py-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Сплав</div>
            <div className="mt-1 text-base font-extrabold text-amber-400">{profile.alloy}</div>
          </div>
          <div className="rounded-lg bg-slate-900/80 py-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Кристаллы</div>
            <div className="mt-1 text-base font-extrabold text-sky-400">{profile.crystal}</div>
          </div>
        </div>

        <div className="space-y-3">
          <button
            onClick={onPlay}
            className="bastion-btn-amber flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-black uppercase tracking-wide"
          >
            <Play className="h-4 w-4 fill-current" />
            Моя база
          </button>
          <button
            onClick={onRaid}
            className="bastion-btn-rose flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold uppercase tracking-wide"
          >
            <Swords className="h-4 w-4" />
            В рейд
          </button>
          <button
            onClick={onPractice}
            className="bastion-btn-sky flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold uppercase tracking-wide"
          >
            Обучающий бой (тренировка)
          </button>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              onClick={onTutorial}
              className="bastion-btn-surface flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-100"
            >
              <GraduationCap className="h-4 w-4 text-sky-400" />
              Обучение
            </button>
            <button
              onClick={onLegend}
              className="bastion-btn-surface flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-100"
            >
              <BookOpen className="h-4 w-4 text-amber-400" />
              Справочник
            </button>
          </div>
          <div className="mt-3 border-t border-slate-700/60 pt-3.5">
            <div className="mb-1.5 text-[11px] font-semibold text-slate-300">Атака по коду / ссылке</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value);
                  if (codeError) setCodeError(null);
                }}
                placeholder="BR1:... или ?base=..."
                className="min-w-0 flex-1 rounded-xl border border-slate-600/80 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400/50"
              />
              <button
                onClick={handleAttackCode}
                className="bastion-btn-amber shrink-0 rounded-xl px-4 py-2 text-xs font-extrabold"
              >
                Напасть
              </button>
            </div>
            {codeError && <div className="mt-1.5 text-[11px] font-medium text-rose-400">{codeError}</div>}
          </div>
        </div>
      </div>
    </div>
  );
});
