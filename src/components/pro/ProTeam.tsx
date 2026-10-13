import React from 'react';
import { Users, UserPlus, Trash2, Shield, Crown, Sparkles, AlertCircle } from 'lucide-react';
import { BusinessMember, SubscriptionPlanId } from '../../types';

interface ProTeamProps {
  members: BusinessMember[];
  maxMembers: number;
  currentPlanId: SubscriptionPlanId;
  onInviteMember: () => void;
  onDeleteMember: (member: BusinessMember) => void;
  onOpenPlans: () => void;
  isSubmitting?: boolean;
}

export const ProTeam: React.FC<ProTeamProps> = ({
  members,
  maxMembers,
  currentPlanId,
  onInviteMember,
  onDeleteMember,
  onOpenPlans,
  isSubmitting = false
}) => {
  const isLimitReached = members.length >= maxMembers;

  const renderRoleBadge = (role: string) => {
    switch (role) {
      case 'OWNER':
        return (
          <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
            <Crown className="w-2.5 h-2.5" /> Propriétaire
          </span>
        );
      case 'ADMIN':
        return (
          <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
            Administrateur
          </span>
        );
      case 'MEMBER':
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
            Gestionnaire / Conducteur
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-[#0D1527] border border-amber-500/25 shadow-xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-gray-800/80">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-serif font-black text-white">Membres & Équipe</h3>
            <p className="text-[10px] text-gray-400">
              {members.length} / {maxMembers >= 100 ? 'Illimités (Enterprise)' : `${maxMembers} membres max`}
            </p>
          </div>
        </div>

        <button
          onClick={onInviteMember}
          disabled={isSubmitting}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow disabled:opacity-50"
        >
          <UserPlus className="w-4 h-4" />
          <span>Inviter</span>
        </button>
      </div>

      {/* Limit Reached Banner */}
      {isLimitReached && (
        <div className="p-3.5 rounded-xl bg-purple-500/15 border border-purple-500/35 text-purple-200 text-xs space-y-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-purple-300 shrink-0" />
            <strong className="font-bold">Limite de membres atteinte ({members.length} / {maxMembers})</strong>
          </div>
          <p className="text-[11px] text-purple-200/90 leading-relaxed">
            Votre forfait {currentPlanId} autorise jusqu'à {maxMembers} membres. Pour ajouter davantage de collaborateurs ou de conducteurs, passez à l'offre <strong>ENTERPRISE</strong>.
          </p>
          <button
            onClick={onOpenPlans}
            className="min-h-[44px] w-full px-3 py-2 rounded-lg bg-purple-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow hover:bg-purple-400 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            <span>Passer à l'offre ENTERPRISE</span>
          </button>
        </div>
      )}

      {/* Members List */}
      <div className="space-y-2">
        {members.map((m) => (
          <div
            key={m.id}
            className="p-3 rounded-xl bg-[#070B14] border border-gray-800/80 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-white truncate">{m.name}</span>
                {renderRoleBadge(m.role)}
              </div>
              <p className="text-[10px] text-gray-400 font-mono mt-0.5 truncate">{m.email}</p>
            </div>

            {m.role !== 'OWNER' && (
              <button
                onClick={() => onDeleteMember(m)}
                title="Retirer le membre"
                className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 flex items-center justify-center transition-all cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
