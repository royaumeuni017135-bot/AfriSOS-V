import React, { useState } from 'react';
import { Users, UserPlus, Crown, Sparkles, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { BusinessMember, SubscriptionPlanId } from '../../types';
import { ProButton, ProTrashButton } from './ProButton';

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
  const [isOpen, setIsOpen] = useState(true);
  const isLimitReached = members.length >= maxMembers;

  const renderRoleBadge = (role: string) => {
    switch (role) {
      case 'OWNER':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 flex items-center gap-1">
            <Crown className="w-3 h-3 text-[#8A6A12] dark:text-[#D4AF37]" /> Propriétaire
          </span>
        );
      case 'ADMIN':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-500/30">
            Administrateur
          </span>
        );
      case 'FIELD_ORGANIZER':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-500/30">
            Organisateur terrain
          </span>
        );
      case 'MEMBER':
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-500/30">
            Membre
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
          aria-expanded={isOpen}
          aria-label="Replier ou déplier la liste des membres"
        >
          <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-[#171513] dark:text-white truncate">
                Membres de l'équipe
              </h3>
              {isOpen ? (
                <ChevronUp className="w-4 h-4 text-[#57524D] dark:text-[#CBD5E1]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#57524D] dark:text-[#CBD5E1]" />
              )}
            </div>
            <p className="text-[11px] text-[#57524D] dark:text-[#CBD5E1] font-mono">
              {members.length} / {maxMembers >= 100 ? 'Illimités' : `${maxMembers} max`}
            </p>
          </div>
        </button>

        <ProButton
          onClick={onInviteMember}
          disabled={isSubmitting}
          variant="primary"
          leftIcon={<UserPlus className="w-4 h-4" />}
          className="h-9 min-h-[44px] text-xs px-3 shrink-0"
        >
          <span>Inviter</span>
        </ProButton>
      </div>

      {isOpen && (
        <>
          {/* Limit Reached Banner */}
          {isLimitReached && (
            <div className="p-4 rounded-2xl bg-amber-100 dark:bg-amber-950/40 border border-amber-500/40 text-[#92400E] dark:text-[#FCD34D] text-xs space-y-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <strong className="font-bold">Limite de membres atteinte ({members.length} / {maxMembers})</strong>
              </div>
              <p className="text-[11px] leading-relaxed">
                Votre forfait actuel autorise jusqu'à {maxMembers} membres. Passez à un forfait supérieur pour ajouter plus de collaborateurs.
              </p>
              <ProButton
                onClick={onOpenPlans}
                variant="primary"
                leftIcon={<Sparkles className="w-4 h-4" />}
                className="w-full min-h-[44px]"
              >
                <span>Changer d'offre</span>
              </ProButton>
            </div>
          )}

          {/* Members List */}
          <div className="space-y-2.5 max-h-72 overflow-y-auto">
            {members.map((m) => (
              <div
                key={m.id}
                className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#171513] dark:text-white truncate">
                      {m.name}
                    </span>
                    {renderRoleBadge(m.role)}
                  </div>
                  <p className="text-[11px] text-[#57524D] dark:text-[#CBD5E1] font-mono mt-0.5 truncate">
                    {m.email}
                  </p>
                </div>

                {m.role !== 'OWNER' && (
                  <ProTrashButton onClick={() => onDeleteMember(m)} />
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
