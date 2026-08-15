import React, { useState } from 'react';
import { Users, Search, ShieldCheck, AlertTriangle, UserX, UserCheck, Award, X } from 'lucide-react';

interface PlatformUser {
  id: string;
  name: string;
  email: string;
  city: string;
  trustScore: number;
  role: 'USER' | 'SENTINEL' | 'DRIVER' | 'PRO' | 'MODERATOR' | 'ADMIN' | 'FOUNDER';
  status: 'ACTIVE' | 'SUSPENDED';
  contributionsCount: number;
}

interface UsersCenterProps {
  triggerQuickAction: (msg: string) => void;
}

export const UsersCenter: React.FC<UsersCenterProps> = ({ triggerQuickAction }) => {
  const [search, setSearch] = useState('');
  const [usersList, setUsersList] = useState<PlatformUser[]>([
    { id: 'usr_01', name: 'Moussa Diop', email: 'moussa.diop@afrisos.org', city: 'Yopougon', trustScore: 94, role: 'SENTINEL', status: 'ACTIVE', contributionsCount: 42 },
    { id: 'usr_02', name: 'Awa Koné', email: 'awa.kone@afrisos.org', city: 'Cocody', trustScore: 98, role: 'MODERATOR', status: 'ACTIVE', contributionsCount: 89 },
    { id: 'usr_03', name: 'Koffi Mensah', email: 'koffi.mensah@gmail.com', city: 'Marcory', trustScore: 78, role: 'USER', status: 'ACTIVE', contributionsCount: 12 },
    { id: 'usr_04', name: 'Fatou Bamba', email: 'fatou.bamba@afrisos.org', city: 'Abidjan', trustScore: 99, role: 'ADMIN', status: 'ACTIVE', contributionsCount: 156 },
    { id: 'usr_05', name: 'Jean-Marc Kouassi', email: 'jm.kouassi@yahoo.fr', city: 'Plateau', trustScore: 45, role: 'USER', status: 'SUSPENDED', contributionsCount: 3 }
  ]);
  const [selectedUser, setSelectedUser] = useState<PlatformUser | null>(null);

  const toggleUserStatus = (id: string, name: string) => {
    setUsersList(prev => prev.map(u => {
      if (u.id === id) {
        const nextStatus = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
        triggerQuickAction(`Utilisateur ${name} ${nextStatus === 'SUSPENDED' ? 'suspendu' : 'réactivé'} avec succès.`);
        return { ...u, status: nextStatus };
      }
      return u;
    }));
  };

  const filtered = usersList.filter(u => 
    u.name.toLowerCase().includes(search.toLowerCase()) || 
    u.email.toLowerCase().includes(search.toLowerCase()) ||
    u.city.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      
      {/* Header & Search */}
      <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              <span>Annuaire & Contrôle des Utilisateurs ({usersList.length})</span>
            </h3>
            <p className="text-[11px] text-gray-400">
              Consultez les profils, niveaux de confiance, rôles RBAC et appliquez les sanctions si nécessaire.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Rechercher par nom ou email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Users List */}
      <div className="space-y-2.5">
        {filtered.map((u) => (
          <div 
            key={u.id}
            onClick={() => setSelectedUser(u)}
            className={`p-4 rounded-2xl bg-[#121212] border transition-all cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
              u.status === 'SUSPENDED' ? 'border-red-500/50 bg-red-950/10' : 'border-gray-800 hover:border-[#D4AF37]/40'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gray-900 border border-gray-700 flex items-center justify-center font-bold text-xs text-[#D4AF37]">
                {u.name.substring(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-xs text-white">{u.name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase ${
                    u.role === 'FOUNDER' ? 'bg-[#D4AF37] text-black font-black' :
                    u.role === 'ADMIN' ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' :
                    u.role === 'MODERATOR' ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' :
                    u.role === 'SENTINEL' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                    'bg-gray-800 text-gray-300'
                  }`}>
                    {u.role}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono uppercase ${
                    u.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                  }`}>
                    {u.status}
                  </span>
                </div>
                <span className="text-[10px] text-gray-400 font-mono block pt-0.5">
                  {u.email} • 📍 {u.city} • Indice de confiance : <strong className="text-emerald-400">{u.trustScore}%</strong> ({u.contributionsCount} contributions)
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => toggleUserStatus(u.id, u.name)}
                className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition-all ${
                  u.status === 'ACTIVE' 
                    ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30' 
                    : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                }`}
              >
                {u.status === 'ACTIVE' ? 'Suspendre' : 'Réactiver'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* User Detail Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#0C0F17] border border-[#D4AF37]/50 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative">
            <button
              onClick={() => setSelectedUser(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1 rounded-lg bg-gray-900 border border-gray-800"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] font-black text-base">
                {selectedUser.name.substring(0, 2).toUpperCase()}
              </div>
              <div>
                <h4 className="text-base font-black text-white font-serif">{selectedUser.name}</h4>
                <p className="text-xs text-[#D4AF37] font-mono">{selectedUser.email}</p>
              </div>
            </div>

            <div className="space-y-2 text-xs font-mono bg-black/50 p-3 rounded-2xl border border-gray-800 text-gray-300">
              <div className="flex justify-between py-1 border-b border-gray-800/80">
                <span className="text-gray-400">Rôle RBAC :</span>
                <span className="text-white font-bold">{selectedUser.role}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/80">
                <span className="text-gray-400">Ville :</span>
                <span className="text-white font-bold">{selectedUser.city}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/80">
                <span className="text-gray-400">Score de Confiance :</span>
                <span className="text-emerald-400 font-bold">{selectedUser.trustScore}%</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-gray-400">Contributions Totales :</span>
                <span className="text-white font-bold">{selectedUser.contributionsCount} signalements</span>
              </div>
            </div>

            <button
              onClick={() => {
                toggleUserStatus(selectedUser.id, selectedUser.name);
                setSelectedUser(null);
              }}
              className={`w-full py-2.5 rounded-xl font-bold text-xs ${
                selectedUser.status === 'ACTIVE'
                  ? 'bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
              }`}
            >
              {selectedUser.status === 'ACTIVE' ? 'Suspendre l\'accès au réseau' : 'Restaurer l\'accès'}
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
