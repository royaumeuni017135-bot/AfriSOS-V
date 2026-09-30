import { SentinelProfile, SentinelleUser } from '../types';
import { SentinelService } from './SentinelService';
import { db, isFirestore } from '../config/firebase';
import { collection, doc, setDoc, getDoc, updateDoc } from 'firebase/firestore';

export interface SentinelDispatchAssessmentInput {
  userId: string;
  userName?: string;
  userTrustScore?: number;
  accountCreatedAt?: string;
  userLocation?: { lat: number; lng: number; city?: string; district?: string };
  incidentType: string;
  description: string;
  urgencyLevel: 'faible' | 'modérée' | 'critique';
  selectedCity?: string;
  currentTimeIso?: string;
  userConfirmedDoubleCheck?: boolean;
}

export interface SentinelDispatchResult {
  dispatchId: string;
  verdict: 'APPROVED_DISPATCH' | 'TO_VERIFY' | 'REJECTED';
  credibilityScore: number; // 0 à 100
  isNightTime: boolean;
  isNewAccount: boolean;
  isTestAlert: boolean;
  humanVerified: boolean;
  requiresDoubleConfirmation: boolean;
  doubleConfirmationQuestion?: string;
  targetedSentinelsCount: number;
  singleSentinelWarning: boolean;
  warningMessage?: string;
  incidentType: string;
  description: string;
  urgencyLevel: 'faible' | 'modérée' | 'critique';
  approximateZone: string;
  exactAddressRevealedOnAccept: boolean;
  userLocation?: { lat: number; lng: number; city?: string; district?: string };
  createdAt: string;
  status: 'PENDING_CONFIRMATION' | 'DISPATCHED_TO_VERIFY' | 'ACTIVE_DISPATCH' | 'RESOLVED' | 'CANCELLED';
  acceptedSentinelIds: string[];
  declinedSentinelIds: string[];
}

const DISPATCH_STORAGE_KEY = 'afrisos_sentinel_dispatches_v1';
const userDispatchHistoryInMemory: Record<string, number[]> = {};

export class SentinelDispatchService {

  /**
   * Vérifie la limite d'anti-abus : maximum 2 dispatchs par utilisateur par heure.
   */
  public static checkRateLimit(userId: string): { allowed: boolean; countInLastHour: number } {
    const now = Date.now();
    const oneHourAgo = now - 60 * 60 * 1000;
    if (!userDispatchHistoryInMemory[userId]) {
      userDispatchHistoryInMemory[userId] = [];
    }
    // Nettoyage des événements plus vieux d'une heure
    userDispatchHistoryInMemory[userId] = userDispatchHistoryInMemory[userId].filter(ts => ts > oneHourAgo);
    
    const count = userDispatchHistoryInMemory[userId].length;
    if (count >= 2) {
      return { allowed: false, countInLastHour: count };
    }
    userDispatchHistoryInMemory[userId].push(now);
    return { allowed: true, countInLastHour: count + 1 };
  }

