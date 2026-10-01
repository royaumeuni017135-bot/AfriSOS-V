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
  const [showConfirmCode, setShowConfirmPasscode] = useState(false);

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
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
      <div 
        className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#090D14] border border-[#E5E0D5] dark:border-[#D4AF37]/30 shadow-2xl text-[#171513] dark:text-white overflow-hidden flex flex-col max-h-[90vh] transition-colors"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E5E0D5] dark:border-white/10 flex items-center justify-between bg-gradient-to-r from-[#D4AF37]/10 via-transparent to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black font-serif tracking-tight text-[#171513] dark:text-white flex items-center gap-2">
                Sécurité & Double Authentification
              </h2>
              <p className="text-xs text-[#57524D] dark:text-gray-400 font-mono">
                Portail Fondateur — Protection 2FA & WebAuthn
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:text-[#171513] dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Biometrics Card */}
          <div className="p-5 rounded-2xl bg-[#FAF7F0] dark:bg-white/[0.03] border border-[#E5E0D5] dark:border-white/10 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-cyan-100 dark:bg-cyan-500/10 border border-cyan-300 dark:border-cyan-500/30 flex items-center justify-center text-cyan-700 dark:text-cyan-400">
                  <ScanFace className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#171513] dark:text-white flex items-center gap-2">
                    Face ID / Empreinte (WebAuthn)
                    {bioEnabled && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-bold">
                        Actif
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-[#57524D] dark:text-gray-400">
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
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all active:scale-95 cursor-pointer ${
                    bioEnabled 
                      ? 'bg-red-500/20 text-red-700 dark:text-red-300 border border-red-500/30 hover:bg-red-500/30'
                      : 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black hover:brightness-105 shadow-md'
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
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-white/5 border border-[#E5E0D5] dark:border-white/10 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-all cursor-pointer"
                  >
                    Tester la biométrie
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-amber-700 dark:text-amber-400/80 bg-amber-500/10 p-3 rounded-xl border border-amber-500/25">
                La biométrie WebAuthn n'est pas disponible ou configurée sur ce navigateur/appareil. Le code d'accès alphanumérique reste actif.
              </p>
            )}

            {bioMessage && (
              <div className="text-xs p-3 rounded-xl bg-white dark:bg-white/5 border border-[#E5E0D5] dark:border-white/10 text-[#171513] dark:text-gray-200">
                {bioMessage}
              </div>
            )}
          </div>

          {/* Change Passcode Card */}
          <div className="p-5 rounded-2xl bg-[#FAF7F0] dark:bg-white/[0.03] border border-[#E5E0D5] dark:border-white/10 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#171513] dark:text-white">
                  Modifier le Code d'Accès
                </h3>
                <p className="text-xs text-[#57524D] dark:text-gray-400">
                  Minimum 6 caractères alphanumériques. Chiffré en continu (PBKDF2-SHA256).
                </p>
              </div>
            </div>

            <form onSubmit={handleChangeCode} className="space-y-3.5 pt-2">
              {/* Old Code */}
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#57524D] dark:text-gray-400 mb-1 font-bold">
                  Ancien code d'accès
                </label>
                <div className="relative">
                  <input
                    type={showOldCode ? "text" : "password"}
                    value={oldCode}
                    onChange={e => setOldCode(e.target.value)}
                    placeholder="Saisissez l'ancien code"
                    className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-black/40 border border-[#D8D2C5] dark:border-white/10 text-[#171513] dark:text-white placeholder-gray-400 dark:placeholder-gray-600 text-sm focus:outline-none focus:border-[#D4AF37] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldCode(!showOldCode)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 hover:text-[#171513] dark:hover:text-white cursor-pointer"
                  >
                    {showOldCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* New Code */}
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#57524D] dark:text-gray-400 mb-1 font-bold">
                  Nouveau code d'accès (min 6 caractères)
                </label>
                <div className="relative">
                  <input
                    type={showNewCode ? "text" : "password"}
                    value={newCode}
                    onChange={e => setNewCode(e.target.value)}
                    placeholder="Ex: Sylv94Admin"
                    className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-black/40 border border-[#D8D2C5] dark:border-white/10 text-[#171513] dark:text-white placeholder-gray-400 dark:placeholder-gray-600 text-sm focus:outline-none focus:border-[#D4AF37] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewCode(!showNewCode)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 hover:text-[#171513] dark:hover:text-white cursor-pointer"
                  >
                    {showNewCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm New Code */}
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#57524D] dark:text-gray-400 mb-1 font-bold">
                  Confirmer le nouveau code
                </label>
                <div className="relative">
                  <input
                    type={showConfirmCode ? "text" : "password"}
                    value={confirmCode}
                    onChange={e => setConfirmCode(e.target.value)}
                    placeholder="Répétez le nouveau code"
                    className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-black/40 border border-[#D8D2C5] dark:border-white/10 text-[#171513] dark:text-white placeholder-gray-400 dark:placeholder-gray-600 text-sm focus:outline-none focus:border-[#D4AF37] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPasscode(!showConfirmCode)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 hover:text-[#171513] dark:hover:text-white cursor-pointer"
                  >
                    {showConfirmCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-105 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.98] mt-2 cursor-pointer"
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
