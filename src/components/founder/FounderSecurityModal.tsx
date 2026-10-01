import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  KeyRound, 
  Fingerprint, 
  ScanFace, 
  Eye, 
  EyeOff, 
  CheckCircle2, 
  AlertCircle, 
  X, 
  Loader2,
  Lock
} from 'lucide-react';
import { FounderSecurityService } from '../../services/founderSecurityService';

interface FounderSecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FounderSecurityModal: React.FC<FounderSecurityModalProps> = ({ isOpen, onClose }) => {
  const [oldCode, setOldCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  
  const [showOldCode, setShowOldCode] = useState(false);
  const [showNewCode, setShowNewCode] = useState(false);
  const [showConfirmCode, setShowConfirmCode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Biometrics state
  const [bioSupported, setBioSupported] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [bioMessage, setBioMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setSuccessMsg(null);
      setOldCode('');
      setNewCode('');
      setConfirmCode('');
      setBioMessage(null);

      // Check biometrics status
      FounderSecurityService.isBiometricsSupported().then(supported => {
        setBioSupported(supported);
        setBioEnabled(FounderSecurityService.isBiometricsEnabled());
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleChangeCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!oldCode.trim()) {
      setErrorMsg("Veuillez saisir votre code d'accès actuel.");
      return;
    }

    if (newCode.trim().length < 6) {
      setErrorMsg("Le nouveau code doit comporter au moins 6 caractères alphanumériques.");
      return;
    }

    if (newCode !== confirmCode) {
      setErrorMsg("La confirmation ne correspond pas au nouveau code.");
      return;
    }

    setLoading(true);
    try {
      const res = await FounderSecurityService.changeFounderPasscode(oldCode, newCode);
      if (res.success) {
        setSuccessMsg("Votre code d'accès a été modifié avec succès.");
        setOldCode('');
        setNewCode('');
        setConfirmCode('');
      } else {
        setErrorMsg(res.error || "Impossible de modifier le code d'accès.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Une erreur est survenue lors de la modification.");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleBiometrics = async () => {
    setBioMessage(null);
    if (bioEnabled) {
      FounderSecurityService.disableBiometrics();
      setBioEnabled(false);
      setBioMessage("Biométrie désactivée.");
    } else {
      setBioLoading(true);
      try {
        const res = await FounderSecurityService.registerBiometrics();
        if (res.success) {
          setBioEnabled(true);
          setBioMessage("Face ID / Empreinte activé avec succès sur cet appareil !");
        } else {
          setBioMessage(res.error || "Échec de l'activation biométrique.");
        }
      } catch (err: any) {
        setBioMessage(err?.message || "Erreur lors de l'activation biométrique.");
      } finally {
        setBioLoading(false);
      }
    }
  };

  const handleTestBiometrics = async () => {
    setBioMessage(null);
    setBioLoading(true);
    try {
      const ok = await FounderSecurityService.verifyBiometrics();
      if (ok) {
        setBioMessage("Authentification biométrique réussie !");
      } else {
        setBioMessage("Vérification biométrique non validée ou annulée.");
      }
    } finally {
      setBioLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div 
        className="w-full max-w-lg rounded-3xl bg-[#090D14] border border-[#D4AF37]/30 shadow-2xl text-white overflow-hidden flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-[#D4AF37]/10 via-transparent to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight text-white flex items-center gap-2">
                Sécurité & Double Authentification
              </h2>
              <p className="text-xs text-gray-400 font-mono">
                Portail Fondateur — Protection 2FA & WebAuthn
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Biometrics Card */}
          <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <ScanFace className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    Face ID / Empreinte (WebAuthn)
                    {bioEnabled && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        Actif
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-gray-400">
                    Déverrouillage rapide alternatif sur cet appareil sécurisé.
                  </p>
                </div>
              </div>
            </div>

            {bioSupported ? (
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleBiometrics}
                  disabled={bioLoading}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all active:scale-95 ${
                    bioEnabled 
                      ? 'bg-red-500/20 text-red-300 border border-red-500/30 hover:bg-red-500/30'
                      : 'bg-[#D4AF37] text-black hover:bg-[#E5C158] shadow-md'
                  }`}
                >
                  {bioLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Fingerprint className="w-4 h-4" />
                  )}
                  {bioEnabled ? 'Désactiver la biométrie' : 'Activer Face ID / Empreinte'}
                </button>

                {bioEnabled && (
                  <button
                    type="button"
                    onClick={handleTestBiometrics}
                    disabled={bioLoading}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-white/5 border border-white/10 text-gray-300 hover:text-white hover:bg-white/10 transition-all"
                  >
                    Tester la biométrie
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-amber-400/80 bg-amber-500/10 p-3 rounded-xl border border-amber-500/20">
                La biométrie WebAuthn n'est pas disponible ou configurée sur ce navigateur/appareil. Le code d'accès alphanumérique reste actif.
              </p>
            )}

            {bioMessage && (
              <div className="text-xs p-3 rounded-xl bg-white/5 border border-white/10 text-gray-200">
                {bioMessage}
              </div>
            )}
          </div>

          {/* Change Passcode Card */}
          <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37]">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  Modifier le Code d'Accès
                </h3>
                <p className="text-xs text-gray-400">
                  Minimum 6 caractères alphanumériques. Chiffré en continu (PBKDF2-SHA256).
                </p>
              </div>
            </div>

            <form onSubmit={handleChangeCode} className="space-y-3.5 pt-2">
              {/* Old Code */}
              <div>
                <label className="block text-[11px] font-mono uppercase text-gray-400 mb-1">
                  Ancien code d'accès
                </label>
                <div className="relative">
                  <input
                    type={showOldCode ? "text" : "password"}
                    value={oldCode}
                    onChange={e => setOldCode(e.target.value)}
                    placeholder="Saisissez l'ancien code"
                    className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-[#D4AF37] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldCode(!showOldCode)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    {showOldCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* New Code */}
              <div>
                <label className="block text-[11px] font-mono uppercase text-gray-400 mb-1">
                  Nouveau code d'accès (min 6 caractères)
                </label>
                <div className="relative">
                  <input
                    type={showNewCode ? "text" : "password"}
                    value={newCode}
                    onChange={e => setNewCode(e.target.value)}
                    placeholder="Ex: Sylv94Admin"
                    className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-[#D4AF37] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewCode(!showNewCode)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    {showNewCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm New Code */}
              <div>
                <label className="block text-[11px] font-mono uppercase text-gray-400 mb-1">
                  Confirmer le nouveau code
                </label>
                <div className="relative">
                  <input
                    type={showConfirmCode ? "text" : "password"}
                    value={confirmCode}
                    onChange={e => setConfirmCode(e.target.value)}
                    placeholder="Répétez le nouveau code"
                    className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-[#D4AF37] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmCode(!showConfirmCode)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    {showConfirmCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-white hover:bg-gray-100 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.98] mt-2"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                Enregistrer le nouveau code
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
