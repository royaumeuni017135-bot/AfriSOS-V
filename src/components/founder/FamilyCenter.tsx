import React, { useState, useEffect, useMemo } from 'react';
import { FounderFamilyGiftPanel } from './FounderFamilyGiftPanel';
import { 
  Users, 
  Search, 
  ShieldAlert, 
  ShieldCheck, 
  Lock, 
  Unlock, 
  MessageSquare, 
  Crown, 
  Trash2, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  Mail, 
  UserPlus, 
  Sparkles, 
  Filter, 
  X, 
  History,
  Send,
  RefreshCw,
  Info
} from 'lucide-react';
import { db, isFirestore } from '../../config/firebase';
import { collection, doc, onSnapshot, updateDoc, deleteDoc, setDoc, query, orderBy, limit } from 'firebase/firestore';
import { FamilyCircle } from '../../types';
import { 
  FAMILY_PLANS, 
  FamilyPlanInfo, 
  subscribeFamilyPlans, 
  saveFamilyPlansToFirestore 
} from '../../config/familyPlans';
import { FounderSandboxService } from '../../utils/founderSandbox';
import { useAuth } from '../../context/AuthContext';
import { FOUNDER_EMAIL, isSupremeFounder } from '../../config/founder';

export interface FamilyAuditLog {
  id: string;
  circleId: string;
  circleName: string;
  action: 'BLOCK' | 'UNBLOCK' | 'CHANGE_PLAN' | 'SEND_MESSAGE' | 'DELETE';
  performedBy: string;
  details: string;
  timestamp: string;
}

const AUDIT_STORAGE_KEY = 'afrisos_family_audit_logs_v1';
const CIRCLE_STORAGE_KEY = 'afrisos_family_circle_v1';

