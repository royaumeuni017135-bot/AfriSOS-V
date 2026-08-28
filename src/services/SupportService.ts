import { doc, setDoc, getDoc, collection, getDocs, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db, isFirestore } from '../config/firebase';
import { SentinelleUser } from '../types';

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
  status: 'open' | 'waiting' | 'replied' | 'resolved';
  lastMessage: string;
  lastMessageTime: string;
  unreadCountUser: number;
  unreadCountSupport: number;
  createdAt: string;
  updatedAt: string;
}

const CONVS_STORAGE_KEY = 'afrisos_support_conversations_v1';
const MESSAGES_PREFIX = 'afrisos_support_msg_';

export class SupportService {
  
  // 1. Get or Create conversation for a given user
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
        status: 'open',
        lastMessage: 'Bienvenue sur l\'assistance AfriSOS. Comment pouvons-nous vous aider ?',
        lastMessageTime: new Date().toISOString(),
        unreadCountUser: 1,
        unreadCountSupport: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // Save conversation locally
      allConvs.unshift(conv);
      this.saveConversationsLocal(allConvs);

      // Create welcome message
      const welcomeMsg: SupportMessage = {
        id: `msg_welcome_${Date.now()}`,
        conversationId: user.id,
        senderId: 'afrisos_support_agent',
        senderName: 'AfriSOS Assistance',
        senderRole: 'support',
        senderAvatar: '/branding/afrisos-symbol.svg',
        content: 'Bonjour ! Bienvenue au centre d\'assistance officiel AfriSOS. Posez-nous votre question ou décrivez votre besoin, notre équipe vous répondra rapidement.',
        timestamp: new Date().toISOString(),
        read: false
      };
      this.saveMessageLocal(user.id, welcomeMsg);

      // Sync to Firestore if available
      this.syncConversationToFirestore(conv);
      this.syncMessageToFirestore(welcomeMsg);
    } else {
      // Update user metadata in case user changed profile info
      conv.userName = user.name;
      conv.userAvatar = user.avatar;
      conv.userEmail = user.email || conv.userEmail;
      conv.userTrustScore = user.trustScore;
      this.updateConversationLocal(conv);
    }

    return conv;
  }

  // 2. Get all messages for a conversation
  static getMessages(userId: string): SupportMessage[] {
    try {
      const raw = localStorage.getItem(`${MESSAGES_PREFIX}${userId}`);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (e) {
      console.error('[SupportService] Error reading messages:', e);
    }
    return [];
  }

  // 3. Send message from User to Support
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

    // Save message locally
    this.saveMessageLocal(user.id, newMsg);

    // Update conversation status to 'waiting'
    conv.status = 'waiting';
    conv.lastMessage = trimmed;
    conv.lastMessageTime = newMsg.timestamp;
    conv.unreadCountSupport += 1;
    conv.updatedAt = newMsg.timestamp;
    this.updateConversationLocal(conv);

    // Sync to Firestore
    this.syncMessageToFirestore(newMsg);
    this.syncConversationToFirestore(conv);

    return newMsg;
  }

  // 4. Send message from Support Agent / Founder to User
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
      senderName: 'AfriSOS Assistance',
      senderRole: 'support',
      senderAvatar: '/branding/afrisos-symbol.svg',
      content: trimmed,
      timestamp: new Date().toISOString(),
      read: false
    };

    // Save message locally
    this.saveMessageLocal(targetUserId, newMsg);

    // Update conversation status to 'replied'
    conv.status = 'replied';
    conv.lastMessage = trimmed;
    conv.lastMessageTime = newMsg.timestamp;
    conv.unreadCountUser += 1;
    conv.unreadCountSupport = 0; // cleared by support action
    conv.updatedAt = newMsg.timestamp;
    this.updateConversationLocal(conv);

    // Sync to Firestore
    this.syncMessageToFirestore(newMsg);
    this.syncConversationToFirestore(conv);

    return newMsg;
  }

  // 5. Get all conversations (for Founder/Support Dashboard)
  static getAllConversations(): SupportConversation[] {
    return this.getAllConversationsLocal();
  }

  // 6. Mark conversation as resolved
  static markConversationResolved(userId: string): void {
    const convs = this.getAllConversationsLocal();
    const conv = convs.find(c => c.userId === userId);
    if (conv) {
      conv.status = 'resolved';
      conv.updatedAt = new Date().toISOString();
      this.updateConversationLocal(conv);
      this.syncConversationToFirestore(conv);
    }
  }

  // 7. Mark messages as read by user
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

  // --- PRIVATE LOCAL STORAGE HELPERS ---

  private static getAllConversationsLocal(): SupportConversation[] {
    try {
      const raw = localStorage.getItem(CONVS_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error('[SupportService] Error reading conversations:', e);
    }
    return [];
  }

  private static saveConversationsLocal(convs: SupportConversation[]): void {
    try {
      localStorage.setItem(CONVS_STORAGE_KEY, JSON.stringify(convs));
    } catch (e) {
      console.error('[SupportService] Error saving conversations:', e);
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
      console.error('[SupportService] Error saving message:', e);
    }
  }

  // --- PRIVATE FIRESTORE HELPERS ---

  private static syncConversationToFirestore(conv: SupportConversation): void {
    if (isFirestore(db)) {
      try {
        const ref = doc(db, 'support_conversations', conv.userId);
        setDoc(ref, conv, { merge: true }).catch(err => {
          console.warn('[SupportService] Firestore conversation sync warning:', err);
        });
      } catch (e) {
        console.warn('[SupportService] Firestore sync non-blocking error:', e);
      }
    }
  }

  private static syncMessageToFirestore(msg: SupportMessage): void {
    if (isFirestore(db)) {
      try {
        const ref = doc(db, 'support_conversations', msg.conversationId, 'messages', msg.id);
        setDoc(ref, msg, { merge: true }).catch(err => {
          console.warn('[SupportService] Firestore message sync warning:', err);
        });
      } catch (e) {
        console.warn('[SupportService] Firestore msg sync error:', e);
      }
    }
  }
}
