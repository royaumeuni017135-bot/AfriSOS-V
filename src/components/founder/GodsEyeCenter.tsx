import React, { useState, useEffect } from 'react';
import { 
  Eye, ShieldAlert, Sparkles, RefreshCw, Smartphone, CheckCircle, 
  AlertTriangle, Save, Play, Activity, ListFilter, AlertCircle
} from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { db, auth } from '../../config/firebase';
import { doc, setDoc, onSnapshot, collection, query, where, orderBy, getDocs, limit } from 'firebase/firestore';
import { useAuth, SystemConfig } from '../../context/AuthContext';
import { PushNotificationService, PushStatus } from '../../services/PushNotificationService';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';

const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  googleLoginEnabled: true,
  appleLoginEnabled: true,
  emailLoginEnabled: true,
  phoneLoginEnabled: false,
  phoneLinkEnabled: false,
  signupEnabled: true,
  maintenanceMode: false,
  maintenanceMessage: "Le système AfriSOS est actuellement en maintenance souveraine programmée. Le bouton SOS reste accessible à tout moment.",
  topupEnabled: true,
  sovereignSignalEnabled: true,
  globalBanner: {
    text: "Bienvenue sur AfriSOS, l'écosystème de vigilance citoyenne.",
    active: false
  }
};

