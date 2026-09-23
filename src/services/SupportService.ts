import { doc, setDoc, getDoc, collection, getDocs } from 'firebase/firestore';
import { db, isFirestore } from '../config/firebase';
import { SentinelleUser } from '../types';
import { NotificationRepository } from '../repositories/NotificationRepository';

export type SupportTicketStatus = 'NOUVEAU' | 'EN_COURS' | 'EN_ATTENTE_UTILISATEUR' | 'RESOLU';

export interface SupportMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'support';
  senderAvatar?: string;
  content: string;
  timestamp: string;
  read: boolean;
}

export interface SupportConversation {
  id: string; // userId
  userId: string;
  userName: string;
  userAvatar: string;
  userEmail?: string;
  userLevel?: string;
  userTrustScore?: number;
  userCity?: string;
  status: SupportTicketStatus;
  lastMessage: string;
  lastMessageTime: string;
  unreadCountUser: number;
  unreadCountSupport: number;
  createdAt: string;
  updatedAt: string;
}

const CONVS_STORAGE_KEY = 'afrisos_support_conversations_v1';
const MESSAGES_PREFIX = 'afrisos_support_msg_';

/**
 * Mappe les anciens statuts vers les 4 statuts normés AfriSOS
 */
function normalizeStatus(status: any): SupportTicketStatus {
  if (status === 'NOUVEAU' || status === 'EN_COURS' || status === 'EN_ATTENTE_UTILISATEUR' || status === 'RESOLU') {
    return status;
  }
  switch (status) {
    case 'open':
    case 'waiting':
      return 'NOUVEAU';
    case 'replied':
      return 'EN_ATTENTE_UTILISATEUR';
    case 'resolved':
      return 'RESOLU';
    default:
      return 'NOUVEAU';
  }
}

export class SupportService {
  
