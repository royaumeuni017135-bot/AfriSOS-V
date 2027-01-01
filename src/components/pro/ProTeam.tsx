import React, { useState } from 'react';
import { Users, UserPlus, Crown, Sparkles, AlertCircle, ChevronDown, ChevronUp, Copy, Check, Car } from 'lucide-react';
import { BusinessMember, SubscriptionPlanId } from '../../types';
import { ProButton, ProTrashButton } from './ProButton';
import { getSectorVocab } from '../../shared/businessSectors';
import { useProLanguage } from '../../context/ProLanguageContext';

interface ProTeamProps {
  members: BusinessMember[];
  maxMembers: number;
  currentPlanId: SubscriptionPlanId;
  inviteCode?: string;
  canManage?: boolean;
  onInviteMember: () => void;
  onDeleteMember: (member: BusinessMember) => void;
  onOpenPlans: () => void;
  isSubmitting?: boolean;
  sector?: string | null;
}

export const ProTeam: React.FC<ProTeamProps> = ({
  members,
  maxMembers,
  inviteCode,
  canManage = true,
  onInviteMember,
  onDeleteMember,
  onOpenPlans,
  isSubmitting = false,
  sector
}) => {
  const vocab = getSectorVocab(sector);
  const { t } = useProLanguage();
  const [isOpen, setIsOpen] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const isLimitReached = members.length >= maxMembers;

  const handleCopyInviteCode = () => {
    if (!inviteCode) return;
    try {
      navigator.clipboard?.writeText(inviteCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  const renderRoleBadge = (role: string) => {
    switch (role) {
      case 'OWNER':
        return (
          <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 flex items-center gap-1">
            <Crown className="w-3 h-3 text-[#8A6A12] dark:text-[#D4AF37]" /> {t('Propriétaire', 'Owner')}
          </span>
        );
      case 'ADMIN':
        return (
          <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-500/30">
            {t('Administrateur', 'Administrator')}
          </span>
        );
      case 'FIELD_ORGANIZER':
        return (
          <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-500/30">
            {t('Chef de terrain', 'Field lead')}
          </span>
        );
      case 'LECTEUR':
        return (
          <span className="px-2 py-0.5 rounded text-xs font-bold bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
            {t('Lecteur', 'Reader')}
          </span>
        );
      case 'MEMBER':
      default:
        return (
          <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-500/30">
            {getSectorVocab(sector).memberRole}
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
          aria-label={t('Replier ou déplier la liste des membres', 'Collapse or expand the member list')}
        >
          <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-[#171513] dark:text-white truncate">
                {t("Membres de l'équipe", 'Team members')}
              </h3>
              {isOpen ? (
                <ChevronUp className="w-4 h-4 text-[#57524D] dark:text-[#CBD5E1]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#57524D] dark:text-[#CBD5E1]" />
              )}
            </div>
            <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] font-mono">
              {members.length} / {maxMembers} max
            </p>
          </div>
        </button>

        {canManage && (
          <ProButton
            onClick={onInviteMember}
            disabled={isSubmitting}
            variant="primary"
            leftIcon={<UserPlus className="w-4 h-4" />}
            className="h-9 min-h-[44px] text-xs px-3 shrink-0"
          >
            <span>{t('Inviter', 'Invite')}</span>
          </ProButton>
        )}
      </div>

      {isOpen && (
        <>
          {/* Team Invite Code Box */}
          {inviteCode && (
            <div className="p-3 rounded-2xl bg-[#0F141F] text-white border border-[#D4AF37]/40 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-xs uppercase font-bold text-[#D4AF37]">
                  {t("Code d'invitation équipe", 'Team invite code')}
                </span>
                <span className="font-mono text-xs font-black tracking-wider text-white">
                  {inviteCode}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyInviteCode}
                className="min-h-[38px] px-3 rounded-xl bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 text-[#D4AF37] border border-[#D4AF37]/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? t('Copié', 'Copied') : t('Copier', 'Copy')}</span>
              </button>
            </div>
          )}

          {/* Limit Reached Banner */}
          {isLimitReached && (
            <div className="p-4 rounded-2xl bg-amber-100 dark:bg-amber-950/40 border border-amber-500/40 text-[#92400E] dark:text-[#FCD34D] text-xs space-y-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <strong className="font-bold">{t(`Limite de membres atteinte (${members.length} / ${maxMembers})`, `Member limit reached (${members.length} / ${maxMembers})`)}</strong>
              </div>
              <p className="text-xs leading-relaxed">
                {t(
                  `Votre forfait actuel autorise jusqu'à ${maxMembers} membres. Passez à un forfait supérieur pour ajouter plus de collaborateurs.`,
                  `Your current plan allows up to ${maxMembers} members. Upgrade to a higher plan to add more collaborators.`
                )}
              </p>
              <ProButton
                onClick={onOpenPlans}
                variant="primary"
                leftIcon={<Sparkles className="w-4 h-4" />}
                className="w-full min-h-[44px]"
              >
                <span>{t("Changer d'offre", 'Change plan')}</span>
              </ProButton>
            </div>
          )}

          {/* Members List */}
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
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
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                        m.onDuty
                          ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
                          : 'bg-gray-200 dark:bg-gray-800 text-[#57524D] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {m.onDuty ? t('EN SERVICE', 'ON DUTY') : t('HORS SERVICE', 'OFF DUTY')}
                    </span>
                    <span
                      data-testid={`gps-consent-badge-${m.id}`}
                      className={`px-2 py-0.5 rounded text-xs font-bold ${
                        m.gpsConsent?.given
                          ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                          : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {m.gpsConsent?.given ? t('GPS : accord donné', 'GPS: consent given') : t('GPS : en attente', 'GPS: pending')}
                    </span>
                  </div>
                  <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] font-mono mt-0.5 truncate">
                    {m.email}
                  </p>
                  {m.assignedVehicleName && (
                    <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37] font-mono mt-1 flex items-center gap-1">
                      <Car className="w-3 h-3" /> {vocab.unitPrefix}<strong>{m.assignedVehicleName}</strong>
                    </p>
                  )}
                </div>

                {canManage && m.role !== 'OWNER' && (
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
