import { 
  collection, 
  addDoc, 
  getDocs, 
  query, 
  orderBy, 
  limit, 
  onSnapshot, 
  Unsubscribe 
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { DeploymentAuditLog } from '../types/auditLog';

const COLLECTION_NAME = 'deploymentAuditLogs';

let inMemoryLogs: DeploymentAuditLog[] = [];

export class AuditLogRepository {
  /**
   * Record a new deployment audit entry
   */
  static async logDeploymentAction(entry: Omit<DeploymentAuditLog, 'id' | 'timestamp'>): Promise<string | null> {
    const fullLog: DeploymentAuditLog = {
      ...entry,
      timestamp: new Date().toISOString()
    };

    inMemoryLogs.unshift(fullLog);
    if (inMemoryLogs.length > 100) {
      inMemoryLogs = inMemoryLogs.slice(0, 100);
    }

    if (!db) {
      return null;
    }

    try {
      const colRef = collection(db, COLLECTION_NAME);
      const docRef = await addDoc(colRef, fullLog);
      return docRef.id;
    } catch (err) {
      console.warn('[AuditLogRepository] Failed to save audit log to Firestore:', err);
      return null;
    }
  }

  /**
   * Subscribe to recent audit logs in real-time
   */
  static subscribeRecentLogs(
    onUpdate: (logs: DeploymentAuditLog[]) => void,
    maxCount: number = 30
  ): Unsubscribe {
    if (!db) {
      onUpdate([...inMemoryLogs]);
      return () => {};
    }

    try {
      const colRef = collection(db, COLLECTION_NAME);
      const q = query(colRef, orderBy('timestamp', 'desc'), limit(maxCount));

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const logs: DeploymentAuditLog[] = [];
          snapshot.forEach((docSnap) => {
            logs.push({
              id: docSnap.id,
              ...(docSnap.data() as Omit<DeploymentAuditLog, 'id'>)
            });
          });
          inMemoryLogs = logs;
          onUpdate(logs);
        },
        (error) => {
          console.warn('[AuditLogRepository] Firestore audit subscription error:', error);
          onUpdate([...inMemoryLogs]);
        }
      );

      return unsubscribe;
    } catch (err) {
      console.warn('[AuditLogRepository] Failed to attach audit listener:', err);
      onUpdate([...inMemoryLogs]);
      return () => {};
    }
  }

  /**
   * Get cached audit logs
   */
  static getLogsFromCache(): DeploymentAuditLog[] {
    return [...inMemoryLogs];
  }
}