export const GodsEyeCenter: React.FC = () => {
  const { user } = useAuth();
  const { setModuleStatus } = useModuleRegistry();
  
  // Real-time system configurations
  const [config, setConfig] = useState<SystemConfig>(DEFAULT_SYSTEM_CONFIG);
  const [loadingConfig, setLoadingConfig] = useState(true);
  
  // Local edit states (to support draft and safe save)
  const [maintenanceMessageInput, setMaintenanceMessageInput] = useState("");
  const [bannerTextInput, setBannerTextInput] = useState("");
  
  // Env variables status
  const [envStatus, setEnvStatus] = useState<Record<string, string>>({});
  const [loadingEnv, setLoadingEnv] = useState(false);
  
  // Real-time deployment audit logs
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  
  // Actions states
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [pendingConfirmAction, setPendingConfirmAction] = useState<{
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);

  // Push status & test states
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const [isPushTesting, setIsPushTesting] = useState(false);
  const [isPushSosTesting, setIsPushSosTesting] = useState(false);
  const [lastPushResult, setLastPushResult] = useState<string | null>(null);

  // Registered devices state
  const [devices, setDevices] = useState<any[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [swDiagnostic, setSwDiagnostic] = useState<import('../../services/PushNotificationService').ServiceWorkerDiagnostic | null>(null);
  const [lastPushMeta, setLastPushMeta] = useState<{ timestamp: number; type: string } | null>(null);

  // Subscribe to real-time public system configurations
  useEffect(() => {
    const configRef = doc(db, 'publicConfig', 'system');
    const unsub = onSnapshot(configRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data() as SystemConfig;
        setConfig(data);
        setMaintenanceMessageInput(data.maintenanceMessage || "");
        setBannerTextInput(data.globalBanner?.text || "");
      } else {
        setConfig(DEFAULT_SYSTEM_CONFIG);
        setMaintenanceMessageInput(DEFAULT_SYSTEM_CONFIG.maintenanceMessage);
        setBannerTextInput(DEFAULT_SYSTEM_CONFIG.globalBanner.text);
      }
      setLoadingConfig(false);
    }, (err) => {
      console.error('[GodsEye] Config error:', err);
      setLoadingConfig(false);
    });
    return () => unsub();
  }, []);

  // Subscribe to real-time deployment logs for system
  useEffect(() => {
    const logsRef = collection(db, 'deploymentAuditLogs');
    const q = query(
      logsRef,
      where('targetType', '==', 'SYSTEM'),
      orderBy('timestamp', 'desc'),
      limit(25)
    );

    const unsub = onSnapshot(q, (snap) => {
      const list: any[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() });
      });
      setAuditLogs(list);
      setLoadingLogs(false);
    }, (err) => {
      console.warn('[GodsEye] Logs error:', err);
      setLoadingLogs(false);
    });

    return () => unsub();
  }, []);

  const fetchEnvStatus = async () => {
    setLoadingEnv(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/admin/system/env-status', {
        headers: { 'Authorization': `Bearer ${idToken}` }
      });
      const data = await res.json();
      if (data.success && data.status) {
        setEnvStatus(data.status);
      }
    } catch (err) {
      console.error('[GodsEye] Env status error:', err);
    } finally {
      setLoadingEnv(false);
    }
  };

  const fetchDevices = async () => {
    setLoadingDevices(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/notifications/devices', {
        headers: { 'Authorization': `Bearer ${idToken}` }
      });
      const data = await res.json();
      if (data.success && data.devices) {
        setDevices(data.devices);
      }
    } catch (err) {
      console.error('[GodsEye] Devices fetch error:', err);
    } finally {
      setLoadingDevices(false);
    }
  };

  const fetchSwDiagnostic = async () => {
    const diag = await PushNotificationService.getServiceWorkerDiagnostic();
    setSwDiagnostic(diag);
  };

  const fetchLastPushTime = async () => {
    const meta = await PushNotificationService.getLastPushReceivedTime();
    setLastPushMeta(meta);
  };

  const checkPushSubscription = async () => {
    const status = await PushNotificationService.getPushStatus();
    setPushStatus(status);

    // Auto-resync: if current subscription exists on browser but is not in sync, register it silently
    if (status.subscribed && user?.id) {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        const subRes = await PushNotificationService.subscribeToPush(user.id, idToken);
        if (!subRes.success) {
          console.warn('[GodsEye] Auto-resync subscribe error:', subRes.error);
        }
      } catch (err) {
        console.warn('[GodsEye] Auto-sync push warning:', err);
      }
    }
    fetchDevices();
    fetchSwDiagnostic();
    fetchLastPushTime();
  };

  const handleSendEmptyTestPush = async () => {
    setIsPushTesting(true);
    setLastPushResult(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await PushNotificationService.sendEmptyTestNotification(user?.id || 'founder', idToken);
      if (res.success) {
        setLastPushResult(`✓ Push sans contenu transmis (${res.sentCount || 0} atteint(s)).`);
      } else {
        setLastPushResult(`✗ Échec : ${res.error}`);
      }
    } catch (err: any) {
      setLastPushResult(`✗ Erreur : ${err?.message || 'Réseau'}`);
    } finally {
      setIsPushTesting(false);
      fetchLastPushTime();
      fetchDevices();
    }
  };

  const handleDeleteDevice = async (tokenId: string) => {
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch(`/api/notifications/devices/${tokenId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${idToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: 'success', message: '✓ Appareil supprimé de Firestore.' });
        setTimeout(() => setFeedback(null), 3000);
        fetchDevices();
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: `Échec : ${err?.message}` });
    }
  };

  const handleResetDevices = async () => {
    setPendingConfirmAction({
      title: "🚨 CONFIRMER LA RÉINITIALISATION SOUVERAINE",
      description: "Cette action va purger tous les terminaux enregistrés pour le Fondateur dans Firestore (y compris les anciens documents btoa et 'founder'). Votre navigateur actuel sera désabonné puis proprement réabonné et enregistré sous le format unifié SHA-256. Voulez-vous continuer ?",
      onConfirm: async () => {
        setPendingConfirmAction(null);
        setIsPushTesting(true);
        try {
          const idToken = await auth.currentUser?.getIdToken();
          
          // 1. Backend Wipe
          const res = await fetch('/api/notifications/reset-devices', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${idToken}` }
          });
          const data = await res.json();
          if (data.success) {
            // 2. Unsubscribe current browser
            if (user?.id) {
              await PushNotificationService.unsubscribeFromPush(user.id, idToken);
            }
            
            // 3. Subscribe current browser fresh
            if (user?.id) {
              const subRes = await PushNotificationService.subscribeToPush(user.id, idToken);
              if (subRes.success) {
                setFeedback({ type: 'success', message: '✓ Tous les terminaux ont été purgés et votre appareil actuel a été proprement réabonné.' });
              } else {
                setFeedback({ type: 'success', message: `✓ Terminaux purgés. Erreur de réabonnement : ${subRes.error}` });
              }
            } else {
              setFeedback({ type: 'success', message: '✓ Tous les terminaux ont été purgés avec succès.' });
            }
            setTimeout(() => setFeedback(null), 5000);
          } else {
            setFeedback({ type: 'error', message: `Échec : ${data.error}` });
          }
        } catch (err: any) {
          setFeedback({ type: 'error', message: `Erreur : ${err?.message || err}` });
        } finally {
          setIsPushTesting(false);
          checkPushSubscription();
        }
      }
    });
  };

  const handleEnablePushLocal = async () => {
    setIsPushTesting(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (user?.id) {
        const subRes = await PushNotificationService.subscribeToPush(user.id, idToken);
        if (subRes.success) {
          setFeedback({ type: 'success', message: '✓ Notifications activées avec succès sur cet appareil.' });
        } else {
          setFeedback({ type: 'error', message: `Échec d'activation : ${subRes.error}` });
        }
        setTimeout(() => setFeedback(null), 4000);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: `Erreur : ${err?.message}` });
    } finally {
      setIsPushTesting(false);
      checkPushSubscription();
    }
  };

  useEffect(() => {
    fetchEnvStatus();
    checkPushSubscription();
  }, []);

  // Central save helper that writes to firestore publicConfig/system and logs audits
  const saveSystemConfigValue = async (newConfig: Partial<SystemConfig>, actionName: string) => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const configRef = doc(db, 'publicConfig', 'system');
      const updatedConfig = {
        ...config,
        ...newConfig,
        updatedAt: new Date().toISOString(),
        updatedBy: user.email || 'Fondateur'
      };

      await setDoc(configRef, updatedConfig, { merge: true });

      // Add to deployment audit logs
      const auditId = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'deploymentAuditLogs', auditId), {
        id: auditId,
        targetType: "SYSTEM",
        targetId: "publicConfig/system",
        action: actionName,
        performedBy: user.email || 'Fondateur',
        timestamp: new Date().toISOString(),
        category: "system"
      });

      setFeedback({ type: 'success', message: '✓ Modifications souveraines enregistrées avec succès.' });
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: any) {
      console.error('[GodsEye] Save error:', err);
      setFeedback({ type: 'error', message: `Échec de l'enregistrement : ${err?.message || 'Droits requis'}` });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleValue = (key: keyof SystemConfig, currentVal: boolean, label: string) => {
    const newVal = !currentVal;

    // Garde-fou : refuser de désactiver TOUTES les méthodes de connexion simultanément
    if (!newVal && (key === 'googleLoginEnabled' || key === 'appleLoginEnabled' || key === 'emailLoginEnabled' || key === 'phoneLoginEnabled')) {
      const googleVal = key === 'googleLoginEnabled' ? false : (config.googleLoginEnabled !== false);
      const appleVal = key === 'appleLoginEnabled' ? false : (config.appleLoginEnabled !== false);
      const emailVal = key === 'emailLoginEnabled' ? false : (config.emailLoginEnabled !== false);
      const phoneVal = key === 'phoneLoginEnabled' ? false : Boolean(config.phoneLoginEnabled);

      if (!googleVal && !appleVal && !emailVal && !phoneVal) {
        setFeedback({
          type: 'error',
          message: "Impossible de désactiver toutes les méthodes de connexion simultanément. Au moins un mode d'authentification doit rester disponible pour les citoyens."
        });
        return;
      }
    }
    
    // Safety warnings for sensitive cuts
    const isSensitive = (key === 'maintenanceMode' && newVal) || 
      (key === 'googleLoginEnabled' && !newVal) || 
      (key === 'appleLoginEnabled' && !newVal) || 
      (key === 'emailLoginEnabled' && !newVal) || 
      (key === 'phoneLoginEnabled' && !newVal) || 
      (key === 'signupEnabled' && !newVal);
    
    const triggerSave = async () => {
      await saveSystemConfigValue({ [key]: newVal }, `Interrupteur ${label} configuré sur ${newVal ? 'ACTIVÉ' : 'DÉSACTIVÉ'}`);
      if (key === 'topupEnabled') {
        try {
          await setModuleStatus('wallet_recharge', newVal ? 'ACTIVE' : 'MAINTENANCE');
        } catch (err) {
          console.warn('[GodsEye] Failed to sync wallet_recharge module status:', err);
        }
      }
    };

    if (isSensitive) {
      setPendingConfirmAction({
        title: `⚠️ ACTION SENSITIVE : ${label.toUpperCase()}`,
        description: `Êtes-vous absolument sûr de vouloir basculer la configuration de l'interrupteur "${label}" ? Cela peut affecter immédiatement l'accès de centaines de citoyens.`,
        onConfirm: () => {
          triggerSave();
          setPendingConfirmAction(null);
        }
      });
    } else {
      triggerSave();
    }
  };

  const handleSaveTextInputs = () => {
    saveSystemConfigValue({
      maintenanceMessage: maintenanceMessageInput.trim(),
      globalBanner: {
        text: bannerTextInput.trim(),
        active: config.globalBanner?.active || false
      }
    }, "Mise à jour des messages d'information (Maintenance / Bandeau)");
  };

  const handleTestPushNotification = async () => {
    setIsPushTesting(true);
    setLastPushResult(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const localSub = await PushNotificationService.getCurrentSubscription();
      const rawSub = localSub ? localSub.toJSON() : undefined;

      const res = await fetch('/api/notifications/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({
          subscription: rawSub
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.devices) {
          setDevices(data.devices);
        }
        setLastPushResult(`✓ ${data.sentCount} appareil(s) atteint(s).`);
      } else {
        setLastPushResult("✗ Échec : Aucun appareil abonné, cliquez sur Activer Push.");
      }
    } catch (err: any) {
      setLastPushResult(`✗ Erreur : ${err?.message || 'Réseau'}`);
    } finally {
      setIsPushTesting(false);
    }
  };

  const handleTestPushSosNotification = async () => {
    setIsPushSosTesting(true);
    setLastPushResult(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();

      const res = await fetch('/api/notifications/test-sos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLastPushResult(`✓ TEST SOS : ${data.sentCount} appareil(s) atteint(s).`);
      } else {
        setLastPushResult("✗ Échec SOS : " + (data.error || "Aucun appareil abonné"));
      }
    } catch (err: any) {
      setLastPushResult(`✗ Erreur SOS : ${err?.message || 'Réseau'}`);
    } finally {
      setIsPushSosTesting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[var(--text-primary)]">
      <PageHeader 
        title="L'Œil de Dieu" 
        subtitle="Vigilance et pilotage souverain global de l'infrastructure AfriSOS"
        icon={Eye}
      />

      {pushStatus?.permission === 'granted' && !pushStatus?.subscribed && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
            <span>⚠️ Notifications non activées sur cet appareil (Abonnement navigateur inactif).</span>
          </div>
          <button
            type="button"
            onClick={handleEnablePushLocal}
            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-black text-[10px] uppercase cursor-pointer"
          >
            Activer sur cet appareil
          </button>
        </div>
      )}

      {/* CONFIRM ACTION MODAL */}
      {pendingConfirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-[var(--card)] border-2 border-red-500 rounded-3xl p-6 space-y-4 text-white shadow-2xl">
            <h3 className="text-base font-black font-serif text-red-400 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-500 animate-pulse" />
              <span>{pendingConfirmAction.title}</span>
            </h3>
            <p className="text-xs text-gray-300 leading-relaxed">
              {pendingConfirmAction.description}
            </p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={pendingConfirmAction.onConfirm}
                className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-500 font-black text-xs text-white transition-all cursor-pointer"
              >
                Oui, appliquer la décision
              </button>
              <button
                onClick={() => setPendingConfirmAction(null)}
                className="px-4 py-3 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs hover:bg-gray-700 cursor-pointer"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div className={`p-4 rounded-2xl text-xs flex items-center gap-2.5 border ${
          feedback.type === 'success' 
            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25' 
            : feedback.type === 'info'
            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
            : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25'
        }`}>
          {feedback.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* INTERRUPTEURS DE SÉCURITÉ */}
        <div className="lg:col-span-2 space-y-6">
          <div className="p-6 rounded-3xl bg-[var(--card)] border border-[var(--gold)]/35 shadow-sm space-y-4">
            <h3 className="text-sm font-black font-serif text-[var(--gold)] flex items-center gap-2 border-b border-[var(--card-border)] pb-2.5">
              <Activity className="w-4 h-4" />
              <span>Interrupteurs de Sécurité Globaux</span>
            </h3>

            {loadingConfig ? (
              <div className="py-12 flex justify-center items-center">
                <RefreshCw className="w-6 h-6 animate-spin text-[var(--gold)]" />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                {[
                  { key: 'googleLoginEnabled', label: 'Connexion Google', desc: 'Permettre la connexion par Google' },
                  { key: 'appleLoginEnabled', label: 'Connexion Apple', desc: 'Permettre la connexion par Apple' },
                  { key: 'emailLoginEnabled', label: 'Connexion E-mail', desc: 'Permettre la connexion par e-mail / mot de passe' },
                  { key: 'phoneLoginEnabled', label: 'Connexion Téléphone', desc: 'Permettre la connexion par SMS OTP (+225)' },
                  { key: 'phoneLinkEnabled', label: 'Lier un numéro (profil)', desc: 'Permettre aux citoyens de lier leur numéro par SMS (désactivé par défaut)' },
                  { key: 'signupEnabled', label: 'Nouvelles Inscriptions', desc: 'Autoriser de nouveaux citoyens à s\'inscrire' },
                  { key: 'maintenanceMode', label: 'Mode Maintenance', desc: 'Activer l\'écran de verrouillage global' },
                  { key: 'topupEnabled', label: 'Formulaire de Recharge', desc: 'Permettre les recharges manuelles de la Boutique' },
                  { key: 'globalBannerActive', label: 'Bandeau d\'Information Global', desc: 'Afficher le bandeau défilant en haut' }
                ].map((item) => {
                  const val = item.key === 'globalBannerActive' 
                    ? config.globalBanner?.active 
                    : item.key === 'emailLoginEnabled' 
                    ? config.emailLoginEnabled !== false 
                    : (config as any)[item.key];
                  return (
                    <button
                      key={item.key}
                      onClick={() => {
                        if (item.key === 'globalBannerActive') {
                          handleToggleValue('globalBanner', config.globalBanner?.active || false, item.label);
                        } else {
                          handleToggleValue(item.key as keyof SystemConfig, Boolean(val), item.label);
                        }
                      }}
                      className={`p-4 rounded-2xl border text-left flex flex-col justify-between min-h-[96px] cursor-pointer transition-all active:scale-[0.98] ${
                        val
                          ? 'bg-[var(--gold)]/10 border-[var(--gold)] text-[var(--text-primary)]'
                          : 'bg-white/5 border-gray-800 text-gray-500'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-bold text-xs font-mono uppercase tracking-wide">{item.label}</span>
                        <div className={`w-3.5 h-3.5 rounded-full ${val ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
                      </div>
                      <span className="text-[10px] text-gray-400 mt-2 font-mono">{item.desc}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* SAISIE DES TEXTES SOUVERAINS */}
          <div className="p-6 rounded-3xl bg-[var(--card)] border border-[var(--card-border)] space-y-4">
            <h3 className="text-sm font-black font-serif text-[var(--gold)] flex items-center gap-2 border-b border-[var(--card-border)] pb-2.5">
              <Save className="w-4 h-4" />
              <span>Saisie des Textes de Communication</span>
            </h3>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-[10px] uppercase font-mono font-bold text-gray-400 mb-1.5">
                  Message officiel de l'écran de maintenance
                </label>
                <textarea
                  rows={3}
                  value={maintenanceMessageInput}
                  onChange={(e) => setMaintenanceMessageInput(e.target.value)}
                  className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-[var(--text-primary)] focus:border-[var(--gold)] outline-none"
                  placeholder="Expliquez la raison de la maintenance programmée..."
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-mono font-bold text-gray-400 mb-1.5">
                  Texte du bandeau d'information défilant (Global)
                </label>
                <input
                  type="text"
                  value={bannerTextInput}
                  onChange={(e) => setBannerTextInput(e.target.value)}
                  className="w-full p-3 rounded-xl bg-white/5 border border-gray-800 text-[var(--text-primary)] focus:border-[var(--gold)] outline-none"
                  placeholder="Saisissez un flash d'alerte ou message de bienvenue..."
                />
              </div>

              <button
                onClick={handleSaveTextInputs}
                disabled={isSaving}
                className="w-full py-3.5 rounded-2xl bg-[var(--gold)] hover:bg-[var(--gold-bright)] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-95 transition-all shadow-md cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4.5 h-4.5" />
                <span>Sauvegarder les messages</span>
              </button>
            </div>
          </div>
        </div>

        {/* SANTÉ SYSTÈME & VARIABLES ENV */}
        <div className="space-y-6">
          <div className="p-6 rounded-3xl bg-[var(--card)] border border-[var(--card-border)] space-y-4">
            <h3 className="text-sm font-black font-serif text-[var(--gold)] flex items-center gap-2 border-b border-[var(--card-border)] pb-2.5">
              <Activity className="w-4 h-4" />
              <span>Santé de l'Infrastructure</span>
            </h3>

            <div className="space-y-4 text-xs font-mono">
              <div className="p-3.5 rounded-2xl bg-white/5 border border-gray-800 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-gray-400 uppercase">Abonnement Push Fondateur</span>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                    pushStatus?.subscribed ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
                  }`}>
                    {pushStatus?.subscribed ? 'ACTIF (OUI)' : 'INACTIF (NON)'}
                  </span>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex gap-2">
                    <button
                      onClick={handleTestPushNotification}
                      disabled={isPushTesting || isPushSosTesting}
                      className="flex-1 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-[var(--text-primary)] border border-gray-700 text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                    >
                      <Play className="w-3.5 h-3.5 text-[var(--gold)]" />
                      <span>{isPushTesting ? 'Envoi...' : 'Tester le Push'}</span>
                    </button>
                    <button
                      onClick={checkPushSubscription}
                      className="p-2 rounded-xl bg-white/5 border border-gray-700 text-gray-400 hover:text-white"
                      title="Vérifier le statut"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    onClick={handleTestPushSosNotification}
                    disabled={isPushSosTesting || isPushTesting}
                    className="w-full py-2 rounded-xl bg-red-500/10 hover:bg-red-500/15 text-red-500 border border-red-500/30 text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                    <span>{isPushSosTesting ? 'Envoi...' : 'Tester le push SOS'}</span>
                  </button>
                </div>
                {lastPushResult && (
                  <div className="text-[9px] font-sans font-bold text-[var(--gold)] pt-1 space-y-0.5">
                    <div>{lastPushResult}</div>
                    <div className="text-[8px] text-gray-400">Accepté par le service push ; vérifie la réception sur ton téléphone.</div>
                  </div>
                )}

                {/* DEVICES LIST */}
                <div className="border-t border-gray-800/80 pt-3.5 space-y-2">
                  <span className="text-[10px] text-gray-400 uppercase tracking-wider block font-bold">Appareils actifs ({devices.length})</span>
                  
                  {loadingDevices ? (
                    <div className="py-2 flex justify-center"><RefreshCw className="w-3.5 h-3.5 animate-spin text-gray-400" /></div>
                  ) : devices.length === 0 ? (
                    <div className="text-[10px] text-gray-500 italic py-1">Aucun appareil enregistré dans Firestore.</div>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {devices.map((dev) => (
                        <div key={dev.id} className="p-2 rounded-xl bg-black/40 border border-gray-800 flex justify-between items-center text-[10px] gap-2">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="text-gray-300 font-bold truncate">{dev.userAgent || 'Navigateur Inconnu'}</div>
                            <div className="text-gray-500 text-[8px] font-mono flex items-center justify-between">
                              <span>Mise à jour: {new Date(dev.updatedAt).toLocaleDateString('fr-FR')}</span>
                              <span className="truncate ml-1">...{dev.endpoint.slice(-8)}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteDevice(dev.id)}
                            className="p-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-black cursor-pointer active:scale-95 transition-all text-[8px] uppercase tracking-wide shrink-0"
                            title="Supprimer de Firestore"
                          >
                            Supprimer
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleResetDevices}
                    disabled={isPushTesting}
                    className="w-full py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/30 text-rose-400 font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer mt-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isPushTesting ? 'animate-spin' : ''}`} />
                    <span>Réinitialiser mes appareils</span>
                  </button>
                </div>

                {/* DIAGNOSTIC DU SERVICE WORKER (PWA) */}
                <div className="border-t border-gray-800/80 pt-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-gray-400 uppercase tracking-wider font-bold">Diagnostic Service Worker</span>
                    <button type="button" onClick={fetchSwDiagnostic} className="text-gray-400 hover:text-white cursor-pointer" title="Rafraîchir diagnostic SW"><RefreshCw className="w-3 h-3" /></button>
                  </div>

                  {swDiagnostic?.updateAvailable && (
                    <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 font-bold text-[10px] flex items-center justify-between gap-2">
                      <span>⚠️ Mise à jour disponible : active ({swDiagnostic.version}) vs serveur ({swDiagnostic.expectedVersion})</span>
                    </div>
                  )}

                  <div className="p-2.5 rounded-xl bg-black/40 border border-gray-800 space-y-1 text-[10px]">
                    <div className="flex justify-between">
                      <span className="text-gray-400">Worker Actif :</span>
                      <span className="font-mono font-bold text-cyan-400">{swDiagnostic?.scriptName || 'sw.js'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Portée (Scope) :</span>
                      <span className="font-mono text-[9px] text-gray-300">{swDiagnostic?.scope || '/'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Version SW Actif :</span>
                      <span className="font-bold text-[var(--gold)]">{swDiagnostic?.version || 'inconnue'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Version SW Attendu :</span>
                      <span className="font-bold text-gray-300">{swDiagnostic?.expectedVersion || 'inconnue'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">État SW :</span>
                      <span className={`font-bold ${swDiagnostic?.state === 'actif' ? 'text-emerald-400' : 'text-amber-400'}`}>{swDiagnostic?.state || 'non enregistré'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Permission :</span>
                      <span className="font-bold text-gray-200">{swDiagnostic?.permission || 'default'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Fin Endpoint :</span>
                      <span className="font-mono text-[9px] text-gray-300">...{swDiagnostic?.endpointTail || 'aucun'}</span>
                    </div>
                    <div className="flex justify-between items-center pt-1 border-t border-gray-800/80">
                      <span className="text-gray-400">Dernier push reçu :</span>
                      <span className="font-bold text-emerald-400 text-right">
                        {lastPushMeta ? (
                          <>
                            {new Date(lastPushMeta.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            <span className="block text-[8px] uppercase tracking-tighter opacity-80">({lastPushMeta.type})</span>
                          </>
                        ) : 'Jamais'}
                      </span>
                    </div>
                    <p className="text-[9px] text-gray-500 italic pt-1 border-t border-gray-800/60 leading-tight">
                      💡 "Jamais" signifie qu'aucun push n'est arrivé depuis la dernière installation ou réinitialisation du Service Worker.
                    </p>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        const success = await PushNotificationService.showLocalTestNotification();
                        if (success) {
                          setFeedback({ type: 'success', message: '✓ Notification locale déclenchée ! Si elle s\'affiche, le problème est côté serveur.' });
                        } else {
                          setFeedback({ type: 'error', message: 'Échec de la notification locale (permissions ou navigateur non compatible).' });
                        }
                        setTimeout(() => setFeedback(null), 5000);
                      }}
                      className="flex-1 py-2 rounded-xl bg-[var(--gold)] hover:bg-[var(--gold-bright)] text-black font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all shadow-sm"
                    >
                      <span>Notification locale</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setFeedback({ type: 'info', message: 'Vérification et mise à jour du Service Worker...' });
                        const res = await PushNotificationService.updateServiceWorker();
                        setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                        setTimeout(() => setFeedback(null), 5000);
                      }}
                      className="flex-1 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-gray-700 text-gray-200 font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                    >
                      <span>Mettre à jour SW</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleSendEmptyTestPush}
                    disabled={isPushTesting}
                    className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-gray-700 text-[var(--gold)] font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                  >
                    <span>Push sans contenu</span>
                  </button>

                  <div className="text-[9px] text-gray-400 italic pt-1 leading-tight">
                    <strong>Interprétation :</strong> si la notification locale s'affiche, le problème est côté serveur (clés VAPID, chiffrement ou payload) ; sinon, côté service worker ou téléphone.
                  </div>
                </div>
              </div>

              {/* VARIABLES ENV (Noms seulement) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-gray-400 uppercase">Variables critiques</span>
                  <button onClick={fetchEnvStatus} className="text-gray-400 hover:text-white"><RefreshCw className="w-3 h-3" /></button>
                </div>
                
                {loadingEnv ? (
                  <div className="py-4 flex justify-center"><RefreshCw className="w-4 h-4 animate-spin text-gray-400" /></div>
                ) : (
                  <div className="space-y-1.5 text-[10px]">
                    {[
                      'VAPID_PUBLIC_KEY',
                      'VAPID_PRIVATE_KEY',
                      'VAPID_SUBJECT',
                      'CLOUDFLARE_R2_ACCOUNT_ID',
                      'CLOUDFLARE_R2_BUCKET_NAME',
                      'R2_PRIVATE_BUCKET_NAME'
                    ].map((key) => {
                      const present = envStatus[key] === 'présente';
                      return (
                        <div key={key} className="flex justify-between items-center p-2 rounded-lg bg-black/40 border border-gray-800/60">
                          <span className="text-gray-400 truncate pr-1">{key}</span>
                          <span className={present ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                            {present ? 'Présente' : 'Manquante'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* JOURNAL DE DÉPLOIEMENT & HISTORIQUE */}
      <div className="p-6 rounded-3xl bg-[var(--card)] border border-[var(--card-border)] space-y-4">
        <h3 className="text-sm font-black font-serif text-[var(--gold)] flex items-center gap-2 border-b border-[var(--card-border)] pb-2.5">
          <ListFilter className="w-4 h-4" />
          <span>Journal d'Audit de Déploiement Souverain (Changements Système)</span>
        </h3>

        {loadingLogs ? (
          <div className="py-8 flex justify-center"><RefreshCw className="w-5 h-5 animate-spin text-[var(--gold)]" /></div>
        ) : (
          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {auditLogs.map((log) => (
              <div key={log.id} className="p-3 rounded-xl bg-black/40 border border-gray-800 text-xs font-mono flex justify-between gap-3 flex-wrap">
                <div className="space-y-1 min-w-0">
                  <div className="text-white font-bold">{log.action}</div>
                  <div className="text-[10px] text-gray-400">Responsable : <span className="text-[var(--gold)] font-bold">{log.performedBy}</span></div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] text-gray-500">{new Date(log.timestamp).toLocaleString('fr-FR')}</span>
                </div>
              </div>
            ))}
            {auditLogs.length === 0 && (
              <p className="text-center text-gray-500 italic text-[11px] py-4">Aucun audit log système enregistré.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