  // 1. Obtenir ou initialiser la conversation d'un utilisateur
  static getOrCreateConversation(user: SentinelleUser): SupportConversation {
    const allConvs = this.getAllConversationsLocal();
    let conv = allConvs.find(c => c.userId === user.id);

    if (!conv) {
      conv = {
        id: user.id,
        userId: user.id,
        userName: user.name,
        userAvatar: user.avatar,
        userEmail: user.email,
        userLevel: user.level,
        userTrustScore: user.trustScore,
        userCity: user.city,
        status: 'NOUVEAU',
        lastMessage: 'Conversation ouverte avec l\'équipe d\'assistance.',
        lastMessageTime: new Date().toISOString(),
        unreadCountUser: 0,
        unreadCountSupport: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      allConvs.unshift(conv);
      this.saveConversationsLocal(allConvs);
      this.syncConversationToFirestore(conv);
    } else {
      // Normaliser le statut et mettre à jour les infos profil
      conv.status = normalizeStatus(conv.status);
      conv.userName = user.name;
      conv.userAvatar = user.avatar;
      conv.userEmail = user.email || conv.userEmail;
      conv.userTrustScore = user.trustScore;
      this.updateConversationLocal(conv);
    }

    return conv;
  }

  // 2. Obtenir tous les messages d'un utilisateur
  static getMessages(userId: string): SupportMessage[] {
    try {
      const raw = localStorage.getItem(`${MESSAGES_PREFIX}${userId}`);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (e) {
      console.error('[SupportService] Erreur lecture messages:', e);
    }
    return [];
  }

  /**
   * Joue un carillon sonore in-app lorsque l'application est active au premier plan.
   * NOTE ARCHITECTURALE PWA / ANDROID :
   * - Ce son Web Audio ne retentit QUE si l'application / PWA est ouverte et active au premier plan.
   * - Si l'application / PWA est en arrière-plan ou fermée, seul un Push Service Worker (FCM / Web Push)
   *   peut réveiller le système Android et émettre la sonnerie système native du téléphone (fonctionnalité serveur future).
   */
  static playInAppSupportChime(): void {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5

      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Le contexte audio peut être restreint par la politique du navigateur
    }
  }

  // 3. Envoi d'un vrai message par l'utilisateur vers l'Assistance
  static sendMessageFromUser(user: SentinelleUser, content: string): SupportMessage {
    const trimmed = content.trim();
    if (!trimmed) throw new Error('Le message ne peut pas être vide.');

    const conv = this.getOrCreateConversation(user);

    const newMsg: SupportMessage = {
      id: `msg_u_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      conversationId: user.id,
      senderId: user.id,
      senderName: user.name,
      senderRole: 'user',
      senderAvatar: user.avatar,
      content: trimmed,
      timestamp: new Date().toISOString(),
      read: true
    };

    // Sauvegarde locale du message
    this.saveMessageLocal(user.id, newMsg);

    // Mise à jour de la conversation vers le statut 'NOUVEAU'
    conv.status = 'NOUVEAU';
    conv.lastMessage = trimmed;
    conv.lastMessageTime = newMsg.timestamp;
    conv.unreadCountSupport = (conv.unreadCountSupport || 0) + 1;
    conv.updatedAt = newMsg.timestamp;
    this.updateConversationLocal(conv);

    // Notification interne pour l'équipe Assistance / Fondateur
    try {
      NotificationRepository.add({
        type: 'support',
        title: `🆘 Nouvelle demande Support : ${user.name}`,
        message: trimmed.length > 90 ? `${trimmed.substring(0, 90)}...` : trimmed
      });
    } catch (e) {
      console.warn('[SupportService] Notification creation warning:', e);
    }

    // Carillon in-app si application ouverte au premier plan
    this.playInAppSupportChime();

    // Synchronisation Firestore
    this.syncMessageToFirestore(newMsg);
    this.syncConversationToFirestore(conv);

    return newMsg;
  }

  // 4. Envoi d'une vraie réponse par un conseiller humain vers l'utilisateur
  static sendMessageFromSupport(adminUser: SentinelleUser, targetUserId: string, content: string): SupportMessage {
    const trimmed = content.trim();
    if (!trimmed) throw new Error('Le message ne peut pas être vide.');

    const allConvs = this.getAllConversationsLocal();
    const conv = allConvs.find(c => c.userId === targetUserId);
    if (!conv) throw new Error('Conversation introuvable.');

    const newMsg: SupportMessage = {
      id: `msg_s_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      conversationId: targetUserId,
      senderId: adminUser.id || 'afrisos_support_agent',
      senderName: adminUser.name || 'Conseiller AfriSOS',
      senderRole: 'support',
      senderAvatar: '/branding/afrisos-symbol.svg',
      content: trimmed,
      timestamp: new Date().toISOString(),
      read: false
    };

    // Sauvegarde locale du message
    this.saveMessageLocal(targetUserId, newMsg);

    // Mise à jour de la conversation vers 'EN_ATTENTE_UTILISATEUR'
    conv.status = 'EN_ATTENTE_UTILISATEUR';
    conv.lastMessage = trimmed;
    conv.lastMessageTime = newMsg.timestamp;
    conv.unreadCountUser = (conv.unreadCountUser || 0) + 1;
    conv.unreadCountSupport = 0; // Traité par le support
    conv.updatedAt = newMsg.timestamp;
    this.updateConversationLocal(conv);

    // Notification in-app pour le citoyen
    try {
      NotificationRepository.add({
        type: 'support',
        title: `💬 Réponse de l'Assistance AfriSOS`,
        message: trimmed.length > 90 ? `${trimmed.substring(0, 90)}...` : trimmed
      });
    } catch (e) {
      console.warn('[SupportService] Notification creation warning:', e);
    }

    // Carillon in-app si application ouverte au premier plan
    this.playInAppSupportChime();

    // Synchronisation Firestore
    this.syncMessageToFirestore(newMsg);
    this.syncConversationToFirestore(conv);

    return newMsg;
  }

  // 5. Mettre à jour manuellement le statut d'un ticket
  static updateConversationStatus(userId: string, newStatus: SupportTicketStatus): void {
    const convs = this.getAllConversationsLocal();
    const conv = convs.find(c => c.userId === userId);
    if (conv) {
      conv.status = newStatus;
      conv.updatedAt = new Date().toISOString();
      this.updateConversationLocal(conv);
      this.syncConversationToFirestore(conv);
    }
  }

  // 6. Marquer comme résolu
  static markConversationResolved(userId: string): void {
    this.updateConversationStatus(userId, 'RESOLU');
  }

  // 7. Obtenir toutes les conversations pour le tableau de bord Fondateur / Support
  static getAllConversations(): SupportConversation[] {
    const raw = this.getAllConversationsLocal();
    return raw.map(c => ({
      ...c,
      status: normalizeStatus(c.status)
    }));
  }

  // 8. Marquer les messages comme lus par l'utilisateur
  static markReadByUser(userId: string): void {
    const messages = this.getMessages(userId);
    let changed = false;
    messages.forEach(m => {
      if (m.senderRole === 'support' && !m.read) {
        m.read = true;
        changed = true;
      }
    });

    if (changed) {
      localStorage.setItem(`${MESSAGES_PREFIX}${userId}`, JSON.stringify(messages));
      const convs = this.getAllConversationsLocal();
      const conv = convs.find(c => c.userId === userId);
      if (conv) {
        conv.unreadCountUser = 0;
        this.updateConversationLocal(conv);
        this.syncConversationToFirestore(conv);
      }
    }
  }

  // 9. Marquer les messages comme lus par le support
  static markReadBySupport(userId: string): void {
    const convs = this.getAllConversationsLocal();
    const conv = convs.find(c => c.userId === userId);
    if (conv && conv.unreadCountSupport > 0) {
      conv.unreadCountSupport = 0;
      this.updateConversationLocal(conv);
      this.syncConversationToFirestore(conv);
    }
  }

  // --- HELPERS PERSISTANCE LOCALE ---

  private static getAllConversationsLocal(): SupportConversation[] {
    try {
      const raw = localStorage.getItem(CONVS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map(c => ({
            ...c,
            status: normalizeStatus(c.status)
          }));
        }
      }
    } catch (e) {
      console.error('[SupportService] Erreur lecture conversations:', e);
    }
    return [];
  }

