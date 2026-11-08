import { auth } from '../config/firebase';
import { VerificationRequest, VerificationLevel, VerificationChecklist, VerificationStatus } from '../types/verification';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

export class VerificationService {
  /**
   * Submits a new verification request or renewal for a pro business.
   */
  static async submitRequest(payload: {
    businessId: string;
    level: VerificationLevel;
    payment: {
      method: string;
      payerPhone: string;
      payerName: string;
      transactionRef: string;
      transferTimestamp: string;
      proofKey: string;
    };
    identity: {
      legalName: string;
      idFrontKey: string;
      idBackKey: string;
      selfieKey: string;
    };
    company?: {
      rccmNumber: string;
      rccmDocKey: string;
      nif?: string;
      vehicleDocKeys?: string[];
    };
    checklist?: Partial<VerificationChecklist>;
  }): Promise<{ success: boolean; requestId?: string; feeXof?: number; error?: string }> {
    if (!assertEmailVerifiedForAction()) {
      return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
    }
    try {
      const user = auth.currentUser;
      if (!user) {
        return { success: false, error: 'Authentification requise pour soumettre une demande de vérification.' };
      }

      const token = await user.getIdToken();
      const response = await fetch('/api/verification/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        return { success: false, error: data.error || 'Erreur lors de la soumission de la vérification.' };
      }

      return {
        success: true,
        requestId: data.requestId,
        feeXof: data.feeXof
      };
    } catch (err: any) {
      console.error('[VerificationService] submitRequest error:', err);
      return { success: false, error: err.message || 'Erreur réseau lors de la demande.' };
    }
  }

  /**
   * Fetches the active or latest verification request for a business.
   */
  static async getMyRequest(businessId: string): Promise<{ success: boolean; request?: VerificationRequest | null; error?: string }> {
    try {
      const user = auth.currentUser;
      if (!user) {
        return { success: false, error: 'Authentification requise.' };
      }

      const token = await user.getIdToken();
      const response = await fetch(`/api/verification/my-request?businessId=${encodeURIComponent(businessId)}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return { success: false, error: data.error || 'Impossible de récupérer la demande.' };
      }

      return { success: true, request: data.request || null };
    } catch (err: any) {
      console.error('[VerificationService] getMyRequest error:', err);
      return { success: false, error: err.message || 'Erreur réseau.' };
    }
  }

  /**
   * Admin / Founder: Fetch all verification requests.
   */
  static async getAdminRequests(statusFilter?: string): Promise<{ success: boolean; requests?: VerificationRequest[]; error?: string }> {
    try {
      const user = auth.currentUser;
      if (!user) {
        return { success: false, error: 'Authentification requise.' };
      }

      const token = await user.getIdToken();
      const url = statusFilter 
        ? `/api/admin/verification/requests?status=${encodeURIComponent(statusFilter)}`
        : '/api/admin/verification/requests';

      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return { success: false, error: data.error || 'Erreur lors de la récupération des demandes.' };
      }

      return { success: true, requests: data.requests || [] };
    } catch (err: any) {
      console.error('[VerificationService] getAdminRequests error:', err);
      return { success: false, error: err.message || 'Erreur réseau.' };
    }
  }

  /**
   * Admin / Founder: Review a verification request (APPROVE, REJECT, or NEEDS_INFO).
   */
  static async reviewRequest(
    requestId: string,
    status: VerificationStatus,
    decisionReason: string,
    noteToUser: string,
    checklist?: Partial<VerificationChecklist>
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const user = auth.currentUser;
      if (!user) {
        return { success: false, error: 'Authentification requise.' };
      }

      const token = await user.getIdToken();
      const response = await fetch('/api/admin/verification/review', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          requestId,
          status,
          decisionReason,
          noteToUser,
          checklist
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        return { success: false, error: data.error || 'Erreur lors du traitement de la demande.' };
      }

      return { success: true };
    } catch (err: any) {
      console.error('[VerificationService] reviewRequest error:', err);
      return { success: false, error: err.message || 'Erreur réseau.' };
    }
  }

  /**
   * Admin / Founder: Get a short-lived signed URL to view private identity / RCCM documents.
   */
  static async getSignedUrl(key: string): Promise<{ success: boolean; signedUrl?: string; error?: string }> {
    try {
      const user = auth.currentUser;
      if (!user) {
        return { success: false, error: 'Authentification requise.' };
      }

      const token = await user.getIdToken();
      const response = await fetch(`/api/admin/verification/signed-url?key=${encodeURIComponent(key)}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        return { success: false, error: data.error || 'Erreur de génération du lien sécurisé.' };
      }

      return { success: true, signedUrl: data.signedUrl };
    } catch (err: any) {
      console.error('[VerificationService] getSignedUrl error:', err);
      return { success: false, error: err.message || 'Erreur réseau.' };
    }
  }
}
