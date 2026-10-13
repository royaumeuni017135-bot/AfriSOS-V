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
          <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 flex items-center gap-1 shadow-2xs">
            <Crown className="w-3 h-3 text-[#B8860B] dark:text-[#D4AF37]" /> Propriétaire / Gérant
          </span>
        );
      case 'ADMIN':
        return (
          <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
            Administrateur Délégué
          </span>
        );
      case 'MEMBER':
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
            Gestionnaire / Conducteur
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xl space-y-4 text-gray-950 dark:text-white">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#D4AF37]/20 dark:border-gray-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] border border-[#D4AF37]/40 shadow-xs">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-serif font-black text-gray-950 dark:text-white">Membres & Équipe</h3>
            <p className="text-[10px] text-gray-600 dark:text-gray-400 font-mono">
              {members.length} / {maxMembers >= 100 ? 'Illimités (Enterprise)' : `${maxMembers} membres max`}
            </p>
          </div>
        </div>

        <button
          onClick={onInviteMember}
          disabled={isSubmitting}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-black font-extrabold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-md disabled:opacity-50"
        >
          <UserPlus className="w-4 h-4 text-black" />
          <span>Inviter</span>
        </button>
      </div>

      {/* Limit Reached Banner */}
      {isLimitReached && (
        <div className="p-4 rounded-2xl bg-purple-500/10 dark:bg-purple-500/15 border border-purple-500/35 text-purple-900 dark:text-purple-200 text-xs space-y-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-purple-600 dark:text-purple-300 shrink-0" />
            <strong className="font-bold">Limite de membres atteinte ({members.length} / {maxMembers})</strong>
          </div>
          <p className="text-[11px] text-purple-800/90 dark:text-purple-200/90 leading-relaxed">
            Votre forfait {currentPlanId} autorise jusqu'à {maxMembers} membres. Pour ajouter davantage de collaborateurs ou de conducteurs, passez à l'offre <strong>ENTERPRISE</strong>.
          </p>
          <button
            onClick={onOpenPlans}
            className="min-h-[44px] w-full px-3 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-white" />
            <span>Passer à l'offre ENTERPRISE</span>
          </button>
        </div>
      )}

      {/* Members List */}
      <div className="space-y-2.5 max-h-72 overflow-y-auto">
        {members.map((m) => (
          <div
            key={m.id}
            className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-[#05070D] border border-[#D4AF37]/30 dark:border-gray-800 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-black text-gray-950 dark:text-white truncate">{m.name}</span>
                {renderRoleBadge(m.role)}
              </div>
              <p className="text-[10px] text-gray-600 dark:text-gray-400 font-mono mt-0.5 truncate">{m.email}</p>
            </div>

            {m.role !== 'OWNER' && (
              <button
                onClick={() => onDeleteMember(m)}
                title="Retirer le membre"
                className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25 hover:bg-red-500/20 flex items-center justify-center transition-all cursor-pointer shrink-0"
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

