import React from 'react';

interface EntityIconProps {
  id: string;
  size?: number;
}

export const EntityIcon: React.FC<EntityIconProps> = React.memo(({ id, size = 24 }) => {
  switch (id) {
    case 'core':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8" fill="#111827" stroke="#f59e0b" strokeWidth="2" />
          <circle cx="12" cy="12" r="5" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 2" />
          <circle cx="12" cy="12" r="2.5" fill="#f59e0b" />
        </svg>
      );
    case 'relay':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="6" fill="#0f172a" stroke="#f59e0b" strokeWidth="2" />
          <path d="M4 12H20M12 4V20" stroke="#fbbf24" strokeWidth="2" />
          <circle cx="12" cy="12" r="2.5" fill="#10b981" />
        </svg>
      );
    case 'wall':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="4" y="4" width="16" height="16" rx="2" fill="#334155" stroke="#64748b" strokeWidth="2" />
          <circle cx="7.5" cy="7.5" r="1" fill="#94a3b8" />
          <circle cx="16.5" cy="7.5" r="1" fill="#94a3b8" />
          <circle cx="7.5" cy="16.5" r="1" fill="#94a3b8" />
          <circle cx="16.5" cy="16.5" r="1" fill="#94a3b8" />
        </svg>
      );
    case 'turret':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="5" y="5" width="14" height="14" rx="2" fill="#111827" stroke="#10b981" strokeWidth="1.8" />
          <rect x="12" y="8.5" width="8" height="2.2" fill="#10b981" />
          <rect x="12" y="13.3" width="8" height="2.2" fill="#10b981" />
          <circle cx="12" cy="12" r="4" fill="#10b981" />
        </svg>
      );
    case 'mortar':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="8" fill="#1e293b" stroke="#f97316" strokeWidth="2" />
          <rect x="10" y="9" width="9" height="6" rx="1" fill="#f97316" />
          <circle cx="17" cy="12" r="2" fill="#0f172a" />
        </svg>
      );
    case 'laser':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <polygon points="20,12 5,5 8,12 5,19" fill="#111827" stroke="#ec4899" strokeWidth="2" />
          <circle cx="11" cy="12" r="2.2" fill="#38bdf8" />
        </svg>
      );
    case 'mine':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="7" fill="#1e1b4b" stroke="#a855f7" strokeWidth="2" />
          <path d="M13 7L9 13H12L11 17L15 11H12L13 7Z" fill="#38bdf8" />
        </svg>
      );
    case 'storage':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="5" y="5" width="6" height="14" rx="1" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.6" />
          <rect x="13" y="5" width="6" height="14" rx="1" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.6" />
          <rect x="5" y="10.5" width="14" height="3" fill="#f59e0b" />
        </svg>
      );
    case 'trooper':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="11" cy="12" r="5" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.5" />
          <rect x="13" y="10.5" width="6" height="3" rx="1" fill="#e0f2fe" />
        </svg>
      );
    case 'sapper':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="5" y="8" width="4" height="8" rx="1" fill="#f97316" />
          <circle cx="13" cy="12" r="5" fill="#fbbf24" stroke="#0f172a" strokeWidth="1.5" />
        </svg>
      );
    case 'tank':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="4" y="6" width="16" height="3" rx="1" fill="#475569" />
          <rect x="4" y="15" width="16" height="3" rx="1" fill="#475569" />
          <rect x="6" y="8.5" width="12" height="7" rx="1" fill="#3b82f6" />
          <rect x="12" y="10.8" width="8" height="2.4" fill="#93c5fd" />
        </svg>
      );
    case 'drone':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M6 6L18 18M18 6L6 18" stroke="#a78bfa" strokeWidth="2" />
          <circle cx="6" cy="6" r="2.2" fill="#c4b5fd" />
          <circle cx="18" cy="6" r="2.2" fill="#c4b5fd" />
          <circle cx="6" cy="18" r="2.2" fill="#c4b5fd" />
          <circle cx="18" cy="18" r="2.2" fill="#c4b5fd" />
          <circle cx="12" cy="12" r="3" fill="#7c3aed" />
        </svg>
      );
    case 'emp':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="8" stroke="#f59e0b" strokeWidth="1.8" strokeDasharray="3 2" />
          <path d="M13 6L8.5 13H12L11 18L15.5 11H12L13 6Z" fill="#f59e0b" />
        </svg>
      );
    case 'smoke':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="9" cy="13" r="4" fill="#94a3b8" fillOpacity="0.6" />
          <circle cx="14" cy="11" r="5" fill="#cbd5e1" fillOpacity="0.6" />
          <circle cx="13" cy="15" r="3.5" fill="#64748b" fillOpacity="0.6" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="6" y="6" width="12" height="12" rx="2" fill="#334155" />
        </svg>
      );
  }
});
