import React, { useState } from 'react';
import { X, UserPlus, Shield, Trash2, Users, CheckCircle, AlertTriangle } from 'lucide-react';
import { FamilyCircle, FamilyPermissions } from '../../types';
import { FAMILY_PLANS } from '../../config/familyPlans';

interface FamilySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  circle: FamilyCircle | null;
  currentUserId: string;
  onInvite: (email: string) => Promise<any>;
  onRemoveMember: (userId: string) => Promise<any>;
  onUpdatePermissions: (userId: string, perms: FamilyPermissions) => Promise<any>;
  onLeaveCircle: () => Promise<any>;
}

export const FamilySettingsModal: React.FC<FamilySettingsModalProps> = ({
  isOpen,
  onClose,
  circle,
  currentUserId,
  onInvite,
  onRemoveMember,
  onUpdatePermissions,
  onLeaveCircle
}) => {
  const [inviteEmail, setInviteEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await onInvite(inviteEmail.trim());
      setSuccessMsg(`Invitation envoyée à ${inviteEmail}`);
      setInviteEmail('');
    } catch (err: any) {
      setError(err.message || 'Échec de l\'invitation');
    } finally {
      setLoading(false);
    }
  };

  const togglePerm = async (memberUserId: string, key: keyof FamilyPermissions, currentVal: boolean) => {
    const member = circle?.members.find(m => m.userId === memberUserId);
    if (!member) return;
    const updatedPerms = { ...member.permissions, [key]: !currentVal };
    try {
      await onUpdatePermissions(memberUserId, updatedPerms);
    } catch (err: any) {
      alert('Erreur lors de la mise à jour des permissions : ' + err.message);
    }
  };

  const isOwner = circle?.ownerId === currentUserId;

  return (
    <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 light:bg-black/50 backdrop-blur-lg">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#121215] light:bg-[#FFFDF8] border border-amber-500/20 light:border-[#E5E0D5] shadow-2xl p-6 text-[#171513] dark:text-white max-h-[90vh] overflow-y-auto animate-bottom-sheet afrisos-keyboard-scroll-pad">
        <div className="flex items-center justify-between pb-4 border-b border-white/10 light:border-[#E5E0D5]">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 light:text-[#A98720]">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-serif text-[#171513] dark:text-white">{circle?.name || 'Mon Cercle Familial'}</h2>
              <p className="text-xs text-gray-400 light:text-[#6B6661]">Gestion des membres et des permissions de sécurité</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] rounded-lg hover:bg-white/5 light:hover:bg-black/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="flex items-center space-x-2 mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center space-x-2 mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Invite Form */}
        {isOwner && (
          <form onSubmit={handleInvite} className="mt-6">
            <label className="block text-xs font-medium text-gray-300 light:text-[#57524D] mb-2">Inviter un proche par email</label>
            <div className="flex space-x-2">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="proche_at_exemple.com"
                required
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#18181C] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-gray-400 text-sm focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm transition-colors flex items-center space-x-2 disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                <span>Inviter</span>
              </button>
            </div>
          </form>
        )}

        {/* Members List */}
        <div className="mt-6 space-y-4">
          <h3 className="text-sm font-semibold text-gray-300 light:text-[#57524D] uppercase tracking-wider">
            Membres du cercle ({circle?.members.length || 0} / {circle ? FAMILY_PLANS[circle.plan].maxMembers : 2})
          </h3>
          <div className="space-y-3">
            {circle?.members.map((member) => (
              <div key={member.id} className="p-4 rounded-xl bg-[#18181C] light:bg-[#F7F4EC] border border-white/5 light:border-[#E5E0D5] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-medium text-[#171513] dark:text-white">{member.name}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        member.role === 'OWNER' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'bg-white/10 light:bg-black/10 text-gray-300 light:text-[#171513]'
                      }`}>
                        {member.role}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 light:text-[#6B6661] mt-0.5">{member.email}</p>
                  </div>
                  {isOwner && member.userId !== currentUserId && (
                    <button
                      onClick={() => onRemoveMember(member.userId)}
                      className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                      title="Retirer du cercle"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Permissions Toggles */}
                <div className="pt-2 border-t border-white/5 light:border-[#E5E0D5] grid grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center space-x-2 text-gray-300 light:text-[#171513] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={member.permissions.locationOnSos}
                      onChange={() => togglePerm(member.userId, 'locationOnSos', member.permissions.locationOnSos)}
                      className="rounded bg-black/40 border-white/20 text-amber-500 focus:ring-0"
                    />
                    <span>Position sur SOS</span>
                  </label>
                  <label className="flex items-center space-x-2 text-gray-300 light:text-[#171513] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={member.permissions.locationOnActiveRoute}
                      onChange={() => togglePerm(member.userId, 'locationOnActiveRoute', member.permissions.locationOnActiveRoute)}
                      className="rounded bg-black/40 border-white/20 text-amber-500 focus:ring-0"
                    />
                    <span>Position en trajet</span>
                  </label>
                  <label className="flex items-center space-x-2 text-gray-300 light:text-[#171513] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={member.permissions.emergencyAlerts}
                      onChange={() => togglePerm(member.userId, 'emergencyAlerts', member.permissions.emergencyAlerts)}
                      className="rounded bg-black/40 border-white/20 text-amber-500 focus:ring-0"
                    />
                    <span>Alertes urgence</span>
                  </label>
                  <label className="flex items-center space-x-2 text-gray-300 light:text-[#171513] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={member.permissions.routeAlerts}
                      onChange={() => togglePerm(member.userId, 'routeAlerts', member.permissions.routeAlerts)}
                      className="rounded bg-black/40 border-white/20 text-amber-500 focus:ring-0"
                    />
                    <span>Alertes trajet</span>
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Leave Circle Action */}
        <div className="mt-8 pt-4 border-t border-white/10 light:border-[#E5E0D5] flex justify-between items-center">
          <button
            onClick={() => {
              if (confirm('Voulez-vous vraiment quitter ce cercle familial ?')) {
                onLeaveCircle();
                onClose();
              }
            }}
            className="text-xs text-red-400 hover:text-red-300 transition-colors"
          >
            Quitter le cercle
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-white/10 light:bg-black/10 hover:bg-white/20 light:hover:bg-black/15 text-[#171513] dark:text-white font-medium text-sm transition-colors"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