export const FamilyCenter: React.FC = () => {
  const { user, firebaseUser } = useAuth();
  const isFounder = FounderSandboxService.isFounder(user, firebaseUser);
  const founderEmail = user?.email || firebaseUser?.email || FOUNDER_EMAIL;

  // Active View Tab: 'circles' | 'plans' | 'audit'
  const [activeTab, setActiveTab] = useState<'circles' | 'plans' | 'audit'>('circles');

  // Family Plans Editing State (Partie A)
  const [familyPlans, setFamilyPlans] = useState<Record<'FREE' | 'PLUS' | 'PRO' | 'MAX', FamilyPlanInfo>>(FAMILY_PLANS);
  const [savingPlans, setSavingPlans] = useState(false);
  const [confirmSavePlansModalOpen, setConfirmSavePlansModalOpen] = useState(false);

  // Free Trial State (familySettings/main)
  const [trialEnabled, setTrialEnabled] = useState(false);
  const [trialDays, setTrialDays] = useState(7);
  const [trialCampaignId, setTrialCampaignId] = useState('');
  const [savingTrial, setSavingTrial] = useState(false);

  useEffect(() => {
    const unsub = subscribeFamilyPlans((updatedPlans) => {
      setFamilyPlans(updatedPlans);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isFirestore(db)) return;
    try {
      const ref = doc(db, 'familySettings', 'main');
      const unsub = onSnapshot(
        ref,
        (snap) => {
          if (snap.exists()) {
            const d: any = snap.data();
            setTrialEnabled(d?.trialEnabled === true);
            setTrialDays(Number(d?.trialDays) || 7);
            setTrialCampaignId(String(d?.trialCampaignId || ''));
          }
        },
        () => {}
      );
      return () => unsub();
    } catch {
      return;
    }
  }, []);

  const handleSaveTrial = async (newCampaign: boolean = false) => {
    setSavingTrial(true);
    try {
      const token = await firebaseUser?.getIdToken().catch(() => null);
      if (token) {
        const res = await fetch('/api/admin/family/trial-settings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            trialEnabled,
            trialDays: Number(trialDays),
            newCampaign
          })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Erreur lors de l'enregistrement de l'essai gratuit.");
        }
        if (data.settings?.trialCampaignId) {
          setTrialCampaignId(data.settings.trialCampaignId);
        }
      } else if (isFirestore(db)) {
        const nextCamp = newCampaign || !trialCampaignId ? `fam_camp_${Date.now()}` : trialCampaignId;
        await setDoc(
          doc(db, 'familySettings', 'main'),
          {
            trialEnabled,
            trialDays: Number(trialDays) || 7,
            trialCampaignId: nextCamp,
            updatedAt: new Date().toISOString(),
            updatedBy: founderEmail
          },
          { merge: true }
        );
        setTrialCampaignId(nextCamp);
      }
      await logFounderAction(
        'familySettings',
        'Essai Gratuit Family',
        'CHANGE_PLAN',
        `Essai gratuit Family ${trialEnabled ? 'activé' : 'désactivé'} (${trialDays}j)${newCampaign ? ' — Nouvelle campagne' : ''}`
      );
      showFeedback(
        newCampaign
          ? '🎁 Nouvelle campagne d’essai gratuit Family lancée pour tous les citoyens !'
          : '✅ Réglages de l’essai gratuit Family enregistrés.'
      );
    } catch (err: any) {
      showFeedback(`Erreur : ${err.message}`, 'error');
    } finally {
      setSavingTrial(false);
    }
  };

  const handleUpdatePlanField = (
    planKey: 'FREE' | 'PLUS' | 'PRO' | 'MAX',
    field: keyof FamilyPlanInfo,
    value: any
  ) => {
    setFamilyPlans(prev => {
      const copy = { ...prev };
      if (field === 'isRecommended' && value === true) {
        // Unset isRecommended on all other plans
        (Object.keys(copy) as Array<'FREE' | 'PLUS' | 'PRO' | 'MAX'>).forEach(k => {
          copy[k] = { ...copy[k], isRecommended: k === planKey };
        });
      } else {
        copy[planKey] = { ...copy[planKey], [field]: value };
      }
      return copy;
    });
  };

  const handleExecuteSaveFamilyPlans = async () => {
    setSavingPlans(true);
    try {
      const ok = await saveFamilyPlansToFirestore(familyPlans, founderEmail);
      if (ok) {
        await logFounderAction('pricing_config', 'Grille Tarifaire Family', 'CHANGE_PLAN', 'Mise à jour des tarifs et quotas des abonnements Family par le Fondateur');
        showFeedback('✅ Tarification et offres des abonnements Family mises à jour en direct !');
      } else {
        showFeedback('❌ Échec de l\'enregistrement des tarifs.', 'error');
      }
    } catch (err: any) {
      showFeedback(`Erreur : ${err.message}`, 'error');
    } finally {
      setSavingPlans(false);
      setConfirmSavePlansModalOpen(false);
    }
  };

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'BLOCKED'>('ALL');
  const [planFilter, setPlanFilter] = useState<'ALL' | 'FREE' | 'PLUS' | 'PRO' | 'MAX'>('ALL');

  // Real-time Firestore Circles state
  const [circles, setCircles] = useState<FamilyCircle[]>([]);
  const [loading, setLoading] = useState(true);

  // Audit Logs state
  const [auditLogs, setAuditLogs] = useState<FamilyAuditLog[]>(() => {
    try {
      const saved = localStorage.getItem(AUDIT_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Selected Circle for detail drawer
  const [selectedCircle, setSelectedCircle] = useState<FamilyCircle | null>(null);

  // Modals state
  const [blockModalTarget, setBlockModalTarget] = useState<FamilyCircle | null>(null);
  const [blockReason, setBlockReason] = useState('');

  const [messageModalTarget, setMessageModalTarget] = useState<FamilyCircle | null>(null);
  const [messageText, setMessageText] = useState('');

  const [planModalTarget, setPlanModalTarget] = useState<FamilyCircle | null>(null);
  const [selectedNewPlan, setSelectedNewPlan] = useState<'FREE' | 'PLUS' | 'PRO' | 'MAX'>('FREE');

  const [deleteModalTarget, setDeleteModalTarget] = useState<FamilyCircle | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');

  // Toast / feedback message
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showFeedback = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Helper to log founder action
  const logFounderAction = async (
    circleId: string,
    circleName: string,
    action: FamilyAuditLog['action'],
    details: string
  ) => {
    const newLog: FamilyAuditLog = {
      id: `log_fam_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      circleId,
      circleName,
      action,
      performedBy: founderEmail,
      details,
      timestamp: new Date().toISOString()
    };

    setAuditLogs(prev => [newLog, ...prev]);

    try {
      // Save locally
      const updatedLogs = [newLog, ...auditLogs];
      localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(updatedLogs.slice(0, 100)));

      // Save to Firestore if available
      if (isFirestore(db)) {
        await setDoc(doc(db, 'family_audit_logs', newLog.id), newLog);
      }
    } catch (err) {
      console.warn('[FamilyCenter] Error writing audit log:', err);
    }
  };

  // Load audit logs from Firestore
  useEffect(() => {
    if (!isFirestore(db)) return;
    try {
      const q = query(collection(db, 'family_audit_logs'), orderBy('timestamp', 'desc'), limit(50));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const remoteLogs: FamilyAuditLog[] = [];
        snapshot.forEach((docSnap) => {
          remoteLogs.push(docSnap.data() as FamilyAuditLog);
        });
        if (remoteLogs.length > 0) {
          setAuditLogs(remoteLogs);
        }
      }, (err) => {
        console.warn('[FamilyCenter] Audit logs snapshot failed:', err);
      });
      return () => unsubscribe();
    } catch (e) {
      console.warn('[FamilyCenter] Failed to attach audit snapshot listener:', e);
    }
  }, []);

  // Real-time Firestore query for familyCircles (sans faux cercles de démonstration)
  useEffect(() => {
    if (!isFirestore(db)) {
      setCircles([]);
      setLoading(false);
      return;
    }

    try {
      const q = collection(db, 'familyCircles');
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const fetchedCircles: FamilyCircle[] = [];
        snapshot.forEach((docSnap) => {
          fetchedCircles.push({ id: docSnap.id, ...docSnap.data() } as FamilyCircle);
        });
        setCircles(fetchedCircles);
        setLoading(false);
      }, (err) => {
        console.warn('[FamilyCenter] Firestore subscription failed:', err);
        setCircles([]);
        setLoading(false);
      });

      return () => unsubscribe();
    } catch (err) {
      console.warn('[FamilyCenter] Error attaching snapshot listener:', err);
      setCircles([]);
      setLoading(false);
    }
  }, []);

  // Filtered Circles list
  const filteredCircles = useMemo(() => {
    return circles.filter(circle => {
      const query = searchQuery.toLowerCase().trim();
      const owner = circle.members.find(m => m.role === 'OWNER') || circle.members[0];
      const ownerName = owner?.name || '';
      const ownerEmail = owner?.email || '';

      const matchesSearch = 
        !query ||
        circle.name.toLowerCase().includes(query) ||
        (circle.code && circle.code.toLowerCase().includes(query)) ||
        ownerName.toLowerCase().includes(query) ||
        ownerEmail.toLowerCase().includes(query);

      const isCircleBlocked = circle.status === 'BLOCKED';
      const matchesStatus = 
        statusFilter === 'ALL' ||
        (statusFilter === 'BLOCKED' && isCircleBlocked) ||
        (statusFilter === 'ACTIVE' && !isCircleBlocked);

      const matchesPlan = planFilter === 'ALL' || circle.plan === planFilter;

      return matchesSearch && matchesStatus && matchesPlan;
    });
  }, [circles, searchQuery, statusFilter, planFilter]);

  // Action 1: Toggle Block / Unblock Family
  const handleExecuteToggleBlock = async () => {
    if (!blockModalTarget) return;
    const isCurrentlyBlocked = blockModalTarget.status === 'BLOCKED';
    const nextStatus = isCurrentlyBlocked ? 'ACTIVE' : 'BLOCKED';
    const circleId = blockModalTarget.id;

    try {
      if (isFirestore(db)) {
        await updateDoc(doc(db, 'familyCircles', circleId), {
          status: nextStatus,
          blockedAt: nextStatus === 'BLOCKED' ? new Date().toISOString() : null,
          blockedBy: nextStatus === 'BLOCKED' ? founderEmail : null,
          blockedReason: nextStatus === 'BLOCKED' ? (blockReason.trim() || 'Décision administrative du Fondateur') : null,
          updatedAt: new Date().toISOString()
        });
      }

      // Update local state
      setCircles(prev => prev.map(c => {
        if (c.id === circleId) {
          return {
            ...c,
            status: nextStatus,
            blockedAt: nextStatus === 'BLOCKED' ? new Date().toISOString() : undefined,
            blockedBy: nextStatus === 'BLOCKED' ? founderEmail : undefined,
            blockedReason: nextStatus === 'BLOCKED' ? (blockReason.trim() || 'Décision administrative du Fondateur') : undefined
          };
        }
        return c;
      }));

      // Log action
      await logFounderAction(
        circleId,
        blockModalTarget.name,
        isCurrentlyBlocked ? 'UNBLOCK' : 'BLOCK',
        isCurrentlyBlocked 
          ? 'Cercle débloqué par le Fondateur.'
          : `Cercle suspendu. Motif : ${blockReason.trim() || 'Non spécifié'}`
      );

      showFeedback(
        isCurrentlyBlocked 
          ? `🟢 Le cercle "${blockModalTarget.name}" a été réactivé.` 
          : `🔴 Le cercle "${blockModalTarget.name}" a été bloqué par le Fondateur.`
      );
    } catch (err: any) {
      showFeedback(`Erreur lors de l'opération : ${err.message}`, 'error');
    } finally {
      setBlockModalTarget(null);
      setBlockReason('');
    }
  };

  // Action 2: Send Message to Family
  const handleExecuteSendMessage = async () => {
    if (!messageModalTarget || !messageText.trim()) return;
    const circleId = messageModalTarget.id;
    const payload = {
      text: messageText.trim(),
      sentAt: new Date().toISOString(),
      sentBy: founderEmail
    };

    try {
      if (isFirestore(db)) {
        await updateDoc(doc(db, 'familyCircles', circleId), {
          founderMessage: payload,
          updatedAt: new Date().toISOString()
        });
      }

      setCircles(prev => prev.map(c => {
        if (c.id === circleId) {
          return { ...c, founderMessage: payload };
        }
        return c;
      }));

      await logFounderAction(
        circleId,
        messageModalTarget.name,
        'SEND_MESSAGE',
        `Message Fondateur envoyé : "${messageText.trim().substring(0, 60)}..."`
      );

      showFeedback(`✉️ Message envoyé à la famille "${messageModalTarget.name}".`);
    } catch (err: any) {
      showFeedback(`Erreur lors de l'envoi : ${err.message}`, 'error');
    } finally {
      setMessageModalTarget(null);
      setMessageText('');
    }
  };

  // Action 3: Change Subscription Plan
  const handleExecuteChangePlan = async () => {
    if (!planModalTarget) return;
    const circleId = planModalTarget.id;
    const oldPlan = planModalTarget.plan;
    const newMaxMembers = familyPlans[selectedNewPlan]?.maxMembers ?? FAMILY_PLANS[selectedNewPlan]?.maxMembers ?? 2;

    try {
      if (isFirestore(db)) {
        const updatePayload: any = {
          plan: selectedNewPlan,
          maxMembers: newMaxMembers,
          updatedAt: new Date().toISOString()
        };
        if (selectedNewPlan === 'FREE') {
          updatePayload.active = false;
          updatePayload.isTrial = false;
          updatePayload.expiryDate = null;
        }
        await updateDoc(doc(db, 'familyCircles', circleId), updatePayload);
      }

      setCircles(prev => prev.map(c => {
        if (c.id === circleId) {
          return {
            ...c,
            plan: selectedNewPlan,
            maxMembers: newMaxMembers,
            ...(selectedNewPlan === 'FREE' ? { active: false, isTrial: false, expiryDate: null } : {})
          };
        }
        return c;
      }));

      await logFounderAction(
        circleId,
        planModalTarget.name,
        'CHANGE_PLAN',
        `Plan modifié : ${oldPlan} ➔ ${selectedNewPlan} (${newMaxMembers} membres max)`
      );

      showFeedback(`👑 Plan du cercle "${planModalTarget.name}" passé à ${selectedNewPlan} (${newMaxMembers} membres max).`);
    } catch (err: any) {
      showFeedback(`Erreur lors du changement de plan : ${err.message}`, 'error');
    } finally {
      setPlanModalTarget(null);
    }
  };

  // Action 4: Delete Family Circle
  const handleExecuteDeleteCircle = async () => {
    if (!deleteModalTarget || deleteConfirmInput.trim().toUpperCase() !== 'SUPPRIMER') return;
    const circleId = deleteModalTarget.id;

    try {
      if (isFirestore(db)) {
        await deleteDoc(doc(db, 'familyCircles', circleId));
      }

      // Remove from local storage cache if present
      const local = localStorage.getItem(CIRCLE_STORAGE_KEY);
      if (local) {
        try {
          const parsed = JSON.parse(local);
          if (parsed.id === circleId) {
            localStorage.removeItem(CIRCLE_STORAGE_KEY);
          }
        } catch {}
      }

      setCircles(prev => prev.filter(c => c.id !== circleId));

      await logFounderAction(
        circleId,
        deleteModalTarget.name,
        'DELETE',
        `Cercle familial définitivement supprimé par le Fondateur.`
      );

      showFeedback(`🗑️ Le cercle "${deleteModalTarget.name}" a été définitivement supprimé.`);
      if (selectedCircle?.id === circleId) {
        setSelectedCircle(null);
      }
    } catch (err: any) {
      showFeedback(`Erreur lors de la suppression : ${err.message}`, 'error');
    } finally {
      setDeleteModalTarget(null);
      setDeleteConfirmInput('');
    }
  };

  // Security Access Guard
  if (!isFounder) {
    return (
      <div className="p-6 text-center space-y-4 max-w-lg mx-auto my-12 bg-rose-500/10 border border-rose-500/30 rounded-3xl text-rose-600 dark:text-rose-400">
        <ShieldAlert className="w-12 h-12 mx-auto text-rose-600 dark:text-rose-400" />
        <h3 className="text-xl font-bold font-serif">Accès Réservé au Fondateur</h3>
        <p className="text-xs font-mono">
          Seul le Fondateur Suprême de la plateforme est autorisé à accéder au Centre de Gestion Family.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <FounderFamilyGiftPanel />
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#0C0F17] border border-[#E5E0D5] dark:border-[#D4AF37]/30 rounded-3xl p-5 sm:p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-pink-500/10 to-transparent rounded-full pointer-events-none" />
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-pink-500 to-rose-600 p-0.5 flex items-center justify-center text-white shadow-lg shrink-0">
              <div className="w-full h-full bg-[#0C0F17] rounded-[14px] flex items-center justify-center">
                <Users className="w-7 h-7 text-pink-500" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-black text-[#171513] dark:text-white font-serif">
                  Centre de Gestion Family
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-pink-500/10 border border-pink-500/30 text-pink-600 dark:text-pink-400">
                  FONDATION SOUVERAINE
                </span>
              </div>
              <p className="text-xs text-[#6B6661] dark:text-gray-400 font-mono mt-1">
                Supervision directe des cercles familiaux, suspensions, offres & messagerie dédiée.
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 bg-[#FAF7F0] dark:bg-black/60 p-1.5 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 w-full md:w-auto">
            <button
              onClick={() => setActiveTab('circles')}
              className={`flex-1 md:flex-initial px-4 py-2.5 rounded-xl font-mono text-xs font-bold transition-all min-h-[44px] flex items-center justify-center gap-2 cursor-pointer ${
                activeTab === 'circles'
                  ? 'bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Cercles Familiaux ({circles.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('plans')}
              className={`flex-1 md:flex-initial px-4 py-2.5 rounded-xl font-mono text-xs font-bold transition-all min-h-[44px] flex items-center justify-center gap-2 cursor-pointer ${
                activeTab === 'plans'
                  ? 'bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <Crown className="w-4 h-4 text-amber-400" />
              <span>Grille Tarifaire (Abonnements)</span>
            </button>

            <button
              onClick={() => setActiveTab('audit')}
              className={`flex-1 md:flex-initial px-4 py-2.5 rounded-xl font-mono text-xs font-bold transition-all min-h-[44px] flex items-center justify-center gap-2 cursor-pointer ${
                activeTab === 'audit'
                  ? 'bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-md'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Journal Actions ({auditLogs.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Toast */}
      {feedback && (
        <div className={`p-4 rounded-2xl font-mono text-xs font-bold border flex items-center gap-3 animate-in fade-in slide-in-from-top-2 shadow-lg ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
            : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-400'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertTriangle className="w-5 h-5 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* VIEW TAB 1: CIRCLES LIST */}
      {activeTab === 'circles' && (
        <div className="space-y-6">
          {/* Search & Filter Bar */}
          <div className="bg-white dark:bg-[#0C0F17] border border-[#E5E0D5] dark:border-gray-800 rounded-2xl p-4 space-y-4 shadow-sm">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Search input */}
              <div className="md:col-span-6 relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B6661] dark:text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par nom de famille, code ou email du propriétaire..."
                  className="w-full bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 rounded-xl pl-10 pr-4 py-3 min-h-[44px] text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-pink-500 transition-all"
                />
              </div>

              {/* Status filter */}
              <div className="md:col-span-3">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="w-full bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 rounded-xl px-3 py-3 min-h-[44px] text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-pink-500 cursor-pointer"
                >
                  <option value="ALL">Tous les Statuts</option>
                  <option value="ACTIVE">🟢 Actifs uniquement</option>
                  <option value="BLOCKED">🔴 Bloqués par le Fondateur</option>
                </select>
              </div>

              {/* Plan filter */}
              <div className="md:col-span-3">
                <select
                  value={planFilter}
                  onChange={(e) => setPlanFilter(e.target.value as any)}
                  className="w-full bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 rounded-xl px-3 py-3 min-h-[44px] text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-pink-500 cursor-pointer"
                >
                  <option value="ALL">Tous les Plans</option>
                  <option value="FREE">Plan Gratuit (FREE)</option>
                  <option value="PLUS">Plan PLUS</option>
                  <option value="PRO">Plan PRO</option>
                  <option value="MAX">Plan MAX</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-[#6B6661] dark:text-gray-400 pt-1 border-t border-[#E5E0D5] dark:border-gray-800/80">
              <span>Résultats : <strong>{filteredCircles.length}</strong> cercle(s) trouvé(s)</span>
              {(searchQuery || statusFilter !== 'ALL' || planFilter !== 'ALL') && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                    setPlanFilter('ALL');
                  }}
                  className="text-pink-600 dark:text-pink-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Réinitialiser filtres</span>
                </button>
              )}
            </div>
          </div>

          {/* Circles Grid */}
          {loading ? (
            <div className="p-12 text-center font-mono text-xs text-[#6B6661] dark:text-gray-400 space-y-2">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-pink-500" />
              <p>Chargement des cercles familiaux depuis Firestore...</p>
            </div>
          ) : filteredCircles.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-[#0C0F17] border border-[#E5E0D5] dark:border-gray-800 rounded-3xl space-y-3">
              <Users className="w-10 h-10 mx-auto text-[#6B6661] dark:text-gray-600" />
              <h4 className="font-serif font-bold text-[#171513] dark:text-white">Aucun cercle familial trouvé</h4>
              <p className="text-xs font-mono text-[#6B6661] dark:text-gray-400">
                Ajustez vos filtres de recherche ou attendez la création de nouveaux cercles par les citoyens.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredCircles.map((c) => {
                const owner = c.members.find(m => m.role === 'OWNER') || c.members[0];
                const isBlocked = c.status === 'BLOCKED';
                const planInfo = FAMILY_PLANS[c.plan || 'FREE'];
                const pendingInvitesCount = (c.invitations || []).filter(i => i.status === 'PENDING').length;

                return (
                  <div
                    key={c.id}
                    className={`bg-white dark:bg-[#0C0F17] border rounded-3xl p-5 space-y-4 transition-all shadow-md relative overflow-hidden flex flex-col justify-between ${
                      isBlocked 
                        ? 'border-rose-500/50 bg-rose-500/5' 
                        : 'border-[#E5E0D5] dark:border-gray-800 hover:border-pink-500/50'
                    }`}
                  >
                    {/* Background Status Indicator */}
                    {isBlocked && (
                      <div className="bg-rose-600 text-white text-[10px] font-mono font-black uppercase tracking-wider py-1 px-4 text-center -mx-5 -mt-5 mb-1 flex items-center justify-center gap-1.5">
                        <Lock className="w-3 h-3" />
                        <span>CERCLE FAMILIAL SUSPENDU PAR LE FONDATEUR</span>
                      </div>
                    )}

                    <div>
                      {/* Title & Badges */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-lg font-black text-[#171513] dark:text-white font-serif flex items-center gap-2">
                            <span>{c.name}</span>
                            {c.code && (
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 font-normal">
                                {c.code}
                              </span>
                            )}
                          </h3>
                          {c.description && (
                            <p className="text-xs text-[#6B6661] dark:text-gray-400 font-mono mt-0.5">
                              {c.description}
                            </p>
                          )}
                        </div>

                        {/* Plan Badge */}
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="px-3 py-1 rounded-full text-xs font-mono font-black bg-gradient-to-r from-amber-500/20 to-pink-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                            <Crown className="w-3.5 h-3.5 text-amber-500" />
                            <span>{planInfo ? planInfo.name : c.plan}</span>
                          </span>
                          <span className="text-[10px] font-mono text-[#6B6661] dark:text-gray-400">
                            Créé le : {new Date(c.createdAt).toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                      </div>

                      {/* Details Box */}
                      <div className="mt-4 p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800/80 space-y-2 text-xs font-mono text-[#57524D] dark:text-gray-300">
                        <div className="flex justify-between items-center py-1 border-b border-[#E5E0D5] dark:border-gray-800/60">
                          <span className="text-[#6B6661] dark:text-gray-400">Propriétaire :</span>
                          <span className="font-bold text-[#171513] dark:text-white">
                            {owner?.name || 'Inconnu'} ({owner?.email || c.ownerId})
                          </span>
                        </div>

                        <div className="flex justify-between items-center py-1 border-b border-[#E5E0D5] dark:border-gray-800/60">
                          <span className="text-[#6B6661] dark:text-gray-400">Membres Actifs :</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {c.members?.length || 0} / {planInfo?.maxMembers || 5} membre(s)
                          </span>
                        </div>

                        <div className="flex justify-between items-center py-1">
                          <span className="text-[#6B6661] dark:text-gray-400">Invitations en attente :</span>
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            {pendingInvitesCount} invitation(s)
                          </span>
                        </div>
                      </div>

                      {/* Founder Message Display if exists */}
                      {c.founderMessage && (
                        <div className="mt-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-mono space-y-1">
                          <div className="flex items-center justify-between font-bold">
                            <span className="flex items-center gap-1.5">
                              <MessageSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              <span>Message Fondateur Actif :</span>
                            </span>
                            <span className="text-[10px] text-amber-700/80 dark:text-amber-300/80">
                              {new Date(c.founderMessage.sentAt).toLocaleDateString('fr-FR')}
                            </span>
                          </div>
                          <p className="italic">"{c.founderMessage.text}"</p>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons Toolbar (Android First min 44px) */}
                    <div className="mt-4 pt-3 border-t border-[#E5E0D5] dark:border-gray-800 grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {/* Block / Unblock */}
                      <button
                        onClick={() => setBlockModalTarget(c)}
                        className={`min-h-[44px] px-3 py-2.5 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          isBlocked
                            ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                            : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                        }`}
                        title={isBlocked ? 'Débloquer cette famille' : 'Bloquer la famille'}
                      >
                        {isBlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                        <span>{isBlocked ? 'Débloquer' : 'Bloquer'}</span>
                      </button>

                      {/* Send Message */}
                      <button
                        onClick={() => setMessageModalTarget(c)}
                        className="min-h-[44px] px-3 py-2.5 rounded-xl font-mono text-xs font-bold bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        title="Envoyer un message officiel à la famille"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>Message</span>
                      </button>

                      {/* Change Plan */}
                      <button
                        onClick={() => {
                          setPlanModalTarget(c);
                          setSelectedNewPlan(c.plan || 'FREE');
                        }}
                        className="min-h-[44px] px-3 py-2.5 rounded-xl font-mono text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        title="Modifier l'abonnement"
                      >
                        <Crown className="w-4 h-4" />
                        <span>Offre</span>
                      </button>

                      {/* Delete */}
                      <button
                        onClick={() => setDeleteModalTarget(c)}
                        className="min-h-[44px] px-3 py-2.5 rounded-xl font-mono text-xs font-bold bg-red-600/10 hover:bg-red-600/20 text-red-600 dark:text-red-400 border border-red-500/30 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        title="Supprimer définitivement ce cercle"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Supprimer</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW TAB: GRILLE TARIFAIRE & ESSAI GRATUIT */}
      {activeTab === 'plans' && (
        <div className="space-y-6">
          {/* Carte Essai gratuit du Cercle Familial */}
          <div className="bg-white dark:bg-[#0C0F17] border border-emerald-500/30 rounded-3xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-base font-bold text-[#171513] dark:text-white font-serif flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-500" />
                  <span>🎁 Essai gratuit du Cercle Familial (Family Plus — 5 membres)</span>
                </h3>
                <p className="text-xs font-mono text-[#6B6661] dark:text-gray-400 mt-1">
                  Chaque propriétaire de cercle ne peut l'utiliser qu'une seule fois par campagne. À la fin du délai, le cercle repasse tout seul en Family Free (2 membres).
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full border font-mono font-bold text-xs ${
                  trialEnabled
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-gray-500/10 text-gray-600 dark:text-gray-400 border-gray-500/30'
                }`}
              >
                {trialEnabled ? 'ESSAI ACTIF' : 'ESSAI DÉSACTIVÉ'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <label className="flex items-center gap-2.5 min-h-[44px] font-mono text-xs font-bold text-[#171513] dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={trialEnabled}
                  onChange={(e) => setTrialEnabled(e.target.checked)}
                  className="w-4 h-4"
                />
                <span>Ouvrir l'essai gratuit aux citoyens</span>
              </label>

              <div>
                <label className="block text-[10px] font-mono font-bold text-[#6B6661] dark:text-gray-300 mb-1">
                  Durée de l'essai en jours (1 à 30)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={trialDays}
                  onChange={(e) => setTrialDays(Number(e.target.value))}
                  className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white font-mono font-black text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() => handleSaveTrial(false)}
                disabled={savingTrial}
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{savingTrial ? 'Enregistrement...' : "Enregistrer l'essai"}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-[#E5E0D5] dark:border-gray-800">
              <span className="text-[11px] font-mono text-[#6B6661] dark:text-gray-400">
                Campagne active : <strong>{trialCampaignId || 'aucune'}</strong>
              </span>
              <button
                type="button"
                onClick={() => handleSaveTrial(true)}
                disabled={savingTrial}
                className="text-xs font-mono font-bold text-amber-700 dark:text-amber-400 underline cursor-pointer min-h-[36px] disabled:opacity-50"
              >
                Nouvelle campagne (réactiver l'essai pour tous)
              </button>
            </div>
          </div>

          {/* Grille Tarifaire des 4 plans */}
          <div className="bg-white dark:bg-[#0C0F17] border border-[#E5E0D5] dark:border-gray-800 rounded-3xl p-5 space-y-5 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#171513] dark:text-white font-serif flex items-center gap-2">
                  <Crown className="w-5 h-5 text-amber-500" />
                  <span>Grille Tarifaire & Quotas des Abonnements Family</span>
                </h3>
                <p className="text-xs font-mono text-[#6B6661] dark:text-gray-400 mt-0.5">
                  Ces tarifs (`pricing_config/family_plans`) sont appliqués en direct côté citoyen et lors du paiement serveur.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExecuteSaveFamilyPlans}
                disabled={savingPlans}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-pink-600 text-white font-mono text-xs font-black shadow-md cursor-pointer disabled:opacity-50"
              >
                {savingPlans ? 'Enregistrement...' : 'Enregistrer la Grille Tarifaire'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(['FREE', 'PLUS', 'PRO', 'MAX'] as const).map((planKey) => {
                const plan = familyPlans[planKey] || FAMILY_PLANS[planKey];
                return (
                  <div
                    key={planKey}
                    className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 space-y-3 font-mono text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-serif font-black text-sm text-[#171513] dark:text-white">
                        {plan.name} ({planKey})
                      </span>
                      <label className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(plan.isRecommended)}
                          onChange={(e) => handleUpdatePlanField(planKey, 'isRecommended', e.target.checked)}
                        />
                        <span>Recommandé</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-[#6B6661] dark:text-gray-400 mb-1">Mensuel (FCFA)</label>
                        <input
                          type="number"
                          min={0}
                          disabled={planKey === 'FREE'}
                          value={plan.priceMonthlyXof}
                          onChange={(e) => handleUpdatePlanField(planKey, 'priceMonthlyXof', Number(e.target.value))}
                          className="w-full p-2 rounded-lg bg-white dark:bg-black border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-white font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#6B6661] dark:text-gray-400 mb-1">Annuel (FCFA)</label>
                        <input
                          type="number"
                          min={0}
                          disabled={planKey === 'FREE'}
                          value={plan.priceYearlyXof}
                          onChange={(e) => handleUpdatePlanField(planKey, 'priceYearlyXof', Number(e.target.value))}
                          className="w-full p-2 rounded-lg bg-white dark:bg-black border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-white font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#6B6661] dark:text-gray-400 mb-1">Membres Max</label>
                        <input
                          type="number"
                          min={2}
                          max={50}
                          value={plan.maxMembers}
                          onChange={(e) => handleUpdatePlanField(planKey, 'maxMembers', Number(e.target.value))}
                          className="w-full p-2 rounded-lg bg-white dark:bg-black border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-white font-bold"
                        />
                      </div>
                    </div>

                    <ul className="list-disc list-inside text-[11px] text-[#57524D] dark:text-gray-300 space-y-0.5 pt-1">
                      {(plan.features || []).map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW TAB 2: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="bg-white dark:bg-[#0C0F17] border border-[#E5E0D5] dark:border-gray-800 rounded-3xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#171513] dark:text-white font-serif flex items-center gap-2">
              <History className="w-5 h-5 text-pink-500" />
              <span>Journal Souverain des Actions (Cercle Familial)</span>
            </h3>
            <span className="text-xs font-mono text-[#6B6661] dark:text-gray-400">
              {auditLogs.length} entrée(s) enregistrée(s)
            </span>
          </div>

          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono text-[#6B6661] dark:text-gray-400 space-y-2">
              <Info className="w-6 h-6 mx-auto text-gray-500" />
              <p>Aucune action de modération enregistrée pour le moment.</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {auditLogs.map((log) => {
                let badgeStyle = 'bg-gray-500/10 text-gray-600 border-gray-500/30';
                let actionLabel: string = log.action;

                if (log.action === 'BLOCK') {
                  badgeStyle = 'bg-rose-500/10 text-rose-600 border-rose-500/30';
                  actionLabel = '🔴 BLOCAGE';
                } else if (log.action === 'UNBLOCK') {
                  badgeStyle = 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30';
                  actionLabel = '🟢 DÉBLOCAGE';
                } else if (log.action === 'CHANGE_PLAN') {
                  badgeStyle = 'bg-amber-500/10 text-amber-700 border-amber-500/30';
                  actionLabel = '👑 PLAN MODIFIÉ';
                } else if (log.action === 'SEND_MESSAGE') {
                  badgeStyle = 'bg-sky-500/10 text-sky-600 border-sky-500/30';
                  actionLabel = '✉️ MESSAGE ENVOYÉ';
                } else if (log.action === 'DELETE') {
                  badgeStyle = 'bg-red-600/10 text-red-600 border-red-500/30';
                  actionLabel = '🗑️ SUPPRESSION';
                }

                return (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs font-mono flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-md border font-bold text-[10px] ${badgeStyle}`}>
                          {actionLabel}
                        </span>
                        <strong className="text-[#171513] dark:text-white font-serif text-sm">
                          {log.circleName}
                        </strong>
                        <span className="text-[10px] text-[#6B6661] dark:text-gray-400">
                          (ID: {log.circleId})
                        </span>
                      </div>
                      <p className="text-[#57524D] dark:text-gray-300">{log.details}</p>
                    </div>

                    <div className="text-[10px] text-[#6B6661] dark:text-gray-400 shrink-0 text-left sm:text-right">
                      <div>Par : <strong>{log.performedBy}</strong></div>
                      <div>{new Date(log.timestamp).toLocaleString('fr-FR')}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CONFIRMATION MODAL 1: BLOCK / UNBLOCK */}
      {blockModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 light:bg-black/50 backdrop-blur-lg flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-rose-500/50 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/20 border border-rose-500 flex items-center justify-center shrink-0">
                {blockModalTarget.status === 'BLOCKED' ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </div>
              <h3 className="text-base font-bold font-serif text-[#171513] dark:text-white">
                {blockModalTarget.status === 'BLOCKED' ? 'Débloquer le cercle familial' : 'Suspendre le cercle familial'}
              </h3>
            </div>

            <p className="text-xs font-mono text-[#57524D] dark:text-gray-300 leading-relaxed">
              {blockModalTarget.status === 'BLOCKED' ? (
                <>
                  Voulez-vous réactiver le cercle familial <strong>"{blockModalTarget.name}"</strong> ? Les membres retrouveront l'accès au suivi GPS et aux alertes SOS.
                </>
              ) : (
                <>
                  Êtes-vous sûr de vouloir bloquer le cercle familial <strong>"{blockModalTarget.name}"</strong> ? Cette action restreindra le suivi GPS et les alertes SOS pour tous les membres de ce cercle.
                </>
              )}
            </p>

            {blockModalTarget.status !== 'BLOCKED' && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono font-bold text-[#6B6661] dark:text-gray-400 block">
                  Motif de la suspension (recommandé) :
                </label>
                <textarea
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="Ex : Utilisation abusive, vérification d'identité requise..."
                  rows={3}
                  className="w-full bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 rounded-xl p-3 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-rose-500"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => {
                  setBlockModalTarget(null);
                  setBlockReason('');
                }}
                className="px-4 py-2.5 rounded-xl font-mono text-xs font-bold text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white min-h-[44px] cursor-pointer"
              >
                Annuler
              </button>
              <button
                onClick={handleExecuteToggleBlock}
                className={`px-5 py-2.5 rounded-xl font-mono text-xs font-black min-h-[44px] text-white shadow-md transition-all cursor-pointer ${
                  blockModalTarget.status === 'BLOCKED'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {blockModalTarget.status === 'BLOCKED' ? 'Confirmer le déblocage' : 'Confirmer le blocage'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL 2: SEND MESSAGE */}
      {messageModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 light:bg-black/50 backdrop-blur-lg flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-sky-500/50 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative">
            <div className="flex items-center gap-3 text-sky-600 dark:text-sky-400">
              <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-500 flex items-center justify-center shrink-0">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold font-serif text-[#171513] dark:text-white">
                Message Souverain à "{messageModalTarget.name}"
              </h3>
            </div>

            <p className="text-xs font-mono text-[#57524D] dark:text-gray-300">
              Ce message sera affiché en évidence dans le Tableau de Bord Family du propriétaire et des membres de ce cercle.
            </p>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono font-bold text-[#6B6661] dark:text-gray-400 block">
                Contenu du message :
              </label>
              <textarea
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder="Rédigez votre message officiel..."
                rows={4}
                className="w-full bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 rounded-xl p-3 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => {
                  setMessageModalTarget(null);
                  setMessageText('');
                }}
                className="px-4 py-2.5 rounded-xl font-mono text-xs font-bold text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white min-h-[44px] cursor-pointer"
              >
                Annuler
              </button>
              <button
                disabled={!messageText.trim()}
                onClick={handleExecuteSendMessage}
                className="px-5 py-2.5 rounded-xl font-mono text-xs font-black min-h-[44px] bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white shadow-md transition-all cursor-pointer flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>Envoyer Message</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL 3: CHANGE PLAN */}
      {planModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 light:bg-black/50 backdrop-blur-lg flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-amber-500/50 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative">
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold font-serif text-[#171513] dark:text-white">
                Modifier l'offre de "{planModalTarget.name}"
              </h3>
            </div>

            <p className="text-xs font-mono text-[#57524D] dark:text-gray-300">
              Sélectionnez le niveau d'abonnement attribué à ce cercle (ex : sur-mesure ou offre promotionnelle souveraine).
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              {(['FREE', 'PLUS', 'PRO', 'MAX'] as const).map((p) => {
                const info = FAMILY_PLANS[p];
                const isSelected = selectedNewPlan === p;

                return (
                  <button
                    key={p}
                    onClick={() => setSelectedNewPlan(p)}
                    className={`p-3 rounded-2xl border text-left font-mono transition-all cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-amber-500/10 text-amber-800 dark:text-amber-300 ring-2 ring-amber-500/30'
                        : 'border-[#E5E0D5] dark:border-gray-800 bg-[#FAF7F0] dark:bg-black/40 text-[#57524D] dark:text-gray-300 hover:border-amber-500/50'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center justify-between">
                      <span>{info.name}</span>
                      {isSelected && <Crown className="w-3.5 h-3.5 text-amber-500" />}
                    </div>
                    <div className="text-[10px] text-[#6B6661] dark:text-gray-400 mt-1">
                      Max : {info.maxMembers} membres
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setPlanModalTarget(null)}
                className="px-4 py-2.5 rounded-xl font-mono text-xs font-bold text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white min-h-[44px] cursor-pointer"
              >
                Annuler
              </button>
              <button
                onClick={handleExecuteChangePlan}
                className="px-5 py-2.5 rounded-xl font-mono text-xs font-black min-h-[44px] bg-gradient-to-r from-amber-500 to-pink-600 text-white shadow-md transition-all cursor-pointer"
              >
                Valider l'Offre
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL 4: REINFORCED DELETE */}
      {deleteModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/85 light:bg-black/60 backdrop-blur-lg flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-red-600 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative">
            <div className="flex items-center gap-3 text-red-600">
              <div className="w-10 h-10 rounded-2xl bg-red-600/20 border border-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold font-serif text-[#171513] dark:text-white">
                Suppression Irréversible du Cercle
              </h3>
            </div>

            <div className="p-3.5 rounded-2xl bg-red-600/10 border border-red-600/30 text-red-700 dark:text-red-400 text-xs font-mono space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>ATTENTION : Action Définitive !</span>
              </p>
              <p>
                Vous allez supprimer le cercle familial <strong>"{deleteModalTarget.name}"</strong> (Code: {deleteModalTarget.code}). Tous les membres perdront leur rattachement.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono font-bold text-[#6B6661] dark:text-gray-400 block">
                Tapez <strong className="text-red-600">SUPPRIMER</strong> pour confirmer :
              </label>
              <input
                type="text"
                value={deleteConfirmInput}
                onChange={(e) => setDeleteConfirmInput(e.target.value)}
                placeholder="SUPPRIMER"
                className="w-full bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 rounded-xl p-3 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-red-600 uppercase"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => {
                  setDeleteModalTarget(null);
                  setDeleteConfirmInput('');
                }}
                className="px-4 py-2.5 rounded-xl font-mono text-xs font-bold text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white min-h-[44px] cursor-pointer"
              >
                Annuler
              </button>
              <button
                disabled={deleteConfirmInput.trim().toUpperCase() !== 'SUPPRIMER'}
                onClick={handleExecuteDeleteCircle}
                className="px-5 py-2.5 rounded-xl font-mono text-xs font-black min-h-[44px] bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white shadow-md transition-all cursor-pointer"
              >
                Supprimer Définitivement
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
