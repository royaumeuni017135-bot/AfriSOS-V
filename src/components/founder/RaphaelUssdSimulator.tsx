import React, { useState, useEffect } from 'react';
import { 
  Phone, 
  Smartphone, 
  RefreshCw, 
  Send, 
  ShieldCheck, 
  KeyRound, 
  AlertTriangle, 
  CheckCircle2, 
  Hash, 
  XCircle,
  Eye,
  Info,
  Clock,
  Radio
} from 'lucide-react';
import { auth } from '../../config/firebase';

export const RaphaelUssdSimulator: React.FC = () => {
  // Configuration de test
  const [phoneNumber, setPhoneNumber] = useState('+2250701020304');
  const [sessionId, setSessionId] = useState(`sim_${Date.now()}`);

  // Écran USSD
  const [screenText, setScreenText] = useState('AfriSOS Raphael:\n1 Envoyer mon SOS\n2 Alertes de ma zone\n3 Signaler incident\n4 Raphael (aide)\n5 Mon compte');
  const [userInput, setUserInput] = useState('');
  const [isSessionActive, setIsSessionActive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // État de liaison du numéro
  const [linkStatus, setLinkStatus] = useState<{ linked: boolean; phoneLast3?: string; userId?: string } | null>(null);
  const [checkingLink, setCheckingLink] = useState(false);

  // Défi OTP
  const [activeOtp, setActiveOtp] = useState<string | null>(null);
  const [otpExpiresAt, setOtpExpiresAt] = useState<string | null>(null);
  const [otpTargetUserId, setOtpTargetUserId] = useState<string>('');
  const [otpInput, setOtpInput] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);

  // Initialisation et rafraîchissement
  const getAuthHeaders = async () => {
    const token = await auth.currentUser?.getIdToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  // Vérifier la liaison du numéro actuel
  const checkPhoneLink = async (targetPhone = phoneNumber) => {
    setCheckingLink(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/founder/ussd/link-status?phoneNumber=${encodeURIComponent(targetPhone)}`, {
        headers
      });
      const data = await res.json();
      if (data.success) {
        setLinkStatus({ linked: data.linked, phoneLast3: data.phoneLast3, userId: data.userId });
      }
    } catch (err) {
      console.warn('[USSD Simulator] Erreur checkLink:', err);
    } finally {
      setCheckingLink(false);
    }
  };

  useEffect(() => {
    checkPhoneLink();
  }, [phoneNumber]);

  // Envoyer une commande au simulateur USSD
  const handleSendUssd = async (inputToSend?: string) => {
    const val = inputToSend !== undefined ? inputToSend : userInput;
    setLoading(true);
    setStatusMessage(null);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/ussd/simulate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sessionId,
          phoneNumber,
          input: val
        })
      });

      const data = await res.json();
      if (data.success) {
        setScreenText(data.response || 'Aucune réponse.');
        setIsSessionActive(!data.endSession);
        setUserInput('');
        if (data.endSession) {
          setStatusMessage('Session USSD terminée.');
        }
      } else {
        setStatusMessage(data.message || 'Erreur lors de la simulation.');
      }
    } catch (err: any) {
      setStatusMessage('Erreur de communication avec le simulateur.');
    } finally {
      setLoading(false);
    }
  };

  // Réinitialiser la session
  const resetSession = async () => {
    const newSessionId = `sim_${Date.now()}`;
    setSessionId(newSessionId);
    setIsSessionActive(true);
    setUserInput('');
    setStatusMessage(null);
    setLoading(true);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/ussd/simulate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sessionId: newSessionId,
          phoneNumber,
          input: ''
        })
      });
      const data = await res.json();
      if (data.success) {
        setScreenText(data.response || '');
      }
    } catch {
      setScreenText('AfriSOS Raphael:\n1 Envoyer mon SOS\n2 Alertes de ma zone\n3 Signaler incident\n4 Raphael (aide)\n5 Mon compte');
    } finally {
      setLoading(false);
    }
  };

  // Générer un défi OTP de test
  const handleGenerateTestOtp = async () => {
    setOtpLoading(true);
    setStatusMessage(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/ussd/test-link-otp', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          phoneNumber,
          userId: auth.currentUser?.uid || 'founder_sim_uid'
        })
      });

      const data = await res.json();
      if (data.success) {
        setActiveOtp(data.testOtp);
        setOtpExpiresAt(data.expiresAt);
        setOtpTargetUserId(data.targetUserId);
        setOtpInput(data.testOtp); // Pré-remplir pour faciliter le test
        setStatusMessage(`Code OTP généré : ${data.testOtp} (valide 5 min)`);
      } else {
        setStatusMessage(data.message || 'Erreur génération OTP.');
      }
    } catch {
      setStatusMessage('Erreur serveur lors de la génération OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  // Valider le code OTP et lier directement le numéro
  const handleVerifyOtp = async () => {
    if (!otpInput.trim()) return;
    setOtpLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/ussd/verify-link-otp', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          phoneNumber,
          otp: otpInput.trim(),
          userId: auth.currentUser?.uid || otpTargetUserId
        })
      });

      const data = await res.json();
      if (data.success) {
        setStatusMessage(data.message);
        setActiveOtp(null);
        await checkPhoneLink();
      } else {
        setStatusMessage(data.message || 'Échec vérification OTP.');
      }
    } catch {
      setStatusMessage('Erreur lors de la validation OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  // Délier le numéro
  const handleUnlink = async () => {
    setCheckingLink(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/ussd/unlink-phone', {
        method: 'POST',
        headers,
        body: JSON.stringify({ phoneNumber })
      });
      const data = await res.json();
      if (data.success) {
        setStatusMessage('Liaison supprimée.');
        await checkPhoneLink();
      }
    } catch {
      setStatusMessage('Erreur suppression liaison.');
    } finally {
      setCheckingLink(false);
    }
  };

  const padKeyClick = (key: string) => {
    setUserInput(prev => prev + key);
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#0E131F] border border-gray-200 dark:border-gray-800 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Smartphone className="w-6 h-6 text-amber-500" />
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                Simulateur USSD Raphaël (Indépendant Télécom)
              </h2>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Moteur de menus autonome avec sessions éphémères (90s), arbre d'états pur et sécurité des numéros (hash SHA-256 seul stocké).
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
              Mode dryRun (Souveraineté actif)
            </span>
          </div>
        </div>

        {/* Note de conformité souveraine */}
        <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            <strong>Règle de confidentialité stricte :</strong> Le numéro complet n'est jamais consigné en base. Seuls son empreinte <code>SHA-256</code> et ses 3 derniers chiffres (ex. ...{phoneNumber.slice(-3)}) sont traités. Le mode dryRun est systématiquement appliqué côté serveur.
          </div>
        </div>
      </div>

      {/* Grille principale : Téléphone rétro + Outils de liaison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Colonne Gauche : Combiné GSM Rétro (5 colonnes) */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="w-full max-w-[360px] bg-gray-900 rounded-[40px] p-5 border-4 border-gray-700 shadow-2xl relative">
            {/* Haut-parleur combiné */}
            <div className="w-16 h-1.5 bg-gray-700 rounded-full mx-auto mb-4" />

            {/* Écran LCD Rétro (Monochrome Vert/Ambre USSD) */}
            <div className="bg-[#1C2818] border-2 border-[#2F4428] rounded-xl p-3.5 shadow-inner min-h-[220px] flex flex-col justify-between font-mono">
              <div>
                {/* Barre de statut USSD */}
                <div className="flex items-center justify-between text-[10px] text-[#78A86B] border-b border-[#2F4428] pb-1 mb-2">
                  <div className="flex items-center gap-1">
                    <Radio className="w-3 h-3 animate-pulse" />
                    <span>USSD 2G/3G</span>
                  </div>
                  <span>{screenText.length}/160 car.</span>
                </div>

                {/* Texte USSD */}
                <div className="text-xs text-[#8BE278] whitespace-pre-wrap font-mono leading-relaxed select-all">
                  {screenText}
                </div>
              </div>

              {/* Statut session bas d'écran */}
              <div className="mt-2 pt-1 border-t border-[#2F4428] flex items-center justify-between text-[10px] text-[#78A86B]">
                <span>{isSessionActive ? '● Session en cours' : '○ Session terminée'}</span>
                <span className="text-amber-400 font-bold">[dryRun]</span>
              </div>
            </div>

            {/* Champ de saisie réponse */}
            <div className="mt-4 flex items-center gap-2">
              <input
                type="text"
                placeholder="Votre choix (ex: 1, 0, 00)..."
                value={userInput}
                onChange={e => setUserInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSendUssd()}
                disabled={loading}
                className="flex-1 bg-gray-800 border border-gray-700 text-white font-mono text-sm px-3 py-2 rounded-xl focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => handleSendUssd()}
                disabled={loading}
                className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold p-2 rounded-xl transition cursor-pointer"
                title="Envoyer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            {/* Pavé numérique tactile */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map(key => (
                <button
                  key={key}
                  type="button"
                  onClick={() => padKeyClick(key)}
                  className="bg-gray-800 hover:bg-gray-700 active:bg-amber-500/20 text-gray-200 font-mono text-base font-bold py-2 rounded-lg border border-gray-700/50 transition cursor-pointer shadow-sm"
                >
                  {key}
                </button>
              ))}
            </div>

            {/* Raccourcis de navigation USSD */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleSendUssd('0')}
                className="bg-gray-800 hover:bg-gray-700 text-amber-400 font-mono text-xs py-1.5 rounded-lg border border-gray-700 cursor-pointer"
              >
                0 : Retour
              </button>
              <button
                type="button"
                onClick={() => handleSendUssd('00')}
                className="bg-gray-800 hover:bg-gray-700 text-amber-400 font-mono text-xs py-1.5 rounded-lg border border-gray-700 cursor-pointer"
              >
                00 : Accueil
              </button>
              <button
                type="button"
                onClick={resetSession}
                className="bg-gray-800 hover:bg-gray-700 text-red-400 font-mono text-xs py-1.5 rounded-lg border border-gray-700 flex items-center justify-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Reset
              </button>
            </div>
          </div>
        </div>

        {/* Colonne Droite : Configuration & Liaison Numéro OTP (7 colonnes) */}
        <div className="lg:col-span-7 space-y-5">
          
          {/* 1. Configuration du Numéro Test */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0E131F] border border-gray-200 dark:border-gray-800 shadow-sm">
            <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2 mb-3">
              <Phone className="w-4 h-4 text-amber-500" />
              Numéro de téléphone test
            </h3>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mb-3">
              <input
                type="text"
                value={phoneNumber}
                onChange={e => setPhoneNumber(e.target.value)}
                placeholder="+2250701020304"
                className="flex-1 bg-gray-50 dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono text-sm px-3 py-2 rounded-xl focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => checkPhoneLink()}
                disabled={checkingLink}
                className="px-4 py-2 bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-xs font-bold rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingLink ? 'animate-spin' : ''}`} />
                Vérifier liaison
              </button>
            </div>

            {/* Presets rapides de test */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-gray-500 font-medium">SIM tests :</span>
              <button
                type="button"
                onClick={() => setPhoneNumber('+2250701020304')}
                className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-amber-500/20 font-mono transition cursor-pointer"
              >
                SIM 1 (+225 0701020304)
              </button>
              <button
                type="button"
                onClick={() => setPhoneNumber('+2250509080706')}
                className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-amber-500/20 font-mono transition cursor-pointer"
              >
                SIM 2 (+225 0509080706)
              </button>
              <button
                type="button"
                onClick={() => setPhoneNumber('+2250102030405')}
                className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-amber-500/20 font-mono transition cursor-pointer"
              >
                SIM 3 Anonyme (+225 0102030405)
              </button>
            </div>

            {/* Statut de liaison actuel */}
            <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500">Statut du numéro :</span>
                {linkStatus?.linked ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Lié au compte ({linkStatus.userId?.slice(0, 10)}...)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Non lié (Anonyme)
                  </span>
                )}
              </div>

              {linkStatus?.linked && (
                <button
                  type="button"
                  onClick={handleUnlink}
                  className="text-xs text-red-500 hover:text-red-700 underline font-medium cursor-pointer"
                >
                  Délier
                </button>
              )}
            </div>
          </div>

          {/* 2. Outil de Liaison OTP de Test */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0E131F] border border-gray-200 dark:border-gray-800 shadow-sm">
            <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2 mb-2">
              <KeyRound className="w-4 h-4 text-amber-500" />
              Liaison par défi OTP de test
            </h3>
            <p className="text-xs text-gray-600 dark:text-gray-400 mb-4">
              Génère un code OTP valide 5 minutes dans <code>otpChallenges</code> (aucun fournisseur externe ni SMS réel requis).
            </p>

            <div className="flex flex-wrap items-center gap-3 mb-4">
              <button
                type="button"
                onClick={handleGenerateTestOtp}
                disabled={otpLoading}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-bold text-xs rounded-xl shadow-sm transition cursor-pointer flex items-center gap-2"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Générer un OTP de test
              </button>

              {activeOtp && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700">
                  <span className="text-xs text-gray-600 dark:text-gray-300">Code actif :</span>
                  <span className="font-mono font-bold text-base text-amber-600 dark:text-amber-400 tracking-wider">
                    {activeOtp}
                  </span>
                  <span className="text-[10px] text-gray-500 flex items-center gap-1 ml-1">
                    <Clock className="w-3 h-3" /> 5 min
                  </span>
                </div>
              )}
            </div>

            {/* Validation rapide de l'OTP */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Entrez le code OTP (6 chiffres)"
                value={otpInput}
                onChange={e => setOtpInput(e.target.value)}
                maxLength={6}
                className="bg-gray-50 dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono text-sm px-3 py-2 rounded-xl focus:outline-none focus:border-amber-500 w-48 text-center tracking-widest"
              />
              <button
                type="button"
                onClick={handleVerifyOtp}
                disabled={otpLoading || otpInput.length < 6}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Valider & Lier
              </button>
            </div>
            <p className="text-[11px] text-gray-500 mt-2">
              Astuce : Vous pouvez aussi taper ce code à 6 chiffres directement dans 5 Mon compte puis 2 Recharger (écran USSD) !
            </p>
          </div>

          {/* 3. Inspecteur Technique de Session */}
          <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-800 text-xs font-mono space-y-1.5">
            <div className="font-bold text-gray-700 dark:text-gray-300 mb-1 flex items-center justify-between">
              <span>Inspecteur Session Active</span>
              <span className="text-[10px] text-gray-500">ID: {sessionId.slice(0, 16)}...</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-gray-600 dark:text-gray-400">
              <div>Phone Last 3 : <strong className="text-amber-500">...{phoneNumber.slice(-3)}</strong></div>
              <div>dryRun : <strong className="text-amber-500">true (forced)</strong></div>
              <div>Compte lié : <strong className={linkStatus?.linked ? 'text-emerald-500' : 'text-gray-400'}>{linkStatus?.linked ? 'Oui' : 'Non'}</strong></div>
              <div>Longueur écran : <strong>{screenText.length}/160 car.</strong></div>
            </div>

            {statusMessage && (
              <div className="mt-2 pt-2 border-t border-gray-200 dark:border-gray-800 text-amber-600 dark:text-amber-400 font-sans font-medium text-xs">
                ℹ️ {statusMessage}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};
