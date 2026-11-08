import { db, isFirebaseConfigured, auth } from '../config/firebase';
import { isSupremeFounder } from '../config/founder';
import { collection, doc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { Situation, SituationStatus, IncidentType } from '../types';
import { assertEmailVerifiedForAction } from '../utils/emailVerificationGuard';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || null,
      isAnonymous: auth?.currentUser?.isAnonymous || null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo: auth?.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.warn('[SituationRepository] Firestore operation warning:', JSON.stringify(errInfo));
}

export class SituationRepository {
  private static readonly COLLECTION_NAME = 'situations';

  /**
   * Fetches situations directly from Firestore
   */
  static async getFromFirestore(): Promise<Situation[]> {
    if (!isFirebaseConfigured || !db) {
      return [];
    }

    try {
      const snap = await getDocs(collection(db, this.COLLECTION_NAME));
      const situations: Situation[] = [];
      
      snap.forEach((doc) => {
        const data = doc.data();
        situations.push({
          id: doc.id,
          title: data.title || '',
          type: data.type as IncidentType,
          category: data.category || '',
          center: {
            lat: data.latitude || 0,
            lng: data.longitude || 0,
            district: data.center?.district || data.district || '',
            city: data.center?.city || data.city || '',
            addressName: data.center?.addressName || data.addressName || ''
          },
          radiusMeters: data.radius || data.radiusMeters || 200,
          firstSeenAt: data.firstDetectedAt || data.firstSeenAt || '',
          lastSeenAt: data.lastUpdatedAt || data.lastSeenAt || '',
          reportCount: data.sourceCount || data.reportCount || 1,
          independentSourcesCount: data.independentSourcesCount || 1,
          confirmationCount: data.confirmationCount || 0,
          rejectionCount: data.rejectionCount || 0,
          confidenceScore: data.confidenceScore || 0,
          confidenceLabel: data.confidenceLabel || 'Faible',
          severity: data.severity || 'faible',
          status: data.status as SituationStatus,
          evolution: data.evolution || 'ACTIVE',
          incidentIds: data.incidentIds || [],
          contributorIds: data.contributorIds || [],
          recommendation: data.recommendation || '',
          createdAt: data.createdAt || '',
          updatedAt: data.updatedAt || '',
          explanation: {
            positiveFactors: data.explanation?.positiveFactors || [],
            negativeFactors: data.explanation?.negativeFactors || []
          }
        });
      });

      return situations;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, this.COLLECTION_NAME);
      return [];
    }
  }

  /**
   * Saves a single situation into Firestore
   */
  static async saveToFirestore(situation: Situation): Promise<void> {
    if (!assertEmailVerifiedForAction()) {
      return;
    }
    if (!isFirebaseConfigured || !db || !isSupremeFounder()) {
      return;
    }

    const docPath = `${this.COLLECTION_NAME}/${situation.id}`;
    try {
      const docRef = doc(db, this.COLLECTION_NAME, situation.id);
      
      // Map properties exactly to the schema required in firebase-blueprint and rules:
      const payload = {
        situationId: situation.id,
        type: situation.type,
        title: situation.title,
        description: situation.recommendation || '',
        latitude: situation.center.lat,
        longitude: situation.center.lng,
        radius: situation.radiusMeters,
        status: situation.status,
        confidenceScore: Math.round(situation.confidenceScore),
        severity: situation.severity,
        sourceCount: situation.reportCount,
        confirmationCount: situation.confirmationCount,
        rejectionCount: situation.rejectionCount,
        incidentIds: situation.incidentIds,
        firstDetectedAt: situation.firstSeenAt,
        lastUpdatedAt: situation.lastSeenAt,
        createdAt: situation.createdAt,
        updatedAt: situation.updatedAt,
        
        // Include nesting to retain client interface full fidelity
        category: situation.category,
        center: {
          lat: situation.center.lat,
          lng: situation.center.lng,
          district: situation.center.district,
          city: situation.center.city,
          addressName: situation.center.addressName
        },
        confidenceLabel: situation.confidenceLabel,
        evolution: situation.evolution,
        contributorIds: situation.contributorIds,
        recommendation: situation.recommendation,
        explanation: {
          positiveFactors: situation.explanation.positiveFactors,
          negativeFactors: situation.explanation.negativeFactors
        }
      };

      await setDoc(docRef, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    }
  }

  /**
   * Deletes a situation from Firestore
   */
  static async deleteFromFirestore(situationId: string): Promise<void> {
    if (!assertEmailVerifiedForAction()) {
      return;
    }
    if (!isFirebaseConfigured || !db || !isSupremeFounder()) {
      return;
    }

    const docPath = `${this.COLLECTION_NAME}/${situationId}`;
    try {
      const docRef = doc(db, this.COLLECTION_NAME, situationId);
      await deleteDoc(docRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, docPath);
    }
  }

  /**
   * Synchronises newly correlated situations with Firestore.
   * Keeps existing Firestore values when appropriate.
   */
  static async syncWithFirestore(computed: Situation[]): Promise<void> {
    if (!isFirebaseConfigured || !db || !isSupremeFounder()) return;

    try {
      const existing = await this.getFromFirestore();
      
      // For each computed situation, write it to Firestore
      for (const comp of computed) {
        const found = existing.find(e => e.id === comp.id);
        // If not found, or if computed has more recent information (more incidents or higher confidence)
        if (!found || found.updatedAt !== comp.updatedAt) {
          await this.saveToFirestore(comp);
        }
      }

      // Cleanup resolved or old situations if they are no longer computed?
      // For safety, let's not auto-delete other situations, just sync active ones.
    } catch (e) {
      console.warn('Situation sync warned:', e);
    }
  }
}
