import React from 'react';
import { X, Zap } from 'lucide-react';
import { ABILITIES, BUILDINGS, UNITS } from '../game/registry';
import { EntityIcon } from './EntityIcon';

interface LegendModalProps {
  onClose: () => void;
}

export const LegendModal: React.FC<LegendModalProps> = React.memo(({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900/95 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="text-lg font-bold text-white">Справочник Bastion Raid</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-400">
            <Zap className="h-4 w-4" />
            Механика энергосети
          </div>
          Ядро питает узлы в радиусе 3 клеток, а Энергореле передают ток дальше по цепочке.
          Если отрезать Реле в бою — все зависимые турели обесточатся и перестанут стрелять.
        </div>

        <div className="space-y-4">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Здания</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BUILDINGS.map((b) => (
                <div key={b.id} className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                  <div className="mt-0.5 shrink-0">
                    <EntityIcon id={b.id} size={26} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">{b.name}</div>
                    <div className="text-[11px] leading-snug text-slate-400">{b.description}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Юниты</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {UNITS.map((u) => (
                <div key={u.id} className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                  <div className="mt-0.5 shrink-0">
                    <EntityIcon id={u.id} size={26} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">
                      {u.name} <span className="text-sky-400">({u.cost} сл.)</span>
                    </div>
                    <div className="text-[11px] leading-snug text-slate-400">{u.description}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Способности</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ABILITIES.map((a) => (
                <div key={a.id} className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                  <div className="mt-0.5 shrink-0">
                    <EntityIcon id={a.id} size={26} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">{a.name}</div>
                    <div className="text-[11px] leading-snug text-slate-400">{a.description}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
