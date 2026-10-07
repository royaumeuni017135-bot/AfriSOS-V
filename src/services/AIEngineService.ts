import { 
  AIEngineConfig, 
  AIModelInfo, 
  AIProviderStatus, 
  AIEngineTestResult, 
  AIEngineHistoryLog,
  AIProviderId 
} from './AIEngineTypes';
import { auth } from '../config/firebase';

export interface AIEngineStateResponse {
  success: boolean;
  config: AIEngineConfig;
  providers: AIProviderStatus[];
  models: AIModelInfo[];
  history: AIEngineHistoryLog[];
  error?: string;
}

export interface KnowledgeCard {
  id: string;
  title: string;
  content: string;
}

export interface PromptEngineConfig {
  systemInstructionBase: string;
  knowledgeBase: KnowledgeCard[];
  customDirectives: string[];
  toolToggles: Record<string, boolean>;
  updatedAt?: string;
  updatedBy?: string;
}

export class AIEngineService {
  private static async getAuthHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    try {
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        if (idToken) {
          headers['Authorization'] = `Bearer ${idToken}`;
        }
      }
    } catch (e) {
      console.warn('[AIEngineService] Error retrieving Firebase ID token:', e);
    }
    return headers;
  }

  /**
   * Récupère l'état complet du moteur Raphaël (configuration, modèles, fournisseurs, historique)
   */
  static async getEngineState(userEmail: string = auth.currentUser?.email || ''): Promise<AIEngineStateResponse> {
    try {
      const headers = await this.getAuthHeaders();
      const res = await fetch('/api/admin/engine/config', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userEmail })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Accès refusé (${res.status})`);
      }
      return await res.json();
    } catch (err: any) {
      console.warn('[AIEngineService] getEngineState error:', err);
      return {
        success: false,
        config: {
          primaryProvider: 'gemini',
          primaryModel: 'gemini-3.8-flash',
          fallbackChain: ['gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-3.7-flash'],
          temperature: 0.7,
          updatedAt: new Date().toISOString(),
          updatedBy: auth.currentUser?.email || 'FONDATEUR',
          version: 1
        },
        providers: [
          { id: 'gemini', name: 'Google Gemini', configured: true, maskedKey: '••••gemini-key', activeModelCount: 4, status: 'ACTIVE' },
          { id: 'openai', name: 'OpenAI GPT', configured: false, maskedKey: 'Non branché', activeModelCount: 0, status: 'UNPLUGGED' },
          { id: 'anthropic', name: 'Anthropic Claude', configured: false, maskedKey: 'Non branché', activeModelCount: 0, status: 'UNPLUGGED' }
        ],
        models: [],
        history: [],
        error: err?.message || 'Erreur de connexion'
      };
    }
  }

  /**
   * Liste dynamique des modèles avec ai.models.list() et cache de 1h
   */
  static async listModels(userEmail: string = auth.currentUser?.email || '', forceRefresh: boolean = false): Promise<{ success: boolean; models: AIModelInfo[] }> {
    try {
      const headers = await this.getAuthHeaders();
      const res = await fetch('/api/admin/engine/list-models', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userEmail, forceRefresh })
      });
      if (!res.ok) throw new Error('Échec du chargement des modèles');
      return await res.json();
    } catch (err: any) {
      return { success: false, models: [] };
    }
  }

  /**
   * Envoie une phrase test et une urgence test au modèle choisi pour valider la génération et les Function Calls
   */
  static async testModel(
    userEmail: string,
    provider: AIProviderId,
    modelId: string,
    temperature: number = 0.7,
    taskType?: 'conversation' | 'territory' | 'photo' | 'default'
  ): Promise<AIEngineTestResult> {
    try {
      const headers = await this.getAuthHeaders();
      const res = await fetch('/api/admin/engine/test-model', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userEmail, provider, modelId, temperature, taskType })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        return {
          success: false,
          provider,
          model: modelId,
          responseText: '',
          latencyMs: 0,
          toolCallWorked: false,
          error: errData.error || `Erreur HTTP ${res.status}`,
          testedAt: new Date().toISOString()
        };
      }
      return await res.json();
    } catch (err: any) {
      return {
        success: false,
        provider,
        model: modelId,
        responseText: '',
        latencyMs: 0,
        toolCallWorked: false,
        error: err?.message || 'Erreur réseau lors du test',
        testedAt: new Date().toISOString()
      };
    }
  }

  /**
   * Enregistre la nouvelle configuration du Moteur (autorisé UNIQUEMENT si le test préalable a réussi)
   */
  static async saveConfig(
    userEmail: string,
    config: AIEngineConfig,
    testToken: string
  ): Promise<{ success: boolean; config?: AIEngineConfig; message?: string }> {
    try {
      const headers = await this.getAuthHeaders();
      const res = await fetch('/api/admin/engine/save-config', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userEmail, config, testToken })
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erreur de sauvegarde' };
    }
  }

  /**
   * Enregistre ou met à jour les clés API d'un fournisseur
   */
  static async updateKeys(
    userEmail: string,
    keys: { gemini?: string; openai?: string; anthropic?: string }
  ): Promise<{ success: boolean; message: string; providers?: AIProviderStatus[] }> {
    try {
      const res = await fetch('/api/admin/engine/update-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail, keys })
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erreur de mise à jour des clés' };
    }
  }

  /**
   * Retour en arrière (Rollback) vers un snapshot d'historique en un clic
   */
  static async rollbackConfig(
    userEmail: string,
    historyLogId: string
  ): Promise<{ success: boolean; config?: AIEngineConfig; message?: string }> {
    try {
      const res = await fetch('/api/admin/engine/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail, historyLogId })
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erreur de restauration' };
    }
  }

  /**
   * Récupère la configuration dynamique du Prompt, des Connaissances et des Skills
   */
  static async getPromptConfig(): Promise<{ success: boolean; config: PromptEngineConfig }> {
    try {
      const headers = await this.getAuthHeaders();
      const res = await fetch('/api/admin/engine/get-prompt-config', {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
      if (!res.ok) throw new Error('Échec du chargement de la configuration du prompt');
      return await res.json();
    } catch (err: any) {
      console.warn('[AIEngineService] getPromptConfig fallback:', err);
      return {
        success: false,
        config: {
          systemInstructionBase: '',
          knowledgeBase: [],
          customDirectives: [],
          toolToggles: {
            triggerNearestSentinelAlert: true,
            getIncidentsNearby: true,
            getRiskIndex: true,
            getActiveRoute: true,
            getNeighborhoodStatus: true
          }
        }
      };
    }
  }

  /**
   * Sauvegarde la configuration du Prompt, des Connaissances et des Skills de Raphaël
   */
  static async savePromptConfig(config: PromptEngineConfig): Promise<{ success: boolean; message?: string }> {
    try {
      const headers = await this.getAuthHeaders();
      const res = await fetch('/api/admin/engine/save-prompt-config', {
        method: 'POST',
        headers,
        body: JSON.stringify({ config })
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erreur lors de la sauvegarde du prompt' };
    }
  }
}