  /**
   * Évalue la crédibilité du signalement et prépare le dispatch sécurisé des Sentinelles.
   */
  static async evaluateAndDispatch(
    input: SentinelDispatchAssessmentInput
  ): Promise<SentinelDispatchResult> {
    const now = input.currentTimeIso ? new Date(input.currentTimeIso) : new Date();
    const localHour = now.getHours();

    // 0. Anti-abus : Vérification de la limite de 2 dispatchs par heure
    const rateCheck = this.checkRateLimit(input.userId || 'anonymous');
    
    // Marquage alerte de test
    const uid = (input.userId || '').toLowerCase();
    const uname = (input.userName || '').toLowerCase();
    const isTestAlert = uid.includes('test') || uid.includes('guest') || uid.includes('demo') || uid.includes('anonymous') || uname.includes('test') || uname.includes('demo');

    if (!rateCheck.allowed) {
      return {
        dispatchId: `dispatch_limit_${Date.now()}`,
        verdict: 'REJECTED',
        credibilityScore: 0,
        isNightTime: false,
        isNewAccount: false,
        isTestAlert,
        humanVerified: false,
        requiresDoubleConfirmation: false,
        targetedSentinelsCount: 0,
        singleSentinelWarning: false,
        warningMessage: "Limite de dispatchs atteinte : vous ne pouvez pas lancer plus de 2 demandes de Sentinelles par heure. En cas d'urgence grave, appelez directement Police Secours (170) ou Pompiers (180).",
        incidentType: input.incidentType,
        description: input.description,
        urgencyLevel: input.urgencyLevel,
        approximateZone: input.userLocation?.district || input.selectedCity || 'Abidjan',
        exactAddressRevealedOnAccept: false,
        userLocation: input.userLocation,
        createdAt: now.toISOString(),
        status: 'CANCELLED',
        acceptedSentinelIds: [],
        declinedSentinelIds: []
      };
    }

    // 1. Filtre Heure de Nuit (22h00 à 06h00)
    const isNightTime = localHour >= 22 || localHour < 6;

    // 2. Filtre Ancienneté du Compte (< 24h)
    let isNewAccount = false;
    if (input.accountCreatedAt) {
      const createdTime = new Date(input.accountCreatedAt).getTime();
      const ageInHours = (now.getTime() - createdTime) / (1000 * 60 * 60);
      if (ageInHours < 24) {
        isNewAccount = true;
      }
    } else {
      isNewAccount = true;
    }

    // 3. Calcul du Score de Crédibilité / Vigilance (0 à 100)
    const baseTrust = typeof input.userTrustScore === 'number' ? input.userTrustScore : 50;
    let credibilityScore = baseTrust;

    if (isNewAccount) credibilityScore -= 30;
    if (isNightTime) credibilityScore -= 20;
    if (input.urgencyLevel === 'critique') credibilityScore += 15;

    credibilityScore = Math.min(100, Math.max(0, credibilityScore));

    // 4. Règle de Double Confirmation (Nuit, Nouveau compte ou Score Bas)
    const isHighTrustAndCritical = input.urgencyLevel === 'critique' && baseTrust >= 75 && !isNewAccount;
    const isRiskCase = isNightTime || isNewAccount || credibilityScore < 60;
    
    let requiresDoubleConfirmation = isRiskCase && !isHighTrustAndCritical;

    if (input.userConfirmedDoubleCheck) {
      requiresDoubleConfirmation = false;
    }

    // 5. Détermination du Verdict de Dispatch
    let verdict: 'APPROVED_DISPATCH' | 'TO_VERIFY' | 'REJECTED' = 'APPROVED_DISPATCH';
    if (requiresDoubleConfirmation) {
      verdict = 'TO_VERIFY';
    } else if (credibilityScore < 30) {
      verdict = 'TO_VERIFY';
    }

    // 6. Ciblage des Sentinelles
    const approximateZone = input.userLocation?.district 
      ? `${input.userLocation.district}, ${input.selectedCity || 'Abidjan'} (Secteur ~500m)`
      : `${input.selectedCity || 'Abidjan'} (Secteur Général)`;

    const activeSentinels = await this.getActiveSentinelsForZone(input.selectedCity || 'Abidjan', input.userLocation?.district);
    const targetedCount = activeSentinels.length;

    let singleSentinelWarning = false;
    let warningMessage: string | undefined = undefined;

    if (targetedCount === 1) {
      singleSentinelWarning = true;
      warningMessage = "Aucune autre Sentinelle disponible à proximité — évitez de vous déplacer seul(e), privilégiez d'alerter les secours officiels.";
    } else if (targetedCount === 0) {
      warningMessage = "Aucune Sentinelle disponible actuellement dans ce secteur. Contacter directement les secours officiels.";
    }

    const dispatchId = `dispatch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const dispatchResult: SentinelDispatchResult = {
      dispatchId,
      verdict,
      credibilityScore,
      isNightTime,
      isNewAccount,
      isTestAlert,
      humanVerified: false, // Champ obligatoire : vérification humaine requise avant notification massive
      requiresDoubleConfirmation,
      doubleConfirmationQuestion: requiresDoubleConfirmation
        ? "Pouvez-vous confirmer votre position exacte et que vous êtes en sécurité pour répondre aux Sentinelles avant leur déplacement ?"
        : undefined,
      targetedSentinelsCount: targetedCount,
      singleSentinelWarning,
      warningMessage,
      incidentType: input.incidentType,
      description: input.description,
      urgencyLevel: input.urgencyLevel,
      approximateZone,
      exactAddressRevealedOnAccept: false,
      userLocation: input.userLocation,
      createdAt: now.toISOString(),
      status: requiresDoubleConfirmation ? 'PENDING_CONFIRMATION' : (verdict === 'TO_VERIFY' ? 'DISPATCHED_TO_VERIFY' : 'ACTIVE_DISPATCH'),
      acceptedSentinelIds: [],
      declinedSentinelIds: []
    };

    // Sauvegarde pérenne dans le stockage local et Firestore
    this.saveDispatchRecord(dispatchResult);

    return dispatchResult;
  }

  /**
   * Récupère les Sentinelles actives disponibles dans une zone ou métropole.
   */
  static async getActiveSentinelsForZone(city: string, district?: string): Promise<SentinelProfile[]> {
    const allProfiles = SentinelService.getStoredProfiles();
    
    // Filtrer les Sentinelles actives (statut ACTIVE et non suspendues/en pause)
    const activeSentinels = allProfiles.filter(p => p.status === 'ACTIVE' && p.role !== 'USER');

    if (activeSentinels.length > 0) {
      return activeSentinels;
    }

    return activeSentinels;
  }

  /**
   * Réponse d'une Sentinelle à une demande de dispatch (J'y vais / Je ne peux pas).
   * RÈGLES STRICTES : Un refus ("Je ne peux pas") n'entraîne AUCUNE pénalité de score ni d'XP.
   */
  static async handleSentinelResponse(
    dispatchId: string,
    sentinelUserId: string,
    action: 'ACCEPT' | 'DECLINE'
  ): Promise<{ success: boolean; dispatch?: SentinelDispatchResult; message: string }> {
    const dispatches = this.getStoredDispatches();
    const target = dispatches.find(d => d.dispatchId === dispatchId);

    if (!target) {
      return { success: false, message: "Demande de dispatch introuvable ou expirée." };
    }

    if (action === 'ACCEPT') {
      if (!target.acceptedSentinelIds.includes(sentinelUserId)) {
        target.acceptedSentinelIds.push(sentinelUserId);
      }
      target.exactAddressRevealedOnAccept = true;
      target.status = 'ACTIVE_DISPATCH';

      // Enregistrer l'action positive pour gratifier la Sentinelle (+15 XP)
      await SentinelService.recordAction(
        sentinelUserId, 
        'mission_complete', 
        dispatchId, 
        `Acceptation d'intervention Sentinelle : ${target.incidentType} (${target.approximateZone})`
      );
    } else if (action === 'DECLINE') {
      if (!target.declinedSentinelIds.includes(sentinelUserId)) {
        target.declinedSentinelIds.push(sentinelUserId);
      }
      // AUCUNE PÉNALITÉ NI BAISSE DE TRUSTSCORE (Droit de refus absolu et souverain)
    }

    this.saveDispatchRecord(target);

    const message = action === 'ACCEPT'
      ? "Intervention acceptée ! L'adresse exacte et l'itinéraire sont maintenant affichés."
      : "Refus enregistré sans aucune pénalité sur votre profil. Merci pour votre réactivité.";

    return {
      success: true,
      dispatch: target,
      message
    };
  }

  /**
   * Enregistre le dossier de dispatch dans localStorage et Firestore /sentinel_dispatches.
   */
  static saveDispatchRecord(dispatch: SentinelDispatchResult): void {
    try {
      const list = this.getStoredDispatches();
      const index = list.findIndex(d => d.dispatchId === dispatch.dispatchId);
      if (index >= 0) {
        list[index] = dispatch;
      } else {
        list.unshift(dispatch);
      }
      localStorage.setItem(DISPATCH_STORAGE_KEY, JSON.stringify(list.slice(0, 50)));

      if (isFirestore(db)) {
        const ref = doc(db, 'sentinel_dispatches', dispatch.dispatchId);
        setDoc(ref, dispatch, { merge: true }).catch(err => {
          console.warn('[SentinelDispatchService] Firestore saveDispatch error:', err);
        });
      }
    } catch (e) {
      console.warn('[SentinelDispatchService] Save dispatch error:', e);
    }
  }

  /**
   * Récupère la liste locale des dispatches.
   */
  static getStoredDispatches(): SentinelDispatchResult[] {
    try {
      const raw = localStorage.getItem(DISPATCH_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
}
