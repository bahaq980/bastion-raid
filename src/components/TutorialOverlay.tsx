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
              <div className="relative mx-auto h-40 w-full max-w-[320px] rounded-lg border border-slate-800 bg-[#0b0f17] p-2">
                <svg viewBox="0 0 300 132" className="h-full w-full">
                  <defs>
                    <pattern id="tut-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1e293b" strokeWidth="0.7" />
                    </pattern>
                  </defs>
                  <rect width="300" height="132" fill="url(#tut-grid)" opacity="0.65" />

                  {/* Power lines */}
                  <line
                    x1="54"
                    y1="62"
                    x2="146"
                    y2="62"
                    stroke={relayBroken ? '#475569' : '#f59e0b'}
                    strokeWidth="2.8"
                    strokeDasharray={relayBroken ? '5 4' : undefined}
                  />
                  <line
                    x1="146"
                    y1="62"
                    x2="242"
                    y2="32"
                    stroke={relayBroken ? '#475569' : '#f59e0b'}
                    strokeWidth="2.8"
                    strokeDasharray={relayBroken ? '5 4' : undefined}
                  />
                  <line
                    x1="146"
                    y1="62"
                    x2="242"
                    y2="92"
                    stroke={relayBroken ? '#475569' : '#f59e0b'}
                    strokeWidth="2.8"
                    strokeDasharray={relayBroken ? '5 4' : undefined}
                  />

                  {/* Core (octagonal reactor) */}
                  <g transform="translate(30, 38) scale(2)">
                    <polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8" fill="#111827" stroke="#f59e0b" strokeWidth="1.6" />
                    <circle cx="12" cy="12" r="5" fill="none" stroke="#10b981" strokeWidth="1.3" strokeDasharray="3 2" />
                    <circle cx="12" cy="12" r="2.5" fill="#f59e0b" />
                  </g>
                  <text x="54" y="96" textAnchor="middle" fill="#fbbf24" fontSize="9.5" fontWeight="600">
                    Ядро
                  </text>

                  {/* Relay (transformer coil) */}
                  <g transform="translate(124, 40) scale(1.83)" opacity={relayBroken ? 0.38 : 1}>
                    <circle cx="12" cy="12" r="6.2" fill="#0f172a" stroke={relayBroken ? '#ef4444' : '#f59e0b'} strokeWidth="1.8" />
                    <path d="M4 12H20M12 4V20" stroke={relayBroken ? '#ef4444' : '#fbbf24'} strokeWidth="1.8" />
                    <circle cx="12" cy="12" r="2.4" fill={relayBroken ? '#ef4444' : '#10b981'} />
                  </g>
                  {relayBroken && (
                    <g transform="translate(146, 62)">
                      <line x1="-10" y1="-10" x2="10" y2="10" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" />
                      <line x1="10" y1="-10" x2="-10" y2="10" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" />
                    </g>
                  )}
                  <text x="146" y="96" textAnchor="middle" fill={relayBroken ? '#f87171' : '#fbbf24'} fontSize="9.5" fontWeight="600">
                    {relayBroken ? 'Сломлено' : 'Реле'}
                  </text>

                  {/* Top weapon: Twin-barrel Turret */}
                  <g transform="translate(222, 12) scale(1.66)" opacity={relayBroken ? 0.35 : 1}>
                    <rect x="5" y="5" width="14" height="14" rx="2" fill="#111827" stroke={relayBroken ? '#ef4444' : '#10b981'} strokeWidth="1.7" />
                    <rect x="12" y="8.5" width="8" height="2.2" fill={relayBroken ? '#64748b' : '#10b981'} />
                    <rect x="12" y="13.3" width="8" height="2.2" fill={relayBroken ? '#64748b' : '#10b981'} />
                    <circle cx="12" cy="12" r="4" fill={relayBroken ? '#475569' : '#10b981'} />
                  </g>
                  {relayBroken && (
                    <g transform="translate(235, 13)">
                      <circle cx="7" cy="7" r="7" fill="#0f172a" stroke="#ef4444" strokeWidth="1.4" />
                      <path d="M8 2.5L4.5 7.5H7L6 11.5L9.5 6.5H7L8 2.5Z" fill="#94a3b8" />
                      <line x1="2.5" y1="2.5" x2="11.5" y2="11.5" stroke="#ef4444" strokeWidth="1.6" strokeLinecap="round" />
                    </g>
                  )}
                  <text x="242" y="56" textAnchor="middle" fill={relayBroken ? '#f87171' : '#6ee7b7'} fontSize="9" fontWeight="600">
                    Пулемёт
                  </text>

                  {/* Bottom weapon: Laser Rail */}
                  <g transform="translate(222, 72) scale(1.66)" opacity={relayBroken ? 0.35 : 1}>
                    <polygon points="20,12 5,5 8,12 5,19" fill="#111827" stroke={relayBroken ? '#ef4444' : '#ec4899'} strokeWidth="1.8" />
                    <circle cx="11" cy="12" r="2.2" fill={relayBroken ? '#475569' : '#38bdf8'} />
                  </g>
                  {relayBroken && (
                    <g transform="translate(235, 73)">
                      <circle cx="7" cy="7" r="7" fill="#0f172a" stroke="#ef4444" strokeWidth="1.4" />
                      <path d="M8 2.5L4.5 7.5H7L6 11.5L9.5 6.5H7L8 2.5Z" fill="#94a3b8" />
                      <line x1="2.5" y1="2.5" x2="11.5" y2="11.5" stroke="#ef4444" strokeWidth="1.6" strokeLinecap="round" />
                    </g>
                  )}
                  <text x="242" y="116" textAnchor="middle" fill={relayBroken ? '#f87171' : '#f9a8d4'} fontSize="9" fontWeight="600">
                    Лазер
                  </text>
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
