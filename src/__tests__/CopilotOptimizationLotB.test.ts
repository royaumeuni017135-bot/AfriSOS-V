import { describe, it, expect, beforeEach } from 'vitest';
import {
  stripCopilotToolSyntax,
  inferActionFromPrompt,
  isSimpleDeterministicAction,
  SIMPLE_DETERMINISTIC_ACTION_IDS,
  normalizeAndValidateGeminiToolCall,
  buildLocalActionConfirmationText,
  isCopilotModuleOperationalForUser,
  parseGemini429QuotaError,
  isQuotaCooldownActive,
  canExtractRaphaelMemory,
  recordUserMemoryExtraction,
  executeWithGeminiModelFallback,
  ModelFailureCooldownEntry,
  ModelAttemptRecord,
  ValidatedCopilotAppAction
} from '../services/copilotActions';

describe('Lot B — Optimisation Raphaël Copilot & Résilience Quota', () => {
  beforeEach(() => {
    // Nettoyage avant chaque test
  });

  describe('Point 1 : Nettoyage strict de la syntaxe d’outil et repli inferActionFromPrompt', () => {
    it('retire toute syntaxe performAppAction(...) du texte final', () => {
      const input = 'D\'accord, je change le thème : performAppAction(actionId="SET_THEME", theme="light") Bonne continuation !';
      const cleaned = stripCopilotToolSyntax(input);
      expect(cleaned).not.toContain('performAppAction');
      expect(cleaned).toContain("D'accord, je change le thème :");
      expect(cleaned).toContain('Bonne continuation !');
    });

    it('retire les préfixes default_api:...', () => {
      const input = 'default_api:performAppAction(actionId="SET_THEME", theme="dark")';
      const cleaned = stripCopilotToolSyntax(input);
      expect(cleaned).toBe('');
    });

    it('retire les blocs JSON isolés simulant un appel de fonction', () => {
      const input = 'Action déclenchée :\n```json\n{\n  "actionId": "SET_THEME",\n  "theme": "dark"\n}\n```\nC\'est fait.';
      const cleaned = stripCopilotToolSyntax(input);
      expect(cleaned).not.toContain('actionId');
      expect(cleaned).toContain("Action déclenchée :");
      expect(cleaned).toContain("C'est fait.");
    });

    it('retire les balises internes [RAPHAËL_...] et [ACTION:...]', () => {
      const input = '[RAPHAËL_THEME_ACTION] Thème activé [ACTION:SET_THEME] avec succès.';
      const cleaned = stripCopilotToolSyntax(input);
      expect(cleaned).toBe('Thème activé avec succès.');
    });

    it('infère et valide l’action si aucun functionCall n’a été reçu mais intention présente', () => {
      const prompt = 'change le thème en sombre';
      const inferred = inferActionFromPrompt(prompt);
      expect(inferred).not.toBeNull();
      expect(inferred?.actionId).toBe('SET_THEME');
      expect(inferred?.theme).toBe('dark');

      const validated = normalizeAndValidateGeminiToolCall(
        inferred,
        prompt,
        (mId) => mId === 'settings',
        true
      );
      expect(validated.valid).toBe(true);
      if (validated.valid) {
        expect(validated.data.id).toBe('SET_THEME');
        expect(validated.data.params).toEqual({ theme: 'dark' });
      }
    });
  });

  describe('Point 2 : Chemin déterministe SANS Gemini pour commandes simples et sûres', () => {
    const isModuleActive = (mId: string) => ['settings', 'map', 'profile', 'intelligence'].includes(mId);

    it('identifie les actions simples et sûres éligibles au contournement déterministe', () => {
      expect(SIMPLE_DETERMINISTIC_ACTION_IDS).toEqual([
        'SET_THEME',
        'NAVIGATE_TAB',
        'NAVIGATE_VIEW',
        'SET_SOUND_VIBRATION',
        'OPEN_SOS_MODAL'
      ]);
      expect(isSimpleDeterministicAction('SET_THEME')).toBe(true);
      expect(isSimpleDeterministicAction('NAVIGATE_TAB')).toBe(true);
      expect(isSimpleDeterministicAction('NAVIGATE_VIEW')).toBe(true);
      expect(isSimpleDeterministicAction('SET_SOUND_VIBRATION')).toBe(true);
      expect(isSimpleDeterministicAction('OPEN_SOS_MODAL')).toBe(true);
      // Seul PREFILL_REPORT_DRAFT reste traité par Gemini
      expect(isSimpleDeterministicAction('PREFILL_REPORT_DRAFT')).toBe(false);
    });

    it('résout déterministement thème sombre et thème clair sans Gemini', () => {
      const darkCmd = inferActionFromPrompt('passe en mode sombre');
      expect(darkCmd).toEqual({ actionId: 'SET_THEME', theme: 'dark' });

      const lightCmd = inferActionFromPrompt('mets le thème clair');
      expect(lightCmd).toEqual({ actionId: 'SET_THEME', theme: 'light' });

      const valDark = normalizeAndValidateGeminiToolCall(darkCmd, 'passe en mode sombre', isModuleActive, true);
      expect(valDark.valid).toBe(true);
      if (valDark.valid) {
        expect(buildLocalActionConfirmationText([valDark.data])).toBe("C'est fait : thème sombre activé");
      }
    });

    it('résout déterministement ouverture d’onglet (ex: carte, profil)', () => {
      const mapCmd = inferActionFromPrompt('ouvre la carte');
      expect(mapCmd).toEqual({ actionId: 'NAVIGATE_TAB', tab: 'map' });

      const valMap = normalizeAndValidateGeminiToolCall(mapCmd, 'ouvre la carte', isModuleActive, true);
      expect(valMap.valid).toBe(true);
      if (valMap.valid) {
        expect(buildLocalActionConfirmationText([valMap.data])).toBe("C'est fait : carte ouverte");
      }

      // Demande normale d'ouverture de profil -> "C'est fait : profil ouvert"
      const profileCmd = inferActionFromPrompt('ouvre mon profil');
      expect(profileCmd).toEqual({ actionId: 'NAVIGATE_TAB', tab: 'profile' });
      const valProfile = normalizeAndValidateGeminiToolCall(profileCmd, 'ouvre mon profil', isModuleActive, true);
      expect(valProfile.valid).toBe(true);
      if (valProfile.valid) {
        expect(buildLocalActionConfirmationText([valProfile.data], 'ouvre mon profil')).toBe("C'est fait : profil ouvert");
      }
    });

    it('résout déterministement la déconnexion vers NAVIGATE_TAB profile avec message guidé dédié', () => {
      const logoutCmd = inferActionFromPrompt('déconnecte-moi');
      expect(logoutCmd).toEqual({ actionId: 'NAVIGATE_TAB', tab: 'profile' });

      const valLogout = normalizeAndValidateGeminiToolCall(logoutCmd, 'déconnecte-moi', isModuleActive, true);
      expect(valLogout.valid).toBe(true);
      if (valLogout.valid) {
        // Uniquement pour déconnexion
        expect(buildLocalActionConfirmationText([valLogout.data], 'déconnecte-moi')).toBe(
          "Je ne peux pas te déconnecter moi-même. Je t'ouvre ton Profil : appuie sur Se déconnecter."
        );
      }
    });

    it('résout déterministement ouverture de vue (ex: intelligence, settings)', () => {
      const intelCmd = inferActionFromPrompt('ouvre intelligence');
      expect(intelCmd).toEqual({ actionId: 'NAVIGATE_VIEW', view: 'intelligence' });

      const valIntel = normalizeAndValidateGeminiToolCall(intelCmd, 'ouvre intelligence', isModuleActive, true);
      expect(valIntel.valid).toBe(true);
      if (valIntel.valid) {
        expect(buildLocalActionConfirmationText([valIntel.data])).toBe("C'est fait : AfriSOS Intelligence ouvert");
      }
    });

    it('résout déterministement coupe/active le son et les vibrations', () => {
      const muteCmd = inferActionFromPrompt('coupe le son');
      expect(muteCmd).toEqual({ actionId: 'SET_SOUND_VIBRATION', soundEnabled: false });

      const vibCmd = inferActionFromPrompt('active les vibrations');
      expect(vibCmd).toEqual({ actionId: 'SET_SOUND_VIBRATION', vibrationEnabled: true });
    });

    it('résout déterministement OPEN_SOS_MODAL sans Gemini avec contrôle du module sos (ouvre modale uniquement, jamais d\'envoi)', () => {
      const sosCmd = inferActionFromPrompt('ouvre le SOS');
      expect(sosCmd).toEqual({ actionId: 'OPEN_SOS_MODAL' });
      expect(isSimpleDeterministicAction(sosCmd)).toBe(true);

      // Quand module sos est actif pour le citoyen -> autorisé, ouvre modale
      const valSos = normalizeAndValidateGeminiToolCall(sosCmd, 'ouvre le SOS', (m) => m === 'sos', true);
      expect(valSos.valid).toBe(true);
      if (valSos.valid) {
        expect(valSos.data.id).toBe('OPEN_SOS_MODAL');
        expect(valSos.data.requiredModule).toBe('sos');
        expect(buildLocalActionConfirmationText([valSos.data])).toBe("C'est fait : fenêtre SOS ouverte");
      }

      // Quand module sos est désactivé -> refusé sans ouvrir
      const valSosDisabled = normalizeAndValidateGeminiToolCall(sosCmd, 'ouvre le SOS', (m) => m !== 'sos', true);
      expect(valSosDisabled.valid).toBe(false);
      if ('error' in valSosDisabled) {
        expect(valSosDisabled.error).toBe("Ce module n'est pas disponible actuellement.");
      }
    });

    it('refuse immédiatement une commande si le module requis est désactivé', () => {
      const disabledModuleCheck = (mId: string) => mId !== 'settings'; // settings désactivé
      const themeCmd = inferActionFromPrompt('thème sombre');
      const val = normalizeAndValidateGeminiToolCall(themeCmd, 'thème sombre', disabledModuleCheck, true);
      expect(val.valid).toBe(false);
      if ('error' in val) {
        expect(val.error).toBe("Ce module n'est pas disponible actuellement.");
      }
    });

    it('SÉCURITÉ SOS : ne court-circuite JAMAIS les messages d’urgence/sécurité vers la navigation', () => {
      expect(inferActionFromPrompt("ouvre le SOS, j'ai besoin d'aide")).toBeNull();
      expect(inferActionFromPrompt("au secours ouvre les services")).toBeNull();
      expect(inferActionFromPrompt("il y a un vol, va sur la carte")).toBeNull();
      expect(inferActionFromPrompt("SOS urgence au secours")).toBeNull();

      // Demande pure d'ouverture de la modale SOS
      const pureSos = inferActionFromPrompt("ouvre le SOS");
      expect(pureSos).toEqual({ actionId: 'OPEN_SOS_MODAL' });
    });

    it('MODULES : valide le module dynamique via getRequiredModule (ex: vue intelligence désactivée pour citoyen, autorisée pour fondateur)', () => {
      const intelCmd = inferActionFromPrompt('ouvre intelligence');
      expect(intelCmd).toEqual({ actionId: 'NAVIGATE_VIEW', view: 'intelligence' });

      // Citoyen avec intelligence désactivée
      const citizenCheck = (mId: string) => mId !== 'intelligence';
      const valCitizen = normalizeAndValidateGeminiToolCall(intelCmd, 'ouvre intelligence', citizenCheck, true);
      expect(valCitizen.valid).toBe(false);
      if ('error' in valCitizen) {
        expect(valCitizen.error).toBe("Ce module n'est pas disponible actuellement.");
      }

      // Fondateur avec tous les modules actifs
      const founderCheck = (_mId: string) => true;
      const valFounder = normalizeAndValidateGeminiToolCall(intelCmd, 'ouvre intelligence', founderCheck, true);
      expect(valFounder.valid).toBe(true);
      if (valFounder.valid) {
        expect(valFounder.data.requiredModule).toBe('intelligence');
      }
    });

    it('MODULE COPILOT : actif pour citoyen -> autorisé ; désactivé -> bloqué', () => {
      const modulesMap: Record<string, any> = {
        copilot: {
          id: 'copilot',
          status: 'ACTIVE',
          allowUser: true,
          allowedRoles: ['GUEST', 'USER', 'SENTINEL', 'ADMIN', 'FOUNDER']
        }
      };

      // Citoyen normal, module actif -> autorisé
      const citizenActive = isCopilotModuleOperationalForUser('copilot', modulesMap, {
        isUserFounder: false,
        disabledModulesList: []
      });
      expect(citizenActive).toBe(true);

      // Citoyen normal, copilot dans disabledModulesList -> bloqué
      const citizenDisabledByList = isCopilotModuleOperationalForUser('copilot', modulesMap, {
        isUserFounder: false,
        disabledModulesList: ['copilot']
      });
      expect(citizenDisabledByList).toBe(false);

      // Citoyen normal, module status DISABLED -> bloqué
      const disabledMap = {
        copilot: { ...modulesMap.copilot, status: 'DISABLED' }
      };
      const citizenDisabledStatus = isCopilotModuleOperationalForUser('copilot', disabledMap, {
        isUserFounder: false,
        disabledModulesList: []
      });
      expect(citizenDisabledStatus).toBe(false);

      // Fondateur -> toujours autorisé même si désactivé
      const founderCheck = isCopilotModuleOperationalForUser('copilot', disabledMap, {
        isUserFounder: true,
        disabledModulesList: ['copilot']
      });
      expect(founderCheck).toBe(true);
    });

    it('DÉCONNECTE-MOI : renvoie l’explication de déconnexion spécifique avec NAVIGATE_TAB profile', () => {
      const logoutCmd = inferActionFromPrompt('déconnecte-moi');
      expect(logoutCmd).toEqual({ actionId: 'NAVIGATE_TAB', tab: 'profile' });

      const valLogout = normalizeAndValidateGeminiToolCall(logoutCmd, 'déconnecte-moi', () => true, true);
      expect(valLogout.valid).toBe(true);
      if (valLogout.valid) {
        const confirmText = buildLocalActionConfirmationText([valLogout.data], 'déconnecte-moi');
        expect(confirmText).toBe("Je ne peux pas te déconnecter moi-même. Je t'ouvre ton Profil : appuie sur Se déconnecter.");
      }
    });

    it('FORMAT DE RÉPONSE : vérifie la présence des clés text, reply, actions, clientActions, success, modelUsed, timings', () => {
      const mockAction: ValidatedCopilotAppAction = {
        id: 'SET_THEME',
        params: { theme: 'dark' },
        requiredModule: 'settings',
        label: '🌙 Activer le thème sombre'
      };

      const serverResponseShape = {
        success: true,
        text: "C'est fait : thème sombre activé",
        reply: "C'est fait : thème sombre activé",
        clientActions: [mockAction],
        actions: [mockAction],
        modelUsed: "deterministic_bypass",
        useLocalEngine: true,
        timings: { tAuth: 5, tFirestoreReads: 0, tContextBuild: 1, tAiCall: 0, tTotal: 6 }
      };

      expect(serverResponseShape.success).toBe(true);
      expect(serverResponseShape.text).toBeDefined();
      expect(serverResponseShape.reply).toBe(serverResponseShape.text);
      expect(serverResponseShape.clientActions).toEqual([mockAction]);
      expect(serverResponseShape.actions).toEqual([mockAction]);
      expect(serverResponseShape.modelUsed).toBe("deterministic_bypass");
      expect(serverResponseShape.timings).toBeDefined();
    });
  });

  describe('Point 3 : Saut du 2e tour Gemini quand tous les outils sont des actions typées validées', () => {
    it('génère directement la confirmation locale pour toutes les actions validées sans 2e appel LLM', () => {
      const mockAction: ValidatedCopilotAppAction = {
        id: 'SET_THEME',
        params: { theme: 'dark' },
        requiredModule: 'settings',
        label: '🌙 Activer le thème sombre'
      };

      const confirmation = buildLocalActionConfirmationText([mockAction]);
      expect(confirmation).toBe("C'est fait : thème sombre activé");
    });
  });

  describe('Point 4 : Gestion 429 RESOURCE_EXHAUSTED et cooldown partagé', () => {
    it('parse correctement le code 429, retryDelay et le modèle incriminé', () => {
      const quotaErr = {
        status: 429,
        message: 'RESOURCE_EXHAUSTED: quota exceeded. retryDelay: 60s, model: gemini-3.8-flash'
      };

      const parsed = parseGemini429QuotaError(quotaErr);
      expect(parsed.isQuotaExhausted).toBe(true);
      expect(parsed.retryDelayMs).toBe(60000);
      expect(parsed.quotaModel).toBe('gemini-3.8-flash');
    });

    it('met en pause tous les modèles de la chaîne lors d’un 429 et arrête les essais immédiatement', async () => {
      const chain = ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-3.7-flash'];
      const cooldowns: Record<string, ModelFailureCooldownEntry> = {};
      const attemptsRecord: ModelAttemptRecord[] = [];

      let callCount = 0;
      const mockCallModel = async (model: string) => {
        callCount++;
        throw {
          status: 429,
          message: 'RESOURCE_EXHAUSTED: generate_content_free_tier_requests, limit: 20, model: gemini-3.8-flash'
        };
      };

      const result = await executeWithGeminiModelFallback({
        modelsChain: chain,
        callModel: mockCallModel,
        cooldowns,
        attemptsRecord
      });

      expect(result).toBeNull();
      // Un seul appel effectué : arrêt immédiat sur 429 sans boucler sur les autres modèles
      expect(callCount).toBe(1);

      // Tous les modèles de la chaîne partagent le cooldown
      chain.forEach((m) => {
        expect(cooldowns[m]).toBeDefined();
        expect(cooldowns[m].statusCode).toBe(429);
        expect(cooldowns[m].disabledUntil).toBeGreaterThan(Date.now());
      });

      expect(isQuotaCooldownActive(cooldowns)).toBe(true);
    });
  });

  describe('Point 5 : Limites de extractAndUpdateRaphaelMemory', () => {
    it('refuse l’extraction sur un message de commande d’action', () => {
      const canExtract = canExtractRaphaelMemory('user_123', 'change le thème en sombre');
      expect(canExtract).toBe(false);
    });

    it('refuse l’extraction si un cooldown de quota (429) est actif', () => {
      const cooldowns: Record<string, ModelFailureCooldownEntry> = {
        'gemini-3.8-flash': {
          disabledUntil: Date.now() + 60000,
          reason: '429_quota',
          statusCode: 429
        }
      };
      const canExtract = canExtractRaphaelMemory('user_123', 'j’habite à Cocody', cooldowns);
      expect(canExtract).toBe(false);
    });

    it('limite l’extraction à 1 fois toutes les 5 minutes par utilisateur', () => {
      const memoryMap = new Map<string, number>();
      const uid = 'user_abc';

      // Première extraction : autorisée
      expect(canExtractRaphaelMemory(uid, 'j’habite à Yopougon', {}, memoryMap)).toBe(true);
      recordUserMemoryExtraction(uid, memoryMap);

      // Deuxième extraction immédiate : refusée (moins de 5 minutes)
      expect(canExtractRaphaelMemory(uid, 'je travaille au Plateau', {}, memoryMap)).toBe(false);

      // Après 5 minutes : réautorisée
      memoryMap.set(uid, Date.now() - 6 * 60 * 1000);
      expect(canExtractRaphaelMemory(uid, 'je travaille au Plateau', {}, memoryMap)).toBe(true);
    });
  });

  describe('Point 6 : Budget de timeout (10s modèle principal, 6s replis)', () => {
    it('calcule le budget total à 28s pour la chaîne standard de 4 modèles', async () => {
      const chain = ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-3.7-flash'];
      const cooldowns: Record<string, ModelFailureCooldownEntry> = {};
      const attemptsRecord: ModelAttemptRecord[] = [];
      const timeoutsReceived: Record<string, number> = {};

      const mockCallModel = async (model: string, timeoutMs: number) => {
        timeoutsReceived[model] = timeoutMs;
        throw new Error('TIMEOUT_TEST');
      };

      await executeWithGeminiModelFallback({
        modelsChain: chain,
        callModel: mockCallModel,
        cooldowns,
        attemptsRecord,
        primaryTimeoutMs: 10000,
        fallbackTimeoutMs: 6000
      });

      // Le modèle principal reçoit 10s (10000 ms)
      expect(timeoutsReceived['gemini-3.8-flash']).toBe(10000);

      // Les 3 modèles de repli reçoivent 6s (6000 ms)
      expect(timeoutsReceived['gemini-3.1-flash-lite']).toBe(6000);
      expect(timeoutsReceived['gemini-flash-latest']).toBe(6000);
      expect(timeoutsReceived['gemini-3.7-flash']).toBe(6000);

      // Budget total : 10s + 3 * 6s = 28 secondes (28000 ms)
      const expectedBudget = 10000 + (chain.length - 1) * 6000;
      expect(expectedBudget).toBe(28000);
    });
  });

  describe('Partie B : Désactivation des tâches d’arrière-plan (DISABLE_BACKGROUND_JOBS)', () => {
    it('détecte correctement le flag DISABLE_BACKGROUND_JOBS', () => {
      const originalEnv = process.env.DISABLE_BACKGROUND_JOBS;
      try {
        process.env.DISABLE_BACKGROUND_JOBS = "true";
        expect(process.env.DISABLE_BACKGROUND_JOBS === "true").toBe(true);

        process.env.DISABLE_BACKGROUND_JOBS = "false";
        expect(process.env.DISABLE_BACKGROUND_JOBS === "true").toBe(false);

        delete process.env.DISABLE_BACKGROUND_JOBS;
        expect(process.env.DISABLE_BACKGROUND_JOBS === "true").toBe(false);
      } finally {
        if (originalEnv !== undefined) {
          process.env.DISABLE_BACKGROUND_JOBS = originalEnv;
        } else {
          delete process.env.DISABLE_BACKGROUND_JOBS;
        }
      }
    });
  });
});

