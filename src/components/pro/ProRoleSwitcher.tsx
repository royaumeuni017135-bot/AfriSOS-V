import React, { useState } from 'react';
import { Eye } from 'lucide-react';
import type { MemberRole } from '../../types';

export const ROLE_SIM_OPTIONS: Array<{ role: MemberRole; label: string }> = [
  { role: 'OWNER', label: 'Propriétaire' },
  { role: 'ADMIN', label: 'Administrateur' },
  { role: 'FIELD_ORGANIZER', label: 'Chef de terrain' },
  { role: 'MEMBER', label: 'Agent' },
  { role: 'LECTEUR', label: 'Lecteur' }
];

interface Props {
  value: MemberRole;
  onChange: (role: MemberRole | null) => void;
}

// Bouton Fondateur (mode test) : voir l'espace Pro avec les yeux de chaque rôle.
export const ProRoleSwitcher: React.FC<Props> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const current = ROLE_SIM_OPTIONS.find((o) => o.role === value)?.label || 'Propriétaire';
  return (
    <div className="fixed bottom-24 right-3 z-[250]" data-testid="pro-role-switcher">
      {open && (
        <div className="mb-2 w-52 rounded-2xl bg-[#0F141F] border border-[#D4AF37]/60 p-1.5 shadow-xl" role="menu">
          {ROLE_SIM_OPTIONS.map((o) => (
            <button
              key={o.role}
              type="button"
              role="menuitem"
              data-testid={`role-sim-${o.role}`}
              onClick={() => { onChange(o.role); setOpen(false); }}
              className={`w-full min-h-[44px] px-3 rounded-xl text-left text-sm ${o.role === value ? 'bg-[#D4AF37] text-black font-black' : 'text-white'}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        data-testid="role-sim-toggle"
        aria-expanded={open}
        className="min-h-[44px] px-4 rounded-full bg-[#0F141F] text-[#D4AF37] border border-[#D4AF37] text-xs font-black flex items-center gap-2 shadow-lg"
      >
        <Eye className="w-4 h-4" /> Vue : {current}
      </button>
    </div>
  );
};