  private static saveConversationsLocal(convs: SupportConversation[]): void {
    try {
      localStorage.setItem(CONVS_STORAGE_KEY, JSON.stringify(convs));
    } catch (e) {
      console.error('[SupportService] Erreur sauvegarde conversations:', e);
    }
  }

  private static updateConversationLocal(updatedConv: SupportConversation): void {
    const convs = this.getAllConversationsLocal();
    const index = convs.findIndex(c => c.userId === updatedConv.userId);
    if (index >= 0) {
      convs[index] = updatedConv;
    } else {
      convs.unshift(updatedConv);
    }
    this.saveConversationsLocal(convs);
  }

  private static saveMessageLocal(userId: string, msg: SupportMessage): void {
    const messages = this.getMessages(userId);
    messages.push(msg);
    try {
      localStorage.setItem(`${MESSAGES_PREFIX}${userId}`, JSON.stringify(messages));
    } catch (e) {
      console.error('[SupportService] Erreur sauvegarde message:', e);
    }
  }

  // --- HELPERS SYNCHRONISATION FIRESTORE ---

  private static syncConversationToFirestore(conv: SupportConversation): void {
    if (isFirestore(db)) {
      try {
        const ref = doc(db, 'support_conversations', conv.userId);
        setDoc(ref, conv, { merge: true }).catch(err => {
          console.warn('[SupportService] Firestore sync conversation warning:', err);
        });
      } catch (e) {
        console.warn('[SupportService] Firestore sync warning:', e);
      }
    }
  }

  private static syncMessageToFirestore(msg: SupportMessage): void {
    if (isFirestore(db)) {
      try {
        const ref = doc(db, 'support_conversations', msg.conversationId, 'messages', msg.id);
        setDoc(ref, msg, { merge: true }).catch(err => {
          console.warn('[SupportService] Firestore sync message warning:', err);
        });
      } catch (e) {
        console.warn('[SupportService] Firestore msg sync warning:', e);
      }
    }
  }
}
