import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { EntityIcon } from './EntityIcon';

interface TutorialOverlayProps {
  onComplete: () => void;
  onSkip: () => void;
  onStartPractice?: () => void;
}

const STEPS = [
  {
    title: 'Цель игры',
    text: 'Защищай своё Ядро (core) и нападай на базы других игроков, чтобы забирать Сплав, Кристаллы и Кубки.',
    icons: ['core', 'storage'],
  },
  {
    title: 'Защита и энергосеть',
    text: 'Турели стреляют только в радиусе 3 клеток от Ядра или активного Реле. Прикрывай Реле стенами и ставь скрытые ЭМ-мины.',
    icons: ['relay', 'turret', 'wall', 'mine'],
  },
  {
    title: 'Управление на базе',
    text: 'Выбери постройку в нижней панели и кликни по клетке. Клик по стоящему зданию открывает «Улучшить / Переместить / Удалить». Красная внешняя рамка — запретная зона.',
    icons: ['mortar', 'laser'],
  },
  {
    title: 'Как проводить рейд',
    text: 'Нажми «В атаку!», выбери соперника и изучи базу (15 сек). Ищи уязвимое Реле — его снос отключит целый сектор турелей.',
    icons: ['relay', 'turret'],
  },
  {
    title: 'Армия и способности',
    text: 'Высаживай юнитов в красной зоне (бюджет 20 слотов: Штурмовик, Подрывник ×3 по стенам, Танк, Дрон летает над стенами) и используй EMP и Дым в нужный момент.',
    icons: ['trooper', 'sapper', 'tank', 'drone', 'emp', 'smoke'],
  },
];

export const TutorialOverlay: React.FC<TutorialOverlayProps> = React.memo(({
  onComplete,
  onSkip,
  onStartPractice,
}) => {
  const [step, setStep] = useState(0);
  const [relayBroken, setRelayBroken] = useState(false);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSkip();
      } else if (e.key === 'Enter' || e.key === 'ArrowRight') {
        if (isLast) onComplete();
        else setStep((s) => Math.min(STEPS.length - 1, s + 1));
      } else if (e.key === 'ArrowLeft') {
        setStep((s) => Math.max(0, s - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLast, onComplete, onSkip]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-slate-900/95 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <span className="rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-xs font-bold text-sky-300">
            Обучение {step + 1}/{STEPS.length}
          </span>
          <button
            onClick={onSkip}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            Пропустить
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mb-5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-sky-400 transition-all duration-300"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="mb-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          {step === 1 ? (
            <div className="space-y-2.5">
              <div className="relative mx-auto h-36 w-full max-w-[280px] rounded-lg border border-slate-800 bg-[#0b0f17] p-2">
                <svg viewBox="0 0 280 120" className="h-full w-full">
                  {/* Power lines */}
                  <line
                    x1="50"
                    y1="60"
                    x2="135"
                    y2="60"
                    stroke={relayBroken ? '#334155' : '#f59e0b'}
                    strokeWidth="2.5"
                    strokeDasharray={relayBroken ? '4 4' : undefined}
                  />
                  <line
                    x1="135"
                    y1="60"
                    x2="225"
                    y2="25"
                    stroke={relayBroken ? '#334155' : '#f59e0b'}
                    strokeWidth="2.5"
                    strokeDasharray={relayBroken ? '4 4' : undefined}
                  />
                  <line
                    x1="135"
                    y1="60"
                    x2="225"
                    y2="95"
                    stroke={relayBroken ? '#334155' : '#f59e0b'}
                    strokeWidth="2.5"
                    strokeDasharray={relayBroken ? '4 4' : undefined}
                  />
                  {/* Core */}
                  <circle cx="50" cy="60" r="16" fill="#111827" stroke="#f59e0b" strokeWidth="2" />
                  <text x="50" y="64" textAnchor="middle" fill="#f59e0b" fontSize="9" fontWeight="bold">
                    CORE
                  </text>
                  {/* Relay */}
                  <circle
                    cx="135"
                    cy="60"
                    r="14"
                    fill="#0f172a"
                    stroke={relayBroken ? '#ef4444' : '#f59e0b'}
                    strokeWidth="2"
                    opacity={relayBroken ? 0.45 : 1}
                  />
                  <text x="135" y="63" textAnchor="middle" fill={relayBroken ? '#ef4444' : '#fbbf24'} fontSize="8" fontWeight="bold">
                    {relayBroken ? '✕' : 'RELAY'}
                  </text>
                  {/* Turrets */}
                  {[25, 95].map((ty, idx) => (
                    <g key={idx} opacity={relayBroken ? 0.4 : 1}>
                      <rect
                        x="212"
                        y={ty - 12}
                        width="26"
                        height="24"
                        rx="4"
                        fill="#111827"
                        stroke={relayBroken ? '#ef4444' : '#10b981'}
                        strokeWidth="2"
                      />
                      <text
                        x="225"
                        y={ty + 4}
                        textAnchor="middle"
                        fill={relayBroken ? '#ef4444' : '#10b981'}
                        fontSize="10"
                        fontWeight="bold"
                      >
                        {relayBroken ? '⚡✕' : 'T'}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  {relayBroken ? 'Реле уничтожено — турели обесточены!' : 'Цепь активна: Ядро → Реле → Турели'}
                </span>
                <button
                  onClick={() => setRelayBroken((b) => !b)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    relayBroken
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'bg-rose-600 text-white hover:bg-rose-500'
                  }`}
                >
                  {relayBroken ? 'Восстановить' : 'Сломать Реле'}
                </button>
              </div>
              <ul className="space-y-1 border-t border-slate-800 pt-2 text-[11px] text-slate-300">
                <li>1. Ядро питает радиус 3 клетки; потеря Ядра = мгновенно 2★.</li>
                <li>2. Реле продлевает сеть ещё на 3 клетки, но это слабое звено.</li>
                <li>3. Прикрывай Реле стенами или дублируй питание с двух сторон.</li>
              </ul>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3 py-1">
              {current.icons.map((id) => (
                <div key={id} className="rounded-lg border border-slate-800 bg-slate-900 p-2">
                  <EntityIcon id={id} size={32} />
                </div>
              ))}
            </div>
          )}
        </div>

        <h3 className="text-lg font-bold text-white">{current.title}</h3>
        <p className="mt-2 min-h-[60px] text-sm leading-relaxed text-slate-300">{current.text}</p>

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Назад
          </button>

          {isLast ? (
            <div className="flex items-center gap-2">
              {onStartPractice && (
                <button
                  onClick={onStartPractice}
                  className="flex items-center gap-1.5 rounded-xl border border-sky-500/50 bg-sky-600/20 px-4 py-2 text-xs font-bold text-sky-300 hover:bg-sky-600/30"
                >
                  Обучающий бой
                </button>
              )}
              <button
                onClick={onComplete}
                className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Начать игру
              </button>
            </div>
          ) : (
            <button
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="flex items-center gap-1 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500"
            >
              Далее
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
});
