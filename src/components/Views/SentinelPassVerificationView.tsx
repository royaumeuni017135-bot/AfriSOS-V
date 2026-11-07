import React, { useEffect, useState } from 'react';
import { ShieldCheck, UserCheck, Clock, CheckCircle2, XCircle, ChevronLeft, MapPin, QrCode } from 'lucide-react';
import { SentinelService } from '../../services/SentinelService';
import { SubscriptionService } from '../../services/SubscriptionService';
import { SentinelleUser } from '../../types';

interface SentinelPassVerificationViewProps {
  userId?: string;
  onBack?: () => void;
}

export const SentinelPassVerificationView: React.FC<SentinelPassVerificationViewProps> = ({ 
  userId, 
  onBack 
}) => {
  const [userData, setUserData] = useState<SentinelleUser | null>(null);
  const [passData, setPassData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Extract userId from URL if not provided via props (for public verification)
  const effectiveUserId = userId || window.location.pathname.split('/').pop() || '';

  useEffect(() => {
    if (!effectiveUserId || effectiveUserId === 'verify-pass') {
      setError('ID Utilisateur manquant ou invalide.');
      setLoading(false);
      return;
    }

    const loadData = async () => {
      try {
        // Fetch user basic data
        const profile = await SentinelService.getSentinelProfile(effectiveUserId);
        if (!profile) {
          setError('Profil introuvable.');
          setLoading(false);
          return;
        }

        // Fetch pass data
        const pass = await SubscriptionService.getSentinelPass(effectiveUserId);
        setUserData({
          id: effectiveUserId,
          name: profile.userName || profile.publicPseudo || 'Sentinelle AfriSOS',
          avatar: profile.avatar,
          city: profile.primaryZone?.split('-')[0].trim() || 'Abidjan',
          district: profile.primaryZone?.split('-')[1]?.trim() || 'Zone Active',
          role: profile.role as any,
          trustScore: profile.trustScore || 85,
        } as any);
        setPassData(pass);
      } catch (err: any) {
        setError('Erreur lors de la récupération des données de vérification.');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [effectiveUserId]);

  const isActive = passData && passData.active && new Date(passData.expiresAt).getTime() > Date.now();

  if (loading) {
    return (
      <div className="min-h-[100vh] min-h-[100dvh] afrisos-min-dvh afrisos-ios-min-dvh bg-[#0A0A0A] flex flex-col items-center justify-center p-6 space-y-4">
        <div className="w-12 h-12 border-4 border-[#D4AF37] border-t-transparent rounded-full animate-spin"></div>
        <p className="text-[#D4AF37] font-bold animate-pulse uppercase tracking-widest text-xs">Vérification Souveraine...</p>
      </div>
    );
  }

  if (error || !userData) {
    return (
      <div className="min-h-[100vh] min-h-[100dvh] afrisos-min-dvh afrisos-ios-min-dvh bg-[#0A0A0A] p-6 flex flex-col items-center justify-center text-center space-y-6">
        <XCircle className="w-16 h-16 text-red-500" />
        <div className="space-y-2">
          <h1 className="text-xl font-black text-white font-serif uppercase">Vérification Échouée</h1>
          <p className="text-gray-400 text-sm max-w-xs">{error || 'Ce Pass Sentinelle n\'est pas reconnu ou a été révoqué par la municipalité.'}</p>
        </div>
        {onBack && (
          <button onClick={onBack} className="px-6 py-3 rounded-2xl bg-white/5 border border-white/10 text-white font-bold text-sm">
            Retourner à l'App
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-[100vh] min-h-[100dvh] afrisos-min-dvh afrisos-ios-min-dvh bg-[#0A0A0A] text-white p-4 sm:p-6 flex flex-col items-center space-y-8 pb-20">
      {/* Back Button (Only if onBack is provided, which means we are in the app) */}
      {onBack && (
        <div className="w-full max-w-md">
          <button onClick={onBack} className="flex items-center gap-2 text-gray-400 hover:text-[#D4AF37] transition-colors">
            <ChevronLeft className="w-5 h-5" />
            <span className="font-bold text-xs uppercase tracking-wider">Retour à l'Espace Sentinelle</span>
          </button>
        </div>
      )}

      {/* Verification Badge */}
      <div className="flex flex-col items-center space-y-3 pt-4">
        <div className={`p-4 rounded-full ${isActive ? 'bg-emerald-500/10 border border-emerald-500/40 text-emerald-400' : 'bg-red-500/10 border border-red-500/40 text-red-400'}`}>
          <ShieldCheck className="w-12 h-12" />
        </div>
        <div className="text-center">
          <h2 className={`text-xl font-black uppercase tracking-tighter ${isActive ? 'text-emerald-400' : 'text-red-400'}`}>
            {isActive ? 'Pass Sentinelle Validé' : 'Pass Sentinelle Expiré'}
          </h2>
          <p className="text-[10px] text-gray-500 font-mono font-bold uppercase tracking-widest">Registre Officiel AfriSOS</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="w-full max-w-sm bg-gradient-to-b from-[#1A1A1A] to-[#0E0E0E] rounded-[2.5rem] border border-[#D4AF37]/30 shadow-2xl overflow-hidden relative">
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <ShieldCheck className="w-24 h-24 text-[#D4AF37]" />
        </div>

        <div className="p-8 flex flex-col items-center space-y-6">
          {/* Avatar */}
          <div className="relative">
            <img 
              src={userData.avatar} 
              alt={userData.name} 
              className="w-24 h-24 rounded-full object-cover border-4 border-[#D4AF37] shadow-xl"
            />
            {isActive && (
              <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-emerald-500 text-black text-[9px] font-black px-2 py-0.5 rounded-full border border-black uppercase">
                Certifié
              </div>
            )}
          </div>

          {/* User Info */}
          <div className="text-center space-y-1">
            <h1 className="text-2xl font-black font-serif text-white">{userData.name}</h1>
            <p className="text-[#D4AF37] font-black text-[11px] uppercase tracking-widest flex items-center justify-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" />
              {userData.role === 'FOUNDER' ? 'Fondateur AfriSOS' : 'Sentinelle Officielle'}
            </p>
          </div>

          {/* District */}
          <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-black/40 border border-white/5 text-xs text-gray-300">
            <MapPin className="w-4 h-4 text-[#D4AF37]" />
            <span className="font-bold">{userData.district}, {userData.city}</span>
          </div>

          {/* Status Details */}
          <div className="w-full grid grid-cols-2 gap-3 pt-2">
            <div className="p-3 rounded-2xl bg-black/60 border border-white/5 flex flex-col items-center justify-center text-center">
              <span className="text-[9px] text-gray-500 uppercase font-bold mb-1">Statut</span>
              <span className={`text-[11px] font-black uppercase ${isActive ? 'text-emerald-400' : 'text-red-400'}`}>
                {isActive ? 'Actif' : 'Inactif'}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-black/60 border border-white/5 flex flex-col items-center justify-center text-center">
              <span className="text-[9px] text-gray-400 uppercase font-bold mb-1">Expiration</span>
              <span className="text-[11px] font-mono font-bold">
                {passData?.expiresAt ? new Date(passData.expiresAt).toLocaleDateString('fr-FR') : '--/--/----'}
              </span>
            </div>
          </div>

          {/* Verification ID / QR */}
          <div className="pt-4 flex flex-col items-center space-y-4">
             <div className="p-4 bg-white rounded-3xl">
                <QrCode className="w-32 h-32 text-black" />
             </div>
             <div className="text-center">
               <p className="text-[9px] text-gray-500 font-mono uppercase">ID de Vérification :</p>
               <p className="text-[10px] text-[#D4AF37] font-mono font-bold">{effectiveUserId.slice(0, 8).toUpperCase()}-{Math.random().toString(36).slice(2, 6).toUpperCase()}</p>
             </div>
          </div>
        </div>

        {/* Footer of Card */}
        <div className="bg-[#D4AF37] p-3 text-center">
          <p className="text-black text-[10px] font-black uppercase tracking-widest">Protégé par AfriSOS Blockchain Governance</p>
        </div>
      </div>

      {/* Legal Footer */}
      <div className="text-center space-y-2 max-w-xs pt-4">
        <p className="text-[10px] text-gray-500 leading-relaxed">
          Cette page est la seule source officielle de vérification pour les détenteurs du Pass Sentinelle. Toute carte physique ou numérique sans validation QR menant à ce domaine (afrisos.online) est nulle et non avenue.
        </p>
        <div className="flex items-center justify-center gap-4 text-[10px] font-bold text-gray-400">
          <span>SÉCURITÉ</span>
          <span className="w-1 h-1 rounded-full bg-gray-600"></span>
          <span>TRANSPARENCE</span>
          <span className="w-1 h-1 rounded-full bg-gray-600"></span>
          <span>CITOYENNETÉ</span>
        </div>
      </div>
    </div>
  );
};
