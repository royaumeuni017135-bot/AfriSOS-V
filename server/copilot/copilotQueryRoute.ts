import { consumeRaphaelQuota } from "../security/raphaelQuota";
import express from "express";
import { proximity as proximityOf } from "../../src/shared/partnerMatching";
import { CITY_PRESETS as OUTAGE_CITY_PRESETS } from "../../src/data/locations";
import { 
  BUSINESS_PLANS as SERVER_BUSINESS_PLANS, 
  FAMILY_PLANS as SERVER_FAMILY_PLANS, 
  SERVICES_CATALOG as SERVER_SHOP_SERVICES, 
  SENTINEL_PASS_CONFIG as SERVER_SENTINEL_PASS
} from "../../shared/pricing";
import { runExternalFallback, createExternalFallbackState } from "../../src/shared/externalAiFallback";
import { analyzeScamInput, canonicalScamValue, levelFromScore, summaryFor } from "../../src/shared/scamEngine";
import { 
  ALL_BADGES as SERVER_ALL_BADGES, 
  REPORTED_BADGE_IDS, 
  SERVER_ATTRIBUTABLE_BADGE_IDS 
} from "../../src/shared/badges";
import { FOUNDER_UID, isFounderEmailHash } from "../../src/config/founder";
import { registerPartnerChoiceRoutes, applyChoiceAndCreate, notifyNearbyPartners as notifyNearbyPartnersShared } from "../partner/partnerChoice";
import { getFirestore, Firestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, FunctionDeclaration, Type, ThinkingLevel } from "@google/genai";
import {
  formatUntrustedCommunityDataBlock,
  sanitizeUntrustedCommunityText,
  hasActionIntent,
  isThirdPartyAnalysisContext,
  buildPerformAppActionToolDeclaration,
  normalizeAndValidateGeminiToolCall,
  buildCopilotAvailableFeaturesLines,
  buildCopilotVisibilityDirective,
  isCopilotModuleOperationalForUser,
  DEFAULT_PRIMARY_GEMINI_MODEL,
  DEFAULT_GEMINI_FALLBACK_MODELS,
  getPrimaryGeminiModel,
  buildGeminiModelsFallbackChain,
  executeWithGeminiModelFallback,
  buildLocalActionConfirmationText,
  synthesizeSecondTurnWithFallback,
  stripCopilotToolSyntax,
  inferActionFromPrompt,
  isSimpleDeterministicAction,
  canExtractRaphaelMemory,
  recordUserMemoryExtraction,
  ValidatedCopilotAppAction
} from "../../src/services/copilotActions";
import { buildRaphaelAppKnowledgeBlock } from "../../src/services/raphaelKnowledge";

type ServerSkillNode = { id:string; name:string; description:string; branch:string; rank?:number; requiredLevel:number; requiredXp:number; prerequisiteSkillIds:string[]; requiredMissions:string[]; order:number; enabled:boolean; impactType?:'gemini_tool'|'prompt_directive'|'knowledge_entry'|'physical_safety_feature'|'none'; impactDetail?:string; isPhysicalSafety?:boolean; purchasable?:boolean; price?:number; partnershipRequired?:boolean; partnerName?:string; };

export interface CopilotQueryRouteDeps {
  getAdminDb: () => any;
  getActiveEngineConfig: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<{ uid: string; email?: string; picture?: string; token?: string; email_verified?: boolean; supremeFounder?: boolean } | null>;
  copilotRateLimiter: express.RequestHandler;
  COPILOT_MAX_PROMPT_LENGTH: number;
  sanitizeSensitiveData: (text: string) => string;
  isIncidentExpired: (incident: any) => boolean;
  SERVER_PHYSICAL_SAFETY_SKILL_IDS: any;
  SKILL_DIRECTIVE_OVERRIDES: Record<string, string>;
  SKILL_TOOL_DECLARATIONS: Record<string, FunctionDeclaration>;
  SERVER_INITIAL_SKILL_TREE: ServerSkillNode[];
  getGlobalSkillsTree: (...args: any[]) => Promise<ServerSkillNode[]>;
  IMMUTABLE_LEGAL_MEDICAL_GUARDRAILS: string;
  getWhatsAppLink: (...args: any[]) => string;
  getOfficialContactSettings: (...args: any[]) => Promise<any>;
  getOfficialSystemModules: (...args: any[]) => Promise<any>;
  getOfficialRaphaelFeatures: (...args: any[]) => Promise<any[]>;
  getOfficialActiveIncidents: (...args: any[]) => Promise<any[]>;
  getOfficialFaq: (...args: any[]) => Promise<any[]>;
  findTopFaqEntries: (...args: any[]) => any[];
  getRaphaelMemory: (uid: string) => Promise<any>;
  getAbidjanTimeContext: () => any;
  formatRaphaelMemoryPromptBlock: (...args: any[]) => string;
  extractAndUpdateRaphaelMemory: (...args: any[]) => Promise<any>;
  externalFallbackState: any;
  getGeminiClient: () => any;
  lookupScamCommunity: (...args: any[]) => Promise<any>;
  modelFailureCooldowns: Record<string, { disabledUntil: number; reason: string; statusCode?: number }>;
  checkSentinelDispatchLimit: (...args: any[]) => any;
  fetchCurrentWeather: (...args: any[]) => Promise<any>;
}

export function registerCopilotQueryRoute(app: express.Express, deps: CopilotQueryRouteDeps): void {
  const {
    getAdminDb,
    getActiveEngineConfig,
    authenticateFirebaseRequest,
    copilotRateLimiter,
    COPILOT_MAX_PROMPT_LENGTH,
    sanitizeSensitiveData,
    isIncidentExpired,
    SERVER_PHYSICAL_SAFETY_SKILL_IDS,
    SKILL_DIRECTIVE_OVERRIDES,
    SKILL_TOOL_DECLARATIONS,
    SERVER_INITIAL_SKILL_TREE,
    getGlobalSkillsTree,
    IMMUTABLE_LEGAL_MEDICAL_GUARDRAILS,
    getWhatsAppLink,
    getOfficialContactSettings,
    getOfficialSystemModules,
    getOfficialRaphaelFeatures,
    getOfficialActiveIncidents,
    getOfficialFaq,
    findTopFaqEntries,
    getRaphaelMemory,
    getAbidjanTimeContext,
    formatRaphaelMemoryPromptBlock,
    extractAndUpdateRaphaelMemory,
    externalFallbackState,
    getGeminiClient,
    lookupScamCommunity,
    modelFailureCooldowns,
    checkSentinelDispatchLimit,
    fetchCurrentWeather,
  } = deps;
app.post("/api/copilot/query", copilotRateLimiter, async (req, res) => {
  const reqStartTime = Date.now();
  let tAuth = 0;
  const attemptsRecord: Array<{ model: string; attempt: number; durationMs: number; result: string }> = [];
  let tSecondTurn = 0;
  const adminDb = getAdminDb();
  const activeEngineConfig = getActiveEngineConfig();

  let authUser: { uid: string; email?: string; token?: string; email_verified?: boolean } | null = null;
  try {
    // Note de sécurité souveraine (Règle 1) : req.body.unlockedSkills est expressément ignoré
    // pour bannir toute confiance aveugle envers le client. Les compétences sont lues depuis Firestore.
    const { prompt, conversationHistory, territorialContext, userLocation, selectedCity, imageBase64, imageMimeType } = req.body;

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: "Le paramètre 'prompt' est requis." });
      return;
    }

    if (prompt.length > COPILOT_MAX_PROMPT_LENGTH) {
      res.status(400).json({
        success: false,
        error: "La question ne doit pas dépasser 1000 caractères.",
        message: "La question ne doit pas dépasser 1000 caractères."
      });
      return;
    }

    // Authentification cryptographique Firebase (ne JAMAIS faire confiance à req.body.userId)
    const tAuthStart = Date.now();
    authUser =
      (req as any).copilotAuthUser !== undefined
        ? (req as any).copilotAuthUser
        : await authenticateFirebaseRequest(req);
    tAuth = Date.now() - tAuthStart;
    const isAuth = Boolean(authUser && authUser.uid);
    const verifiedUserId = isAuth ? authUser!.uid : "guest";
    const guestId = typeof req.body?.guestId === 'string' && req.body.guestId.trim() ? req.body.guestId.trim() : (isAuth ? null : `guest_${Date.now()}`);
    const sessionId = typeof req.body?.sessionId === 'string' && req.body.sessionId.trim() ? req.body.sessionId.trim() : `sess_${Date.now()}`;
    const rawPublicPseudo = req.body?.userProfile?.publicPseudo || req.body?.userName || '';
    const cleanPublicPseudo = typeof rawPublicPseudo === 'string' ? rawPublicPseudo.trim() : '';
    const userName = isAuth && verifiedUserId !== 'guest' ? cleanPublicPseudo : '';
    const userCity = selectedCity?.name || (typeof selectedCity === 'string' ? selectedCity : (req.body?.userProfile?.city || 'Abidjan'));

    // ----------------------------------------------------------------------------
    // 0. PROTOCOLE D'URGENCE VITALE & DÉTRESSE RÉELLE (PRIORITÉ ABSOLUE, LOCAL 0ms)
    // ----------------------------------------------------------------------------
    const normPromptForDistress = prompt
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const isHowToQuestion = /^(comment|ou|pourquoi|quand)\s+(signaler|declarer|faire|utiliser|marche|fonctionne)/i.test(normPromptForDistress);

    const isSuicideDistress = !isHowToQuestion && [
      /\b(je veux mourir|envie de mourir|vais mourir|va mourir)\b/,
      /\b(me suicider|suicide|suicidaire)\b/,
      /\b(mettre fin a mes jours|en finir avec la vie|plus envie de vivre|me tuer|me jeter)\b/
    ].some(rx => rx.test(normPromptForDistress));

    const isPhysicalEmergency = !isHowToQuestion && [
      /\b(on m attaque|il m attaque|ils m attaquent|m attaque|agression|agresse|agresser)\b/,
      /\b(braquage|braque|braquer|vol a main armee|arme|couteau|pistolet|coups de feu|tire dessus)\b/,
      /\b(me suit|me poursuit|nous suit|nous poursuit|pris en filature|quelqu un me suit|on me traque)\b/,
      /\b(suis en danger|est en danger|sommes en danger|danger de mort|urgence vitale|au secours|a l aide|aidez moi)\b/,
      /\b(il y a le feu|au feu|la maison brule|ca brule|incendie|explosion)\b/,
      /\b(accident|renverse|carambolage|choc violent|blesse|je saigne|hemorragie|inconscient|ne respire plus)\b/,
      /\b(inondation|inonde|l eau monte|noyade|eboulement|effondrement)\b/,
      /\b(kidnapping|enlevement|enleve|otage)\b/
    ].some(rx => rx.test(normPromptForDistress));

    if (isSuicideDistress || isPhysicalEmergency) {
      const emergencyText = isSuicideDistress
        ? `🚨 **SOUTIEN D'URGENCE IMMÉDIAT — TU N'ES PAS SEUL(E) :**\n\n` +
          `Ta vie est précieuse et ce que tu traverses mérite une écoute immédiate. Reste en sécurité maintenant et parle tout de suite à un professionnel ou à un proche de confiance.\n\n` +
          `📞 **Numéros d'assistance et d'urgence immédiats (Côte d'Ivoire) :**\n` +
          `- **SAMU (Urgence médicale & psychologique) :** 185\n` +
          `- **Sapeurs-Pompiers (GSPM) :** 180\n` +
          `- **Police Secours :** 170 / 110\n\n` +
          `3. **Déclenche le bouton SOS** ci-dessous pour alerter immédiatement tes proches et les secours.`
        : `🚨 **CONSIGNES DE SÉCURITÉ IMMÉDIATE :**\n\n` +
          `1. Mettez-vous immédiatement à l'abri dans un lieu fréquenté ou sécurisé.\n` +
          `2. Ne tentez pas d'affronter directement une menace physique.\n` +
          `3. **Déclenchez le bouton SOS** ci-dessous pour alerter vos proches et transmettre votre géolocalisation.\n\n` +
          `📞 **Numéros d'urgence officiels immédiats (Côte d'Ivoire) :**\n` +
          `- **Police Secours :** 170 / 110\n` +
          `- **Sapeurs-Pompiers (GSPM) :** 180\n` +
          `- **SAMU :** 185`;

      const tTotal = Date.now() - reqStartTime;
      res.status(200).json({
        success: true,
        text: emergencyText,
        isEmergency: true,
        isSecurityFact: true,
        sourceType: 'GENERAL_ADVICE',
        confidenceLevel: 'HIGH',
        smartActionsTriggered: ['TRIGGER_SOS', 'CALL_EMERGENCY'],
        useLocalEngine: true,
        modelUsed: 'emergency_protocol',
        fallbackUsed: false,
        tokenUsage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
        timings: { tAuth, tFirestoreReads: 0, tContextBuild: 1, tAiCall: 0, tWrite: 0, tTotal }
      });
      return;
    }

    // ----------------------------------------------------------------------------
    // OPTIMISATION A & B : PARALLELISME PROMISE.ALL, CACHE & ISOLATION DES MODULES
    // ----------------------------------------------------------------------------
    const tReadsStart = Date.now();
    const isUserFounder = Boolean(
      authUser && (
        (authUser as any).supremeFounder === true ||
        (authUser.email_verified === true &&
          authUser.uid === 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2' &&
          isFounderEmailHash(authUser.email))
      )
    );

    const disabledModulesList: string[] = Array.isArray(req.body?.disabledModules) ? req.body.disabledModules : [];

    // SERVEUR (Fichier server.ts:6924) : Si le module du copilote ('copilot' ou 'drawer_app_support') est désactivé
    // pour l'utilisateur (non fondateur), /api/copilot/query répond tout de suite sans AUCUN appel Gemini ni lecture inutile.
    if (!isUserFounder) {
      const isCopilotDisabledByClient = disabledModulesList.includes('copilot') ||
        disabledModulesList.includes('drawer_app_support') ||
        disabledModulesList.includes('Copilote Raphaël') ||
        disabledModulesList.includes('Application & Support');

      if (isCopilotDisabledByClient) {
        const tTotal = Date.now() - reqStartTime;
        return res.status(200).json({
          success: true,
          text: "Cette fonctionnalité n'est pas disponible pour le moment.",
          reply: "Cette fonctionnalité n'est pas disponible pour le moment.",
          clientActions: [],
          actions: [],
          modelUsed: "copilot_disabled_interceptor",
          useLocalEngine: true,
          timings: { tAuth, tFirestoreReads: 0, tContextBuild: 0, tAiCall: 0, tTotal }
        });
      }
    }

    // QUOTA : 15 questions gratuites par jour (les urgences sont déjà passées plus haut et ne comptent pas). Fondateur illimité.
    if (!isUserFounder && adminDb) {
      const quotaKey = isAuth ? verifiedUserId : `g_${String(guestId || 'guest').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60)}`;
      const quota = await consumeRaphaelQuota(adminDb, quotaKey);
      res.setHeader('x-raphael-remaining', String(quota.freeLeft + quota.bonus));
      if (!quota.allowed) {
        const quotaText = "Tu as utilisé tes 15 questions gratuites d'aujourd'hui. Elles reviennent demain matin. Tu peux aussi prendre des requêtes en plus dans la boutique de Raphaël. (Si c'est une urgence, écris-le-moi : les urgences sont toujours gratuites.)";
        res.status(200).json({
          success: true,
          text: quotaText,
          reply: quotaText,
          code: 'QUOTA_EXCEEDED',
          modelUsed: 'quota_exceeded',
          fallbackUsed: false,
          useLocalEngine: false,
          actions: [],
          clientActions: [],
          allowClientActions: false,
          tokenUsage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 }
        });
        return;
      }
    }

    // Exécution simultanée de toutes les lectures Firestore et configurations (avec cache 60s sur config/modules/features/compétences/FAQ)
    const [
      progressSnap,
      userMemory,
      chatMainSnap,
      globalSkills,
      officialContact,
      systemModulesMap,
      raphaelFeaturesList,
      allFaqItems,
      incidentsSnap
    ] = await Promise.all([
      // 1. Compétences citoyennes
      isAuth && adminDb
        ? adminDb.collection("users").doc(verifiedUserId).collection("raphaelProgress").doc("state").get().catch(() => null)
        : Promise.resolve(null),
      // 2. Mémoire Raphaël
      isAuth && adminDb && verifiedUserId !== 'guest'
        ? getRaphaelMemory(verifiedUserId).catch(() => null)
        : Promise.resolve(null),
      // 3. Historique récent lu directement depuis le document unique users/{uid}/raphaelChat/main
      isAuth && adminDb && verifiedUserId !== 'guest'
        ? adminDb.collection("users").doc(verifiedUserId).collection("raphaelChat").doc("main").get().catch(() => null)
        : Promise.resolve(null),
      // 4. Arbre global de compétences (Cache 60s)
      getGlobalSkillsTree().catch(() => []),
      // 5. Contacts officiels (Cache 60s)
      getOfficialContactSettings().catch(() => null),
      // 6. Modules système officiels fusionnés avec canoniques (Cache 60s)
      getOfficialSystemModules().catch(() => ({})),
      // 7. Base de connaissances raphaelFeatures (Cache 60s)
      getOfficialRaphaelFeatures().catch(() => []),
      // 8. FAQ officielle (Cache 60s)
      getOfficialFaq().catch(() => []),
      // 9. Incidents actifs (Cache 20s)
      getOfficialActiveIncidents().catch(() => [])
    ]);

    const tFirestoreReads = Date.now() - tReadsStart;
    const tContextStart = Date.now();

    // Traitement des données extraites du parallélisme
    let citizenSkills: Record<string, boolean> = {};
    if (progressSnap && progressSnap.exists) {
      const pData = progressSnap.data() as any;
      if (pData?.skills && typeof pData.skills === 'object') {
        citizenSkills = pData.skills;
      }
    }

    let dbHistoryMessages: Array<{ sender: 'user' | 'assistant'; text: string }> = [];
    if (chatMainSnap && chatMainSnap.exists) {
      const rawMessages = Array.isArray((chatMainSnap.data() as any)?.messages) ? (chatMainSnap.data() as any).messages : [];
      dbHistoryMessages = rawMessages
        .slice(-6)
        .map((d: any) => ({
          sender: d.sender === 'assistant' ? 'assistant' : 'user',
          text: String(d.text || '').slice(0, 800)
        }));
    }

    // Fusion optionnelle avec activeModules transmis dans le corps de requête
    const clientActiveModules = req.body?.activeModules && typeof req.body.activeModules === 'object' ? req.body.activeModules : {};
    const effectiveModulesMap: Record<string, any> = { ...(systemModulesMap || {}), ...clientActiveModules };

    // --- MODULE ISOLATION & AVAILABILITY EVALUATION (PARTIE B - SERVEUR) ---
    // Évaluation stricte pour chaque module de son statut, sa visibilité citoyenne et son parent (parentId)
    const isModuleOperationalForUser = (mKey: string, visited = new Set<string>()): boolean =>
      isCopilotModuleOperationalForUser(
        mKey,
        effectiveModulesMap,
        { isUserFounder, disabledModulesList },
        visited
      );

    const availableModuleIds = new Set<string>();
    const availableModuleNames: string[] = [];
    const unavailableModuleKeys = new Set<string>();

    Object.entries(effectiveModulesMap).forEach(([mKey, mData]: [string, any]) => {
      if (isModuleOperationalForUser(mKey)) {
        availableModuleIds.add(mKey);
        if (!mKey.startsWith('drawer_') && !mData?.isSubFeature && mKey !== 'founder_live_connections' && mKey !== 'campaigns' && mKey !== 'wheel_fortune') {
          availableModuleNames.push(mData?.name || mKey);
        }
      } else {
        unavailableModuleKeys.add(mKey.toLowerCase());
        if (mData?.name) unavailableModuleKeys.add(String(mData.name).toLowerCase());
      }
    });

    if (!isUserFounder && !availableModuleIds.has('copilot')) {
      const tContextBuild = Date.now() - tContextStart;
      const tTotal = Date.now() - reqStartTime;
      return res.status(200).json({
        success: true,
        text: "Cette fonctionnalité n'est pas disponible pour le moment.",
        reply: "Cette fonctionnalité n'est pas disponible pour le moment.",
        clientActions: [],
        actions: [],
        modelUsed: "copilot_disabled_interceptor",
        useLocalEngine: true,
        timings: { tAuth, tFirestoreReads, tContextBuild, tAiCall: 0, tTotal }
      });
    }

    // Synonymes de fonctionnalités liées aux modules de systemModules (évalués dynamiquement selon availableModuleIds)
    const LOCKED_FEATURE_PATTERNS: Array<{ moduleId: string; regex: RegExp }> = [
      { moduleId: 'wallet', regex: /\b(wallet|portefeuille|cr[ée]dit souverain|recharger mon solde|solde wallet|solde xof)\b/i },
      { moduleId: 'cosmetic_token_satchel', regex: /\b(jeton|jetons|token|tokens|sacoche de jetons|satchel)\b/i },
      { moduleId: 'monetization', regex: /\b(forfait|forfaits|abonnement|abonnements|pass sentinelle|souscription)\b/i },
      { moduleId: 'services', regex: /\b(marketplace prestataires|services?\s*&\s*d[ée]pannage|annuaire de d[ée]pannage|prestataire d['’]?assistance|remorquage|serrurerie)\b/i },
      { moduleId: 'pro_dashboard', regex: /\b(espace pro|services pro|flotte|flottes|v[ée]rification pro|compte pro)\b/i },
      { moduleId: 'sentinel', regex: /\b(sentinelle|sentinelles|devenir sentinelle|r[ée]seau sentinelles?|grade sentinelle|badge sentinelle|candidature sentinelle)\b/i },
      { moduleId: 'avatar_shop', regex: /\b(avatar 3d|avatars 3d|boutique d['’]?avatars?|boutique cosm[ée]tique|acheter un avatar|cadre d['’]?avatar|aura d['’]?avatar)\b/i },
      { moduleId: 'raphael_skills', regex: /\b(arbre de comp[ée]tences|d[ée]bloquer une comp[ée]tence|acheter une comp[ée]tence|comp[ée]tences? de rapha[ëe]l)\b/i },
      { moduleId: 'family', regex: /\b(cercle familial|family circle|mon cercle familial|suivi familial)\b/i },
      { moduleId: 'trip_protection', regex: /\b(trajet prot[ée]g[ée]|walk with me|protection de trajet)\b/i },
      { moduleId: 'intelligence', regex: /\b(intelligence 2\.2|afrisos intelligence|matrice de risque)\b/i },
      { moduleId: 'support_chat', regex: /\b(messagerie assistance|messagerie directe assistance|chat support en direct)\b/i }
    ];

    if (!isUserFounder) {
      const lowerPrompt = prompt.toLowerCase();
      const matchedLockedPattern = LOCKED_FEATURE_PATTERNS.some(
        ({ moduleId, regex }) => !availableModuleIds.has(moduleId) && regex.test(lowerPrompt)
      );

      if (matchedLockedPattern) {
        const tContextBuild = Date.now() - tContextStart;
        const tTotal = Date.now() - reqStartTime;
        res.status(200).json({
          success: true,
          text: "Cette fonctionnalité n'est pas disponible pour le moment.",
          reply: "Cette fonctionnalité n'est pas disponible pour le moment.",
          clientActions: [],
          actions: [],
          smartActions: [],
          useLocalEngine: false,
          modelUsed: "fast_interceptor",
          timings: { tAuth, tFirestoreReads, tContextBuild, tAiCall: 0, tTotal }
        });
        return;
      }
    }

    // Helper de compétences : uniquement si le module raphael_skills est actif (ou Fondateur)
    const isSkillsModuleAvailable = isUserFounder || availableModuleIds.has('raphael_skills');
    const hasCitizenSkill = (skillId: string): boolean => {
      if (isUserFounder) return true;
      if (!isSkillsModuleAvailable) return false;
      const skNode = SERVER_INITIAL_SKILL_TREE.find(s => s.id === skillId);
      if (skNode?.partnershipRequired) return false;
      if (isAuth && SERVER_PHYSICAL_SAFETY_SKILL_IDS.has(skillId)) return true;
      return citizenSkills[skillId] === true;
    };

    // Boutons liés à une compétence : le serveur refuse tant que la compétence n'est pas débloquée (Fondateur exempté)
    if (imageBase64 && !hasCitizenSkill('visual_analysis')) {
      res.status(403).json({ error: "L'analyse de photo n'est pas encore débloquée. Débloque la compétence « Vision des Preuves » pour l'utiliser.", code: "SKILL_LOCKED", skillId: "visual_analysis" });
      return;
    }
    if (req.body?.liveMode === true && !hasCitizenSkill('voice_live')) {
      res.status(403).json({ error: "Le mode Live n'est pas encore débloqué. Débloque la compétence « Compagnon de nuit » pour l'utiliser.", code: "SKILL_LOCKED", skillId: "voice_live" });
      return;
    }

    const sanitizeGpsForLog = (loc: any) => {
      if (!loc || typeof loc !== 'object') return null;
      if (typeof loc.lat === 'number' && typeof loc.lng === 'number') {
        return { lat: Math.round(loc.lat * 100) / 100, lng: Math.round(loc.lng * 100) / 100 };
      }
      return null;
    };

    const ai = getGeminiClient();
    if (!ai) {
      res.status(200).json({
        success: false,
        useLocalEngine: true,
        reason: "GEMINI_API_KEY non configurée."
      });
      return;
    }

    // Outils Function Calling filtrés selon les modules disponibles pour ce citoyen
    const toolsDeclarations: FunctionDeclaration[] = [
      {
        name: "getCurrentWeather",
        description: "Météo actuelle pour une ville.",
        parameters: { type: Type.OBJECT, properties: { ville: { type: Type.STRING } }, required: ["ville"] }
      },
      {
        name: "getIncidentsNearby",
        description: "Incidents actifs signalés dans la zone.",
        parameters: { type: Type.OBJECT, properties: {} }
      },
      {
        name: "getRiskIndex",
        description: "Score de risque global de la ville.",
        parameters: { type: Type.OBJECT, properties: {} }
      },
      {
        name: "getNeighborhoodStatus",
        description: "Statut d'un quartier ou commune.",
        parameters: { type: Type.OBJECT, properties: { districtName: { type: Type.STRING } }, required: ["districtName"] }
      },
      {
        name: "checkRumor",
        description: "Analyse une rumeur locale.",
        parameters: { type: Type.OBJECT, properties: { rumorText: { type: Type.STRING } }, required: ["rumorText"] }
      },
      {
        name: "checkScamSignal",
        description: "Vérifie les signalements d'arnaques.",
        parameters: { type: Type.OBJECT, properties: { type: { type: Type.STRING }, valeur: { type: Type.STRING } }, required: ["type", "valeur"] }
      }
    ];

    const isSecurityQuery = Boolean(
      prompt.toLowerCase().match(/(danger|sécurité|securite|risque|incident|accident|agress|attaque|braqu|barrage|inondation|feu|incendie|pompiers|police|secours|route|trajet|quartier|cocody|yopougon|plateau|abobo|treichville|marcory|adjamé|zone|bloqu|alerte|panne|urgence)/i)
    );

    const isComplexDiagnostic = Boolean(
      imageBase64 ||
      prompt.length > 350 ||
      prompt.toLowerCase().match(/(analyse complète|diagnostic complet|bilan détaillé|rapport complet|comparaison approfondie)/i)
    );

    // Filtrage côté serveur de raphaelFeatures : uniquement les fonctions actives et visibles dont le module parent est disponible
    const availableRaphaelFeatures = (raphaelFeaturesList || []).filter(feat => {
      if (isUserFounder) return true;
      if (feat.status !== 'ACTIVE' || !feat.isCitizenVisible) return false;
      if (feat.moduleKey && !availableModuleIds.has(feat.moduleKey)) return false;
      if (feat.parentId && !availableModuleIds.has(feat.parentId)) return false;
      const text = `${feat.title} ${feat.description}`.toLowerCase();
      return !LOCKED_FEATURE_PATTERNS.some(({ moduleId, regex }) => !availableModuleIds.has(moduleId) && regex.test(text));
    });

    // Filtrage côté serveur des compétences (injectées uniquement si raphael_skills est disponible ou Fondateur)
    const availableSkillsForPrompt = isSkillsModuleAvailable
      ? (globalSkills || []).filter((sk: any) => isUserFounder || (!sk.partnershipRequired && citizenSkills[sk.id] === true))
      : [];

    // Compétences RÉELLEMENT actives : outils (gemini_tool), consignes (prompt_directive) et savoirs (knowledge_entry)
    const unlockedSkillNodes: ServerSkillNode[] = [];
    if (isSkillsModuleAvailable) {
      const seenSkillIds = new Set<string>();
      for (const sk of (globalSkills || []) as any[]) {
        if (!sk?.id || seenSkillIds.has(sk.id) || (sk.enabled === false && !isUserFounder)) continue;
        const ref = SERVER_INITIAL_SKILL_TREE.find(n => n.id === sk.id);
        const merged = { ...(ref || {}), ...sk } as ServerSkillNode;
        if (!merged.impactType && ref?.impactType) merged.impactType = ref.impactType;
        if (!merged.impactDetail && ref?.impactDetail) merged.impactDetail = ref.impactDetail;
        if ((!merged.impactType || merged.impactType === 'none') && SKILL_DIRECTIVE_OVERRIDES[merged.id]) {
          merged.impactType = 'prompt_directive';
          merged.impactDetail = SKILL_DIRECTIVE_OVERRIDES[merged.id];
        }
        if (!hasCitizenSkill(merged.id)) continue;
        seenSkillIds.add(merged.id);
        unlockedSkillNodes.push(merged);
      }
    }
    const skillToolDeclarations: FunctionDeclaration[] = [];
    {
      const seenTools = new Set<string>(toolsDeclarations.map(t => t.name as string));
      for (const node of unlockedSkillNodes) {
        if (node.impactType !== 'gemini_tool' || !node.impactDetail) continue;
        const decl = SKILL_TOOL_DECLARATIONS[node.impactDetail];
        if (decl && !seenTools.has(node.impactDetail)) {
          seenTools.add(node.impactDetail);
          skillToolDeclarations.push(decl);
        }
      }
    }
    const skillDirectiveLines = unlockedSkillNodes
      .filter(n => (n.impactType === 'prompt_directive' || n.impactType === 'knowledge_entry') && n.impactDetail)
      .slice(0, 10)
      .map(n => `- ${n.name} : ${String(n.impactDetail).slice(0, 220)}`);
    const skillToolLines = unlockedSkillNodes
      .filter(n => n.impactType === 'gemini_tool' && n.impactDetail && SKILL_TOOL_DECLARATIONS[n.impactDetail])
      .map(n => `- ${n.name} (outil ${n.impactDetail}) : ${String(n.description || '').slice(0, 120)}`);

    // Filtrage des FAQ : uniquement les entrées valides et non liées à des modules verrouillés/masqués
    const filteredFaqItems = (allFaqItems || []).filter(faq => {
      if (isUserFounder) return true;
      if (faq.moduleKey && !availableModuleIds.has(faq.moduleKey)) return false;
      const text = `${faq.question} ${faq.answer}`.toLowerCase();
      if (LOCKED_FEATURE_PATTERNS.some(({ moduleId, regex }) => !availableModuleIds.has(moduleId) && regex.test(text))) {
        return false;
      }
      return !Array.from(unavailableModuleKeys).some(k => k.length > 3 && text.includes(k));
    });

    const topFaq = findTopFaqEntries(prompt, filteredFaqItems, 2);

    // Construction du bloc de données officielles (condensé et rapide, contenant UNIQUEMENT les fonctions disponibles)
    const availableFeaturesLines = buildCopilotAvailableFeaturesLines((mId: string) => isModuleOperationalForUser(mId));
    let officialDataBlock = `\n\nFONCTIONS DISPONIBLES POUR CET UTILISATEUR :\n`;
    officialDataBlock += `- Modules actifs : ${availableModuleNames.join(', ')}\n`;
    if (availableFeaturesLines.length > 0) {
      officialDataBlock += `${availableFeaturesLines.join('\n')}\n`;
    }
    if (availableRaphaelFeatures.length > 0) {
      officialDataBlock += `- Capacités Raphaël actives : ${availableRaphaelFeatures.slice(0, 6).map(f => f.title).join(', ')}\n`;
    }
    if (availableSkillsForPrompt.length > 0) {
      officialDataBlock += `- Compétences débloquées : ${availableSkillsForPrompt.slice(0, 12).map((s: any) => s.name || s.title || s.id).join(', ')}\n`;
    }
    if (skillToolLines.length > 0) {
      officialDataBlock += `\nCOMPÉTENCES-OUTILS ACTIVES (utilise-les spontanément dès qu'elles répondent à la question, sans demander la permission) :\n${skillToolLines.join('\n')}\n`;
    }
    if (skillDirectiveLines.length > 0) {
      officialDataBlock += `\nCOMPÉTENCES-CONSIGNES ACTIVES (applique-les dans tes réponses) :\n${skillDirectiveLines.join('\n')}\n`;
    }
    if (officialContact) {
      const waLink = getWhatsAppLink(officialContact.whatsapp, officialContact.whatsappMessage);
      officialDataBlock += `- Email Support : ${officialContact.email || 'Via l\'application'}\n`;
      if (waLink) officialDataBlock += `- WhatsApp Support : ${waLink}\n`;
    }

    if (topFaq.length > 0) {
      officialDataBlock += `\nFAQ PERTINENTE :\n`;
      topFaq.forEach((faq: any) => {
        const ans = String(faq.answer || '').slice(0, 180);
        officialDataBlock += `- Q: ${faq.question}\n  R: ${ans}\n`;
      });
    }

    // Signalements terrain récents (Abidjan / Ville sélectionnée) sécurisés par balise untrusted
    let realTimeIncidentsBlock = '';
    if (Array.isArray(incidentsSnap) && incidentsSnap.length > 0) {
      const activeIncidents: any[] = [];
      incidentsSnap.forEach((inc: any) => {
        if (!inc) return;
        if (isIncidentExpired && isIncidentExpired(inc)) return;
        const incCity = (inc.cityName || inc.city || '').toLowerCase().trim();
        const targetCity = (userCity || '').toLowerCase().trim();
        if (!targetCity || !incCity || incCity.includes(targetCity) || targetCity.includes(incCity)) {
          activeIncidents.push({
            title: sanitizeUntrustedCommunityText(inc.title || inc.type || "Incident de sécurité", 120),
            location: sanitizeUntrustedCommunityText(inc.neighborhood || inc.district || userCity, 120),
            severity: sanitizeUntrustedCommunityText(inc.severity || "Modérée", 40)
          });
        }
      });
      if (activeIncidents.length > 0) {
        // On limite à 15 incidents pour garder la réflexion de Raphaël rapide
        realTimeIncidentsBlock = formatUntrustedCommunityDataBlock(userCity, activeIncidents.slice(0, 15));
      }
    }

    const memoryBlock = formatRaphaelMemoryPromptBlock(userMemory, userName);
    const abidjanTime = getAbidjanTimeContext();

    const temporalDirective = `\nTEMPS RÉEL À ABIDJAN (UTC+0) :\n` +
      `- Heure locale : ${abidjanTime.timeStr} (UTC+0, fuseau horaire d'Abidjan)\n` +
      `- Moment précis : ${abidjanTime.period.toUpperCase()} (${abidjanTime.periodLabel})\n` +
      `- RÈGLE STRICTE SUR LE TEMPS : Il est actuellement ${abidjanTime.timeStr} (${abidjanTime.period}). Adapte obligatoirement tes salutations et repères temporels à ce moment précis de la journée (ex: ne dis JAMAIS "ce matin" ou "bonjour" s'il fait soir ou nuit ; dis "bonsoir" ou réfère-toi à la soirée/nuit).\n`;

    const identityDirective = userName
      ? `\nIDENTITÉ DE L'INTERLOCUTEUR :\n` +
        `- L'utilisateur connecté a pour pseudo public officiel : "${userName}".\n` +
        `- Tu t'adresses à lui en le tutoyant. Tu peux utiliser son pseudo ("${userName}") naturellement. N'invente aucun autre prénom.\n`
      : `\nIDENTITÉ DE L'INTERLOCUTEUR :\n` +
        `- L'utilisateur est un visiteur invité non connecté (ou sans pseudo public).\n` +
        `- RÈGLE DE PSEUDO STRICTE : Ne lui donne AUCUN prénom ni nom. N'invente JAMAIS un prénom (n'utilise et n'invente JAMAIS "Koffi", "l'ami", ou un autre prénom). Tutoie-le simplement et chaleureusement sans le nommer.\n`;

    const concisenessDirective = `\n\nCONSIGNES SYSTÈME STRICTES :\n` +
      `- Réponds de façon vive, naturelle, directe et chaleureuse. Conversation légère : 1 à 3 phrases. Question sur l'application ("comment faire", "où trouver", "à quoi sert") ou demande d'analyse : réponse complète et utile en 3 à 6 phrases ou étapes courtes, sans blabla.\n` +
      `- TU CONNAIS L'APPLICATION : appuie-toi sur le GUIDE DE L'APPLICATION ci-dessous. N'invente JAMAIS une fonction qui n'y figure pas ; si une fonction n'est pas listée, dis simplement qu'elle n'est pas disponible pour le moment et propose une alternative proche.\n` +
      `- SOIS AUTONOME : n'attends pas qu'on te le demande. Utilise directement tes outils (incidents proches, risque, météo, quartier, rumeur, arnaque) dès que la question s'y prête, puis conclus par une recommandation concrète. Si une action de l'application peut aider (ouvrir une page, préparer un signalement), propose-la avec performAppAction au lieu de seulement expliquer. Ne pose une question de clarification que si c'est vraiment indispensable.\n` +
      `- Si le message du citoyen est amical, humoristique, affectueux ou une conversation du quotidien (ex: "Je viens te déclarer ma flamme", "Raconte-moi une blague", "Il fait chaud", "Salut"), réponds avec un ton chaleureux, complice, naturel et très court (1 à 3 phrases). N'ajoute AUCUNE consigne de sécurité ni numéro d'urgence pour ces échanges quotidiens.\n` +
      temporalDirective +
      identityDirective +
      buildCopilotVisibilityDirective(isUserFounder, isModuleOperationalForUser('profile'));

    const systemInstruction = IMMUTABLE_LEGAL_MEDICAL_GUARDRAILS +
      '\n\nTu es Raphaël, copilote intelligent et protecteur de sécurité territoriale d\'AfriSOS.\n' +
      concisenessDirective +
      officialDataBlock +
      buildRaphaelAppKnowledgeBlock((mId: string) => isModuleOperationalForUser(mId)) +
      memoryBlock +
      realTimeIncidentsBlock;

    const isThirdPartyQuery = isThirdPartyAnalysisContext(prompt);
    const allowClientActions = !isThirdPartyQuery;
    const userHasActionIntent = allowClientActions && hasActionIntent(prompt);

    // ----------------------------------------------------------------------------
    // POINT 2 : CHEMIN DÉTERMINISTE SANS GEMINI (COMMANDES SIMPLES ET SÛRES UNIQUEMENT)
    // « thème sombre/clair », « ouvre l'onglet X », « ouvre la vue X », « coupe/active le son/la vibration »
    // Si la commande correspond clairement et que le module est actif -> action validée + confirmation locale, 0 appel Gemini.
    // Si le module est désactivé -> refus déterministe immédiat sans Gemini.
    // PREFILL_REPORT_DRAFT et OPEN_SOS_MODAL restent traités par Gemini.
    // ----------------------------------------------------------------------------
    if (userHasActionIntent) {
      const deterministicCandidate = inferActionFromPrompt(prompt);
      if (deterministicCandidate && isSimpleDeterministicAction(deterministicCandidate.actionId)) {
        const deterministicValidation = normalizeAndValidateGeminiToolCall(
          deterministicCandidate,
          prompt,
          (mId: string) => isModuleOperationalForUser(mId),
          allowClientActions
        );

        const tContextBuild = Date.now() - tContextStart;
        const tTotal = Date.now() - reqStartTime;
        const userMessageId: string = `msg_u_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const assistantMessageId: string = `msg_a_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const timings = {
          tAuth,
          tFirestoreReads,
          tContextBuild,
          tAiCall: 0,
          tWrite: 0,
          attempts: [],
          tSecondTurn: 0,
          tTotal
        };

        if (deterministicValidation.valid) {
          const clientAction = deterministicValidation.data;
          const confirmationText = buildLocalActionConfirmationText([clientAction], prompt);

          if (adminDb) {
            adminDb.collection("raphael_logs").add({
              userId: verifiedUserId,
              guestId: verifiedUserId === 'guest' ? guestId : null,
              sessionId,
              userName,
              expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000),
              userMessage: sanitizeSensitiveData(prompt),
              raphaelResponse: sanitizeSensitiveData(confirmationText),
              timestamp: new Date().toISOString(),
              selectedCity: userCity,
              contextPayload: {
                city: userCity,
                gpsPosition: sanitizeGpsForLog(userLocation),
                timestamp: new Date().toISOString()
              },
              smartActionsTriggered: [],
              modelUsed: "deterministic_bypass",
              fallbackUsed: false,
              totalAttempts: 0,
              timings,
              flagged: false,
              source: 'local_deterministic'
            }).catch(() => {});
          }

          res.status(200).json({
            success: true,
            text: confirmationText,
            reply: confirmationText,
            userMessageId,
            assistantMessageId,
            modelUsed: "deterministic_bypass",
            fallbackUsed: false,
            tokenUsage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
            actions: [clientAction],
            clientActions: [clientAction],
            allowClientActions: true,
            timings
          });
          return;
        } else {
          // Module requis désactivé ou verrouillé pour cet utilisateur -> refus déterministe immédiat
          res.status(200).json({
            success: true,
            text: "Cette fonctionnalité n'est pas disponible pour le moment.",
            reply: "Cette fonctionnalité n'est pas disponible pour le moment.",
            userMessageId,
            assistantMessageId,
            modelUsed: "deterministic_bypass_disabled",
            fallbackUsed: false,
            tokenUsage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
            actions: [],
            clientActions: [],
            allowClientActions: true,
            timings
          });
          return;
        }
      }
    }

    const isHowToUsageQuestion = Boolean(
      prompt.toLowerCase().match(/^(comment (faire|d[ée]clencher|utiliser|signaler|envoyer|appeler|marche|fonctionne)|quels sont les (num[ée]ros|services de secours))/i)
    );
    const needsToolsQuery = !isHowToUsageQuestion && Boolean(
      prompt.toLowerCase().match(/(météo|meteo|pluie|température|temperature|rumeur|arnaque|escroc|faux|numéro suspect|cocody|yopougon|plateau|abobo|treichville|marcory|adjamé|koumassi|port-bouët|attécoubé|bingerville|anyama|songon|en cours|actuellement)/i)
    );
    const enabledToolsDeclarations: FunctionDeclaration[] = needsToolsQuery ? [...toolsDeclarations] : [];
    // Outils des compétences débloquées : disponibles pour toute vraie question (hors "comment faire" et bavardage très court)
    if (skillToolDeclarations.length > 0 && !isHowToUsageQuestion && prompt.trim().length > 12) {
      for (const decl of skillToolDeclarations) {
        if (!enabledToolsDeclarations.some(t => t.name === decl.name)) enabledToolsDeclarations.push(decl);
      }
    }

    // Outil unique performAppAction (Lot A) déclaré uniquement si l'intention d'action est détectée
    if (userHasActionIntent) {
      const performAppActionTool = buildPerformAppActionToolDeclaration((mId: string) => isModuleOperationalForUser(mId));
      if (performAppActionTool) {
        enabledToolsDeclarations.push(performAppActionTool);
      }
    }

    // Historique très court (6 messages max) pour latence minimale
    let historyMessages: Array<{ sender: string; text: string }> = [];
    if (isAuth && verifiedUserId !== 'guest' && dbHistoryMessages.length > 0) {
      historyMessages = dbHistoryMessages;
    } else {
      historyMessages = (conversationHistory || []).slice(-6).map((m: any) => ({
        sender: m.sender === 'assistant' ? 'assistant' : 'user',
        text: String(m.text || '').slice(0, 800)
      }));
    }

    const citizenHeader = userName ? `${userName} (Connecté)` : `Invité`;
    const promptWithContext = `CITOYEN : ${citizenHeader} (${userCity}, ${abidjanTime.timeStr} UTC+0 - ${abidjanTime.period})
HISTORIQUE :
${historyMessages.map((m: any) => `${m.sender === 'user' ? (userName || 'Citoyen') : 'Raphaël'}: ${m.text}`).join('\n')}

QUESTION :
"${prompt}"`;

    const tContextBuild = Date.now() - tContextStart;

    // Chaîne de modèles : Modèle principal configurable via GEMINI_MODEL (défaut "gemini-3.8-flash"), suivi du repli ordonné
    let GEMINI_MODELS_FALLBACK_CHAIN = buildGeminiModelsFallbackChain(
      process.env.GEMINI_MODEL,
      activeEngineConfig?.fallbackChain
    );
    // Question banale (court, sans outil, sans image) : on commence par le modèle le plus rapide pour répondre vite
    const isQuickChat = !imageBase64 && enabledToolsDeclarations.length === 0 && !isComplexDiagnostic && prompt.trim().length <= 80;
    if (isQuickChat) {
      const liteIdx = GEMINI_MODELS_FALLBACK_CHAIN.findIndex((m) => m.includes('flash-lite'));
      if (liteIdx > 0) {
        GEMINI_MODELS_FALLBACK_CHAIN = [GEMINI_MODELS_FALLBACK_CHAIN[liteIdx], ...GEMINI_MODELS_FALLBACK_CHAIN.filter((_, i) => i !== liteIdx)];
      }
    }

    let contentPayload: any = promptWithContext;
    if (imageBase64) {
      const base64Data = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      contentPayload = [
        promptWithContext,
        { inlineData: { data: base64Data, mimeType: imageMimeType || 'image/jpeg' } }
      ];
    }

    // Appel Gemini optimisé à 6s max et conservation exacte de candidates[0].content (avec thoughtSignature)
    const callGeminiWithTimeout = async (modelName: string, timeoutMs: number = 6000): Promise<any> => {
      let timeoutTimer: NodeJS.Timeout | null = null;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutTimer = setTimeout(() => {
          reject(new Error(`TIMEOUT_${timeoutMs}MS: Délai dépassé pour ${modelName}`));
        }, timeoutMs);
      });

      try {
        // Pour gemini-3.1-flash-lite, conserver le défaut MINIMAL (aucune latence de réflexion)
        const thinkingConfig = modelName.includes("flash-lite")
          ? undefined
          : modelName.startsWith("gemini-3")
            ? { thinkingLevel: ThinkingLevel.LOW }
            : { thinkingBudget: 0 };

        const apiCallPromise = (async () => {
          const responseStream = await ai.models.generateContentStream({
            model: modelName,
            contents: contentPayload,
            config: {
              systemInstruction,
              temperature: 0.6,
              maxOutputTokens: isComplexDiagnostic ? 1000 : 600,
              ...(thinkingConfig ? { thinkingConfig } : {}),
              ...(enabledToolsDeclarations.length > 0
                ? { tools: [{ functionDeclarations: enabledToolsDeclarations }] }
                : {})
            }
          });

          let fullText = '';
          let functionCalls: any[] = [];
          let usageMetadata: any = null;
          const streamedCandidateContents: any[] = [];
          for await (const chunk of responseStream) {
            if (chunk.text) fullText += chunk.text;
            if (chunk.functionCalls && chunk.functionCalls.length > 0) {
              functionCalls = [...functionCalls, ...chunk.functionCalls];
            }
            if (chunk.usageMetadata) {
              usageMetadata = chunk.usageMetadata;
            }
            const chunkContent = chunk.candidates?.[0]?.content;
            if (chunkContent) {
              streamedCandidateContents.push(chunkContent);
            }
          }
          const preservedModelContent =
            streamedCandidateContents.length === 1
              ? streamedCandidateContents[0]
              : streamedCandidateContents.length > 1
                ? {
                    ...streamedCandidateContents[0],
                    role: streamedCandidateContents[0].role || 'model',
                    parts: streamedCandidateContents.flatMap((c: any) =>
                      Array.isArray(c.parts) ? c.parts : []
                    )
                  }
                : undefined;

          return {
            text: fullText,
            functionCalls: functionCalls.length > 0 ? functionCalls : undefined,
            usageMetadata,
            candidates: preservedModelContent ? [{ content: preservedModelContent }] : undefined
          };
        })();

        return await Promise.race([apiCallPromise, timeoutPromise]);
      } finally {
        if (timeoutTimer) clearTimeout(timeoutTimer);
      }
    };

    const tAiCallStart = Date.now();
    const executionResult = await executeWithGeminiModelFallback({
      modelsChain: GEMINI_MODELS_FALLBACK_CHAIN,
      callModel: callGeminiWithTimeout,
      cooldowns: modelFailureCooldowns,
      attemptsRecord,
      primaryTimeoutMs: isQuickChat ? 7000 : 12000,
      fallbackTimeoutMs: 7000
    });
    const totalAttempts = executionResult ? executionResult.totalAttempts : attemptsRecord.length;

    // Si tous les modèles échouent (ou 429 quota épuisé) -> Message de repli honnête + action locale si applicable
    if (!executionResult) {
      console.warn(`[Copilot Resilience] Tous les modèles Gemini (${GEMINI_MODELS_FALLBACK_CHAIN.join(', ')}) ont échoué ou sont en pause quota. Message de repli honnête.`);
      const tAiCall = Date.now() - tAiCallStart;
      const tTotal = Date.now() - reqStartTime;
      const timings = {
        tAuth,
        tFirestoreReads,
        tContextBuild,
        tAiCall,
        tWrite: 0,
        attempts: attemptsRecord,
        tSecondTurn: 0,
        tTotal
      };

      // Si l'utilisateur avait une intention d'action, tenter d'inférer l'action locale (Règle 4)
      let fallbackClientActions: ValidatedCopilotAppAction[] = [];
      if (userHasActionIntent) {
        const inferred = inferActionFromPrompt(prompt);
        if (inferred) {
          const validated = normalizeAndValidateGeminiToolCall(
            inferred,
            prompt,
            (mId: string) => isModuleOperationalForUser(mId),
            allowClientActions
          );
          if (validated.valid) {
            fallbackClientActions.push(validated.data);
          }
        }
      }

      // Secours externe (Groq, Cerebras... puis Claude/OpenAI en dernier). Inactif sans clés d'environnement.
      if (fallbackClientActions.length === 0) {
        try {
          const ext = await runExternalFallback({
            env: process.env,
            system: systemInstruction,
            prompt: promptWithContext,
            maxTokens: isComplexDiagnostic ? 1000 : 600,
            attemptsRecord,
            state: externalFallbackState
          });
          if (ext) {
            const tAiCallExt = Date.now() - tAiCallStart;
            const modelUsedExt = `external:${ext.providerId}`;
            if (adminDb) {
              adminDb.collection("raphael_logs").add({
                userId: verifiedUserId,
                guestId: verifiedUserId === 'guest' ? guestId : null,
                sessionId,
                userName,
                expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000),
                userMessage: sanitizeSensitiveData(prompt),
                raphaelResponse: sanitizeSensitiveData(ext.text),
                timestamp: new Date().toISOString(),
                selectedCity: userCity,
                contextPayload: { city: userCity, gpsPosition: sanitizeGpsForLog(userLocation), timestamp: new Date().toISOString() },
                smartActionsTriggered: [],
                modelUsed: modelUsedExt,
                fallbackUsed: true,
                totalAttempts: attemptsRecord.length,
                timings: { ...timings, tAiCall: tAiCallExt },
                flagged: false,
                source: 'external_fallback'
              }).catch(() => {});
            }
            res.status(200).json({
              success: true,
              text: ext.text,
              actions: [],
              allowClientActions: true,
              useLocalEngine: false,
              modelUsed: modelUsedExt,
              fallbackUsed: true,
              tokenUsage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
              timings: { ...timings, tAiCall: tAiCallExt }
            });
            return;
          }
        } catch (extErr) {
          console.warn('[Raphaël] Secours externe indisponible :', (extErr as any)?.message || extErr);
        }
      }

      // Diagnostic visible UNIQUEMENT par le Fondateur : indique pourquoi chaque modèle a échoué (429 quota, 404, timeout...)
      const founderDiagnostic = isUserFounder && attemptsRecord.length > 0
        ? `\n\n[Diagnostic Fondateur] ${attemptsRecord.map(a => `${a.model} → ${a.result} (${a.durationMs} ms)`).join(' | ')}`
        : '';
      const fallbackText = fallbackClientActions.length > 0
        ? buildLocalActionConfirmationText(fallbackClientActions)
        : "Je n'ai pas pu répondre, réessaie dans un instant." + founderDiagnostic;

      if (adminDb) {
        adminDb.collection("raphael_logs").add({
          userId: verifiedUserId,
          guestId: verifiedUserId === 'guest' ? guestId : null,
          sessionId,
          userName,
          expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000),
          userMessage: sanitizeSensitiveData(prompt),
          raphaelResponse: sanitizeSensitiveData(fallbackText),
          timestamp: new Date().toISOString(),
          selectedCity: userCity,
          contextPayload: {
            city: userCity,
            gpsPosition: sanitizeGpsForLog(userLocation),
            timestamp: new Date().toISOString()
          },
          smartActionsTriggered: [],
          modelUsed: "fallback_timeout",
          fallbackUsed: true,
          totalAttempts,
          timings,
          flagged: false,
          source: 'fallback'
        }).catch(() => {});
      }

      res.status(200).json({
        success: true,
        text: fallbackText,
        actions: fallbackClientActions,
        allowClientActions: true,
        useLocalEngine: fallbackClientActions.length > 0,
        modelUsed: "fallback_timeout",
        fallbackUsed: true,
        tokenUsage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
        timings
      });
      return;
    }

    const { response, modelUsed, fallbackUsed } = executionResult;
    let responseText = response.text || "";
    const tokenUsage = response.usageMetadata
      ? {
          promptTokenCount: response.usageMetadata.promptTokenCount || 0,
          candidatesTokenCount: response.usageMetadata.candidatesTokenCount || 0,
          totalTokenCount: response.usageMetadata.totalTokenCount || 0
        }
      : { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 };

    // Exécution et résolution des Function Calls
    let validatedClientActions: ValidatedCopilotAppAction[] = [];
    let triggeredSentinelArgs: any = null;
    const functionCalls = response.functionCalls;
    if (functionCalls && functionCalls.length > 0) {
      const functionResponses: any[] = [];

      for (const fc of functionCalls) {
        let toolOutput: any = null;
        if (fc.name === "performAppAction") {
          const validated = normalizeAndValidateGeminiToolCall(
            fc.args as any,
            prompt,
            (mId: string) => isModuleOperationalForUser(mId),
            allowClientActions
          );
          if (validated.valid) {
            validatedClientActions.push(validated.data);
            toolOutput = {
              success: true,
              actionId: validated.data.id,
              requiredModule: validated.data.requiredModule,
              message: `Action ${validated.data.id} validée côté serveur (à exécuter côté client).`
            };
          } else {
            const errStr = 'error' in validated ? String(validated.error) : 'Action refusée.';
            toolOutput = {
              success: false,
              error: errStr,
              message: errStr
            };
          }
        } else if (fc.name === "getCurrentWeather") {
          const ville = fc.args?.ville || userCity || "Abidjan";
          const lat = userLocation?.latitude || userLocation?.lat;
          const lon = userLocation?.longitude || userLocation?.lng || userLocation?.lon;
          toolOutput = await fetchCurrentWeather(ville, lat, lon);
        } else if (fc.name === "triggerNearestSentinelAlert" && fc.args) {
          const userId = verifiedUserId === 'guest' ? (guestId || 'guest') : verifiedUserId;
          
          // Déterminer s'il s'agit d'une simulation ou d'un test :
          // - Si userId ou userName contient 'test' ou 'demo'
          // - Ou si l'utilisateur n'est pas un citoyen connecté / pas de vraie session utilisateur (userId est 'anonymous' ou 'guest_user')
          // - Ou si le payload contient explicitement un drapeau isTest ou isSimulation
          // Sécurité : un invité non connecté ne peut JAMAIS déclencher une vraie alerte Sentinelle (toujours simulation).
          const isTestAlert = verifiedUserId === 'guest' ||
                              userId.toLowerCase().includes('test') || 
                              userId.toLowerCase().includes('demo') || 
                              userName.toLowerCase().includes('test') || 
                              userName.toLowerCase().includes('demo') ||
                              userId === 'anonymous' ||
                              userId === 'guest' ||
                              userId === 'guest_user' ||
                              req.body.isTest === true || req.body.isTest === 'true' ||
                              req.body.isSimulation === true || req.body.isSimulation === 'true' ||
                              req.body.simulation === true || req.body.simulation === 'true';

          if (isTestAlert) {
            console.log(`[Copilot Tools API] triggerNearestSentinelAlert interceptée en mode simulation. N'envoie rien.`);
            toolOutput = {
              status: "SIMULATION",
              message: "[simulation] alerte non envoyée",
              response: "[simulation] alerte non envoyée",
              isSimulation: true,
              isTestAlert: true
            };
          } else {
            const incidentType = fc.args?.incidentType || 'urgence';
            const district = fc.args?.district || req.body?.userLocation?.district || '';

            const rateResult = checkSentinelDispatchLimit(userId, incidentType, district);

            if (!rateResult.allowed && rateResult.isDuplicate) {
              console.warn(`[Sentinel Dispatch Anti-Abus] Doublon d'alerte détecté pour ${userId} sur ${incidentType} à ${district}`);
              toolOutput = {
                status: "DUPLICATE_ALERT_ACTIVE",
                message: "Une alerte identique pour le même type d'incident dans ce secteur a déjà été transmise récemment. Les Sentinelles restent mobilisées.",
                isDuplicate: true
              };
            } else {
              triggeredSentinelArgs = {
                ...fc.args,
                isTestAlert: false,
                humanVerified: false,
                verifiedByHuman: false,
                status: 'ACTIVE_DISPATCH',
                dispatchedAt: new Date().toISOString()
              };
              if (adminDb) {
                adminDb.collection("sentinel_dispatches").add({
                  userId,
                  incidentType,
                  description: triggeredSentinelArgs.description || '',
                  urgencyLevel: triggeredSentinelArgs.urgencyLevel || 'critique',
                  isTestAlert: false,
                  humanVerified: false,
                  status: 'ACTIVE_DISPATCH',
                  createdAt: new Date().toISOString()
                }).catch(() => {});
              }
              console.log(`[Copilot Tools API] triggerNearestSentinelAlert executed:`, triggeredSentinelArgs);
              toolOutput = {
                status: "ACTIVE_DISPATCH",
                message: `Alerte transmise immédiatement aux Sentinelles du secteur. Suivi de vérification humaine activé (humanVerified: false).`,
                isTestAlert: false,
                humanVerified: false,
                level: triggeredSentinelArgs.urgencyLevel || 'critique'
              };
            }
          }
        } else if (fc.name === "getNeighborhoodStatus") {
          const dName = (fc.args?.districtName || '').toLowerCase().trim();
          const matches = (territorialContext?.activeIncidents || []).filter((i: any) => 
            (i.district || '').toLowerCase().includes(dName) || (i.address || '').toLowerCase().includes(dName)
          );
          if (matches.length > 0) {
            toolOutput = {
              district: fc.args?.districtName,
              status: "INCIDENTS_ACTIFS",
              incidentCount: matches.length,
              incidents: matches
            };
          } else {
            toolOutput = {
              district: fc.args?.districtName,
              status: "NO_VERIFIABLE_DATA",
              message: `Je n'ai pas de donnée vérifiable sur ce secteur actuellement.`
            };
          }
        } else if (fc.name === "checkRumor") {
          const rumor = (fc.args?.rumorText || '').toLowerCase().trim();
          const district = (fc.args?.district || '').toLowerCase().trim();
          
          const incidentsSnap = await adminDb.collection("incidents")
              .where("status", "!=", "RESOLVED")
              .get();

          const now = new Date();
          const threeDaysAgo = new Date(now.getTime() - 72 * 60 * 60 * 1000);

          const activeIncidents: any[] = [];
          incidentsSnap.forEach(doc => {
              const data = doc.data();
              const createdAt = new Date(data.createdAt);
              if (createdAt >= threeDaysAgo) {
                  if (!isIncidentExpired({ ...data, id: doc.id } as any)) {
                      if (!district || (data.district || '').toLowerCase().includes(district) || (data.address || '').toLowerCase().includes(district)) {
                          activeIncidents.push(data);
                      }
                  }
              }
          });

          const incidentsCorrespondants = activeIncidents.filter(i => {
              const desc = (i.description || '').toLowerCase();
              return rumor.split(' ').some(word => word.length > 3 && desc.includes(word));
          });

          const verdict = incidentsCorrespondants.length > 0 ? 'CONFIRME' : 'NON_CONFIRME';

          toolOutput = {
              verdict,
              incidentsCorrespondants: incidentsCorrespondants.map(i => ({
                  type: i.incidentType,
                  zone: i.district,
                  ageHeures: Math.round((now.getTime() - new Date(i.createdAt).getTime()) / (1000 * 60 * 60)),
                  confirmations: i.confirmationsCount || 0
              })),
              nbIncidentsAnalyses: activeIncidents.length
          };
        } else if (fc.name === "startWalkSession") {
          const destination = (fc.args?.destination || 'Inconnue').trim();
          const etaMinutes = Number(fc.args?.etaMinutes || 30);
          const sessionData = {
            userId: verifiedUserId,
            destination,
            etaMinutes,
            startTime: new Date().toISOString(),
            status: 'ACTIVE'
          };
          if (adminDb) {
            await adminDb.collection("walkSessions").add(sessionData);
          }
          toolOutput = {
            success: true,
            message: `Session de marche démarrée vers ${destination} (ETA ${etaMinutes} min). Le suivi est actif.`,
            ...sessionData
          };
        } else if (fc.name === "getTimeRiskProfile") {
          const district = (fc.args?.district || userCity || '').toLowerCase().trim();
          const hourOfDay = Number(fc.args?.hourOfDay ?? new Date().getHours());
          const riskCutoffIso = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString();
          const incidentsSnap = adminDb ? await adminDb.collection("incidents").where("createdAt", ">=", riskCutoffIso).limit(2000).get() : { forEach: () => {} };
          let districtIncidents = 0;
          incidentsSnap.forEach((doc: any) => {
            const data = doc.data();
            if (!district || (data.district || '').toLowerCase().includes(district)) {
              districtIncidents++;
            }
          });
          toolOutput = {
            district: district || userCity,
            hourOfDay,
            riskLevel: districtIncidents > 5 ? 'MODERE' : 'FAIBLE',
            totalIncidentsAnalyzed: districtIncidents,
            descriptiveNote: "Statistiques descriptives basées sur l'historique AfriSOS. La vigilance reste de mise la nuit."
          };
        } else if (fc.name === "getProviderHistory") {
          const providerId = (fc.args?.providerId || '').trim();
          const serviceType = (fc.args?.serviceType || '').trim();

          const reqsSnap = adminDb ? await adminDb.collection("serviceRequests")
            .where("status", "==", "COMPLETED")
            .limit(50)
            .get() : { forEach: () => {} };

          let completedCount = 0;
          let totalRating = 0;
          let ratingCount = 0;
          const prices: number[] = [];

          reqsSnap.forEach((doc: any) => {
            const data = doc.data();
            if (providerId && data.providerId !== providerId) return;
            if (serviceType && data.serviceType !== serviceType) return;
            completedCount++;
            if (typeof data.rating === 'number') {
              totalRating += data.rating;
              ratingCount++;
            }
            if (typeof data.price === 'number') {
              prices.push(data.price);
            }
          });

          prices.sort((a, b) => a - b);
          const medianPrice = prices.length > 0 ? prices[Math.floor(prices.length / 2)] : 0;
          const averageRating = ratingCount > 0 ? Number((totalRating / ratingCount).toFixed(1)) : 4.5;

          toolOutput = {
            status: "SUCCESS",
            providerId: providerId || "GLOBAL",
            completedMissions: completedCount,
            averageRating,
            medianPriceXof: medianPrice || 2000,
            message: "Historique et statistiques de prestations consultés avec succès (anonymisé)."
          };
        } else if (fc.name === "saveRideRecord") {
          const plate = (fc.args?.plate || '').trim();
          const vehicleType = (fc.args?.vehicleType || '').trim();
          const position = (fc.args?.position || userLocation || 'Abidjan').trim();

          if (!plate || !vehicleType) {
            toolOutput = { success: false, error: "MISSING_FIELDS", message: "La plaque d'immatriculation et le type de véhicule sont requis." };
          } else {
            const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
            const recordData = {
              userId: verifiedUserId,
              userEmail: authUser?.email || '',
              plate,
              vehicleType,
              position,
              createdAt: new Date().toISOString(),
              expiresAt
            };
            let recordId = "mock_ride_record_id";
            if (adminDb) {
              const docRef = await adminDb.collection("rideRecords").add(recordData);
              recordId = docRef.id;
            }
            toolOutput = {
              success: true,
              recordId,
              plate,
              vehicleType,
              message: "Course enregistrée avec succès dans le registre sécurisé (conservation 30 jours)."
            };
          }

        } else if (fc.name === "checkScamSignal") {
          const type = String(fc.args?.type || 'AUTRE').trim().toUpperCase();
          const valeur = String(fc.args?.valeur || '').trim();
          let nbSignalements = 0;
          let nbEnAttente = 0;
          let categories: string[] = [];
          let premiereDate: string | null = null;
          let derniereDate: string | null = null;

          if (valeur) {
            try {
              const found = await lookupScamCommunity([{ type, value: valeur }]);
              nbSignalements = found.validated;
              nbEnAttente = found.pending;
              categories = found.categories;
              premiereDate = found.firstDate;
              derniereDate = found.lastDate;
            } catch (lookupErr: any) {
              console.error("[checkScamSignal]", lookupErr?.message || lookupErr);
            }
          }
          const local = analyzeScamInput(valeur);

          let message = "";
          if (nbSignalements > 0) {
            message = `Signalé ${nbSignalements} fois par la communauté (validé).`;
          } else if (nbEnAttente > 0) {
            message = `Signalé ${nbEnAttente} fois par des citoyens, pas encore validé par AfriSOS.`;
          } else {
            message = `Aucun signalement connu pour cette valeur, ça ne garantit pas que c'est fiable.`;
          }

          toolOutput = {
            success: true,
            nbSignalements,
            nbEnAttente,
            categories,
            premiereDate,
            derniereDate,
            signauxDetectes: local.signals.map(sg => sg.label),
            niveauMoteur: local.level,
            message
          };

        } else if (fc.name === "analyzeSuspiciousMessage") {
          const analysis = analyzeScamInput(String(fc.args?.messageText || ''));
          const verdict = analysis.level === 'DANGER' ? 'danger' : analysis.level === 'SUSPECT' ? 'suspect' : 'aucun signal détecté';
          toolOutput = {
            success: true,
            verdict,
            score: analysis.score,
            signauxDetectes: analysis.signals.map(sg => sg.label),
            conseils: analysis.advice,
            conseil: "Conseil de sécurité : ne partagez jamais votre code PIN ou code de validation Mobile Money. Passez toujours par le service client officiel de l'opérateur.",
            avertissementConfidentialite: "Le texte analysé n'est conservé ni en base ni dans les logs."
          };

        } else if (fc.name === "getFloodRisk") {
          const district = (fc.args?.district || '').trim().toLowerCase();
          let activeFloodIncidents: any[] = [];
          if (adminDb) {
            const floodCutoffIso = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
            const snap = await adminDb.collection("incidents").where("createdAt", ">=", floodCutoffIso).limit(1000).get();
            const now = Date.now();
            snap.forEach(d => {
              const data = d.data();
              const type = (data.type || data.category || '').toLowerCase();
              const isFloodOrLandslide = type.includes('inondation') || type.includes('flood') || type.includes('eboulement') || type.includes('landslide');
              const expiresAtTime = data.expiresAt ? new Date(data.expiresAt).getTime() : (now + 86400000);
              if (isFloodOrLandslide && expiresAtTime > now) {
                if (!district || (data.district || data.communeId || '').toLowerCase().includes(district)) {
                  activeFloodIncidents.push({ id: d.id, ...data });
                }
              }
            });
          }
          toolOutput = {
            success: true,
            district: district || 'Tous districts',
            activeIncidentsCount: activeFloodIncidents.length,
            incidents: activeFloodIncidents,
            message: activeFloodIncidents.length > 0 ? `${activeFloodIncidents.length} risque(s) d'inondation ou d'éboulement actif(s).` : "Aucun risque d'inondation ou d'éboulement actif signalé."
          };

        } else if (fc.name === "getZoneHeat") {
          // Carte de chaleur : comptage anonyme des signalements des 30 derniers jours par quartier (aucune donnée personnelle)
          const zoneCounts: Record<string, number> = {};
          let totalZoneIncidents = 0;
          if (adminDb) {
            const zoneCutoffIso = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
            const zoneSnap = await adminDb.collection("incidents").where("createdAt", ">=", zoneCutoffIso).limit(1500).get();
            const cityFilter = String(fc.args?.city || '').trim().toLowerCase();
            zoneSnap.forEach(d => {
              const data = d.data();
              const zone = String(data.district || data.communeId || data.city || '').trim();
              if (!zone) return;
              if (cityFilter && !String(data.city || data.cityId || zone).toLowerCase().includes(cityFilter)) return;
              zoneCounts[zone] = (zoneCounts[zone] || 0) + 1;
              totalZoneIncidents++;
            });
          }
          const hotZones = Object.entries(zoneCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([zone, count]) => ({ zone, signalements: count, niveau: count >= 10 ? 'vigilance renforcée' : count >= 4 ? 'à surveiller' : 'calme' }));
          toolOutput = {
            success: true,
            periodeJours: 30,
            totalSignalements: totalZoneIncidents,
            zones: hotZones,
            message: hotZones.length > 0
              ? "Zones classées d'après les signalements citoyens des 30 derniers jours (indicatif, pas une certitude)."
              : "Aucun signalement récent classé par quartier : pas assez de données pour une carte de chaleur."
          };

        } else if (fc.name === "getOutageStatus") {
          const district = (fc.args?.district || '').trim().toLowerCase();
          let count = 0;
          const reports: any[] = [];
          if (adminDb) {
            const now = Date.now();
            const threeHoursAgo = now - 3 * 3600 * 1000;
            const snap = await adminDb.collection("outageReports").where("createdAt", ">=", new Date(threeHoursAgo).toISOString()).limit(1000).get();
            snap.forEach(d => {
              const data = d.data();
              const createdAtTime = data.createdAt ? new Date(data.createdAt).getTime() : 0;
              if (createdAtTime >= threeHoursAgo) {
                if (!district || (data.district || data.communeId || '').toLowerCase().includes(district)) {
                  count++;
                  reports.push({ id: d.id, ...data });
                }
              }
            });
          }
          const probableOutage = count >= 3;
          toolOutput = {
            success: true,
            district: district || 'Tous districts',
            reportsLast3Hours: count,
            probableOutage,
            message: probableOutage ? `Coupure probable détectée (${count} signalements distincts dans les 3 dernières heures).` : `Situation normale ou signalements insuffisants (${count} signalement(s) dans les 3 dernières heures).`
          };

        } else if (fc.name === "estimateCeremonyBudget") {
          const type = (fc.args?.type || '').toLowerCase().trim();
          const region = (fc.args?.region || '').toLowerCase().trim();
          let budgetData: any = null;
          let sourceDate = new Date().toISOString();
          let source = "Observatoire des cérémonies locales AfriSOS";

          if (adminDb) {
            try {
              const snap = await adminDb.collection("referenceData").doc("ceremonyBudgets").get();
              if (snap.exists) {
                const docData = snap.data();
                if (docData?.data && typeof docData.data === 'object') {
                  budgetData = docData.data[type] || docData.data.default;
                  if (docData.updatedAt) sourceDate = docData.updatedAt;
                  if (docData.source) source = docData.source;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/ceremonyBudgets:", err);
            }
          }

          if (!budgetData) {
            const defaultBudgets: Record<string, { min: number; max: number; note: string }> = {
              mariage: { min: 1500000, max: 4500000, note: "Cérémonie civile, religieuse et réception moyenne" },
              dot: { min: 500000, max: 2000000, note: "Dot coutumière indicative" },
              bapteme: { min: 200000, max: 700000, note: "Cérémonie et collation familiale" },
              funerailles: { min: 1000000, max: 3500000, note: "Obsèques, veillée et logistique" },
              anniversaire: { min: 100000, max: 500000, note: "Célébration festive" }
            };
            budgetData = defaultBudgets[type] || { min: 300000, max: 1500000, note: "Estimation générale indicative" };
          }

          const minFormatted = (budgetData.min || 0).toLocaleString('fr-FR');
          const maxFormatted = (budgetData.max || 0).toLocaleString('fr-FR');
          const dateStr = new Date(sourceDate).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

          toolOutput = {
            success: true,
            type: type || 'cérémonie',
            region: region || "Abidjan / Général",
            fourchetteIndicative: `${minFormatted} à ${maxFormatted} FCFA`,
            min: budgetData.min,
            max: budgetData.max,
            currency: "FCFA",
            dateReference: dateStr,
            source,
            message: `Fourchette budgétaire indicative pour ${type || 'cette cérémonie'} : ${minFormatted} à ${maxFormatted} FCFA (constatée en ${dateStr}). Il s'agit d'une estimation indicative observée, et jamais d'un chiffre unique ou d'un tarif fixe.`
          };

        } else if (fc.name === "getVendorTrust") {
          const vendorName = (fc.args?.name || '').trim();
          let vendorRecord: any = null;

          if (adminDb && vendorName) {
            try {
              const snap = await adminDb.collection("vendorProfiles")
                .where("name", "==", vendorName)
                .limit(1)
                .get();

              if (!snap.empty) {
                vendorRecord = { id: snap.docs[0].id, ...snap.docs[0].data() };
              } else {
                const listSnap = await adminDb.collection("vendorProfiles").limit(50).get();
                const found = listSnap.docs.find(d => {
                  const dName = (d.data().name || '').toLowerCase().trim();
                  return dName.includes(vendorName.toLowerCase().trim()) || vendorName.toLowerCase().trim().includes(dName);
                });
                if (found) {
                  vendorRecord = { id: found.id, ...found.data() };
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture vendorProfiles:", err);
            }
          }

          if (vendorRecord) {
            toolOutput = {
              found: true,
              name: vendorRecord.name,
              category: vendorRecord.category || "Commerce",
              district: vendorRecord.district || "Non précisé",
              verifiedBadge: Boolean(vendorRecord.verifiedBadge),
              rating: typeof vendorRecord.rating === 'number' ? vendorRecord.rating : 4.5,
              ratingCount: typeof vendorRecord.ratingCount === 'number' ? vendorRecord.ratingCount : 0,
              status: vendorRecord.status || "ACTIVE",
              message: `Commerçant : ${vendorRecord.name}. Badge vérifié : ${vendorRecord.verifiedBadge ? 'OUI (Attribué par le fondateur)' : 'NON'}. Note moyenne : ${vendorRecord.rating || 'N/A'}/5 (${vendorRecord.ratingCount || 0} avis). Aucun avis textuel subjectif ni accusation diffusé.`
            };
          } else {
            toolOutput = {
              found: false,
              name: vendorName,
              message: `Le commerçant ou prestataire "${vendorName}" n'est pas répertorié dans les registres vérifiés du marché de confiance.`
            };
          }

        } else if (fc.name === "getMyProofs") {
          let proofs: any[] = [];
          if (adminDb && verifiedUserId && verifiedUserId !== 'guest') {
            try {
              const snap = await adminDb.collection("proofRecords")
                .where("userId", "==", verifiedUserId)
                .limit(20)
                .get();
              proofs = snap.docs.map(d => {
                const data = d.data();
                return {
                  id: d.id,
                  sha256: data.sha256,
                  timestamp: data.timestamp || data.createdAt,
                  description: data.description || '',
                  position: data.position || null,
                  fileType: data.fileType || null
                };
              });
              proofs.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture proofRecords:", err);
            }
          }

          toolOutput = {
            success: true,
            proofsCount: proofs.length,
            proofs,
            disclaimer: "Horodatage enregistré par AfriSOS.",
            message: proofs.length > 0
              ? `Tu as ${proofs.length} preuve(s) scellée(s). Raphaël rappelle qu'il s'agit d'un horodatage enregistré par AfriSOS, et jamais d'une preuve légalement certifiée ni d'un conseil juridique.`
              : "Aucune preuve horodatée enregistrée à ce jour dans ton registre personnel. Raphaël rappelle qu'il s'agit d'un horodatage enregistré par AfriSOS, et jamais d'une preuve légalement certifiée."
          };

        } else if (fc.name === "startSchoolTrip") {
          const memberId = (fc.args?.memberId || '').trim();
          const expectedArrival = (fc.args?.expectedArrival || '').trim();

          if (!isAuth || verifiedUserId === 'guest') {
            toolOutput = {
              success: false,
              error: "UNAUTHORIZED",
              message: "Authentification requise pour activer l'escorte école."
            };
          } else if (!memberId || !expectedArrival) {
            toolOutput = {
              success: false,
              error: "MISSING_PARAMS",
              message: "L'identifiant du membre et l'heure d'arrivée prévue sont requis."
            };
          } else {
            let isCircleOwner = false;
            let circleId: string | null = null;
            if (adminDb) {
              try {
                const snap = await adminDb.collection("familyCircles")
                  .where("ownerId", "==", verifiedUserId)
                  .get();

                if (!snap.empty) {
                  const matchingCircle = snap.docs.find(d => {
                    const data = d.data();
                    const memberIds = Array.isArray(data.memberIds) ? data.memberIds : [];
                    const members = Array.isArray(data.members) ? data.members : [];
                    return memberIds.includes(memberId) || members.some((m: any) => m.id === memberId || m.name === memberId);
                  });
                  if (matchingCircle) {
                    isCircleOwner = true;
                    circleId = matchingCircle.id;
                  }
                }
              } catch (err: any) {
                console.warn("[Copilot] Erreur vérification familyCircles:", err);
              }
            }

            if (!isCircleOwner) {
              toolOutput = {
                success: false,
                error: "FORBIDDEN",
                message: "Accès refusé : la réservation d'une escorte école est strictement réservée au propriétaire du Cercle Familial concerné."
              };
            } else {
              const now = Date.now();
              const expiresAt = new Date(now + 24 * 3600 * 1000).toISOString();
              const tripData = {
                userId: verifiedUserId,
                circleId,
                memberId,
                expectedArrival,
                status: "ACTIVE",
                createdAt: new Date(now).toISOString(),
                expiresAt
              };

              let tripId = `trip_${Date.now()}`;
              if (adminDb) {
                try {
                  const ref = await adminDb.collection("schoolTrips").add(tripData);
                  tripId = ref.id;
                } catch (err: any) {
                  console.error("[Copilot] Erreur enregistrement schoolTrips:", err);
                }
              }

              toolOutput = {
                success: true,
                tripId,
                memberId,
                expectedArrival,
                status: "ACTIVE",
                expiresAt,
                message: "Escorte école enregistrée avec succès dans le registre sécurisé (expiration 24h). Aucune position d'enfant n'est partagée hors du Cercle. Toute alerte ne sera déclenchée qu'après une relance préalable à l'adulte responsable."
              };
            }
          }

        } else if (fc.name === "buildIncidentReport") {
          const description = (fc.args?.description || '').trim();
          const proofIds: string[] = Array.isArray(fc.args?.proofIds) ? fc.args.proofIds : [];
          const nowStr = new Date().toISOString();
          const locationStr = userLocation ? `Coordonnées enregistrées` : (userCity || 'Abidjan');

          let attachedProofs: any[] = [];
          if (adminDb && proofIds.length > 0 && verifiedUserId && verifiedUserId !== 'guest') {
            try {
              for (const pid of proofIds.slice(0, 5)) {
                const pSnap = await adminDb.collection("proofRecords").doc(pid).get();
                if (pSnap.exists) {
                  const pData = pSnap.data();
                  if (pData?.userId === verifiedUserId) {
                    attachedProofs.push({
                      id: pid,
                      sha256: pData.sha256,
                      timestamp: pData.timestamp || pData.createdAt
                    });
                  }
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur récupération preuves constat:", err);
            }
          }

          toolOutput = {
            success: true,
            type: "CONSTAT_INCIDENT_STRUCTURE",
            dateConstat: nowStr,
            lieuDeclare: locationStr,
            factsSummary: description,
            preuvesAttachees: attachedProofs,
            disclaimer: "Constat factuel structuré selon les éléments fournis par le déclarant. AfriSOS ne qualifie aucune faute, tort ni responsabilité juridique et ne dispense aucun conseil juridique.",
            message: `Constat d'incident structuré généré. Date : ${new Date().toLocaleDateString('fr-FR')}. Lieu : ${locationStr}. ${attachedProofs.length} preuve(s) scellée(s) rattachée(s). Rappel absolu : ce document constitue un récit factuel structuré selon les éléments déclarés, sans aucune qualification juridique de faute ni de responsabilité.`
          };

        } else if (fc.name === "getProcedureSteps") {
          const procedure = (fc.args?.procedure || '').toLowerCase().trim();
          let procedureEntry: any = null;
          let updatedAtStr = new Date().toISOString();

          if (adminDb && procedure) {
            try {
              const snap = await adminDb.collection("referenceData").doc("adminProcedures").get();
              if (snap.exists) {
                const data = snap.data();
                if (data?.data && typeof data.data === 'object') {
                  procedureEntry = data.data[procedure];
                  if (!procedureEntry) {
                    const keys = Object.keys(data.data);
                    const matchingKey = keys.find(k => k.toLowerCase().includes(procedure) || procedure.includes(k.toLowerCase()));
                    if (matchingKey) {
                      procedureEntry = data.data[matchingKey];
                    }
                  }
                  if (data.updatedAt) updatedAtStr = data.updatedAt;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/adminProcedures:", err);
            }
          }

          if (procedureEntry) {
            const dateFr = new Date(updatedAtStr).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
            toolOutput = {
              success: true,
              procedure: procedureEntry.title || procedure,
              etapes: procedureEntry.steps || procedureEntry.etapes || [],
              piecesRequises: procedureEntry.documents || procedureEntry.pieces || [],
              dateMiseAJour: dateFr,
              mentionObligatoire: "Informations indicatives à confirmer auprès du service concerné.",
              message: `Démarche : ${procedureEntry.title || procedure} (mise à jour du ${dateFr}). Informations données à titre indicatif, à confirmer impérativement auprès du service ou de l'administration concernée.`
            };
          } else {
            toolOutput = {
              success: false,
              procedure,
              status: "NO_VERIFIED_DATA",
              message: "Pas d'information vérifiée disponible pour cette démarche administrative dans le registre de référence. Veuillez vous rapprocher de l'administration compétente."
            };
          }

        } else if (fc.name === "getPharmaciesGarde") {
          const commune = (fc.args?.commune || '').toLowerCase().trim();
          let pharmaciesList: any[] = [];
          let sourceDate = new Date().toISOString();

          if (adminDb && commune) {
            try {
              const snap = await adminDb.collection("referenceData").doc("pharmaciesGarde").get();
              if (snap.exists) {
                const data = snap.data();
                if (data?.data && typeof data.data === 'object') {
                  const communeData = data.data[commune];
                  if (Array.isArray(communeData)) {
                    pharmaciesList = communeData;
                  } else if (communeData?.pharmacies && Array.isArray(communeData.pharmacies)) {
                    pharmaciesList = communeData.pharmacies;
                  } else {
                    const keys = Object.keys(data.data);
                    const match = keys.find(k => k.toLowerCase().includes(commune) || commune.includes(k.toLowerCase()));
                    if (match && Array.isArray(data.data[match])) {
                      pharmaciesList = data.data[match];
                    }
                  }
                  if (data.updatedAt) sourceDate = data.updatedAt;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/pharmaciesGarde:", err);
            }
            // Annuaire de la Métropole : pharmacies de garde saisies par le Fondateur (source unique avec la page Explorer)
            try {
              const dsnap = await adminDb.collection("directoryEntries").where("cityId", "==", commune.replace(/[^a-z0-9_-]/g, "")).limit(200).get();
              const today = new Date().toISOString().slice(0, 10);
              for (const d of dsnap.docs) {
                const e: any = d.data();
                if (e.active === false || e.category !== "pharmacie" || e.onDuty !== true) continue;
                if (e.dutyUntil && e.dutyUntil < today) continue;
                if (pharmaciesList.some((p: any) => String(p?.nom || "").toLowerCase() === String(e.name || "").toLowerCase())) continue;
                pharmaciesList.push({ nom: e.name, adresse: e.address || "", telephone: e.phone || "" });
              }
            } catch { /* l'annuaire est un complément */ }
          }

          const dateFr = new Date(sourceDate).toLocaleDateString('fr-FR');
          if (pharmaciesList.length > 0) {
            toolOutput = {
              success: true,
              commune,
              dateGarde: dateFr,
              pharmacies: pharmaciesList,
              mentionMedicale: "Raphaël ne donne aucun conseil sur les médicaments ni posologie. En cas d'urgence médicale vitale, appelez le SAMU (185).",
              message: `${pharmaciesList.length} pharmacie(s) de garde trouvée(s) pour ${commune} (date : ${dateFr}). Raphaël rappelle qu'il ne fournit aucun conseil sur les médicaments ni prescription médicale.`
            };
          } else {
            toolOutput = {
              success: false,
              commune,
              dateGarde: dateFr,
              pharmacies: [],
              mentionMedicale: "Raphaël ne donne aucun conseil sur les médicaments ni posologie. En cas d'urgence médicale vitale, appelez le SAMU (185).",
              message: `Aucune pharmacie de garde vérifiée répertoriée pour la commune "${commune}" à la date du ${dateFr}. Veuillez vérifier auprès d'un centre de santé ou de l'Ordre national des pharmaciens.`
            };
          }

        } else if (fc.name === "getNeighborhoodStory") {
          const district = (fc.args?.district || '').toLowerCase().trim();
          let storyEntry: any = null;
          let sourceDate = new Date().toISOString();

          if (adminDb && district) {
            try {
              const snap = await adminDb.collection("referenceData").doc("griotStories").get();
              if (snap.exists) {
                const docData = snap.data();
                if (docData?.data && typeof docData.data === 'object') {
                  storyEntry = docData.data[district];
                  if (!storyEntry) {
                    const keys = Object.keys(docData.data);
                    const matchKey = keys.find(k => k.toLowerCase() === district || k.toLowerCase().includes(district) || district.includes(k.toLowerCase()));
                    if (matchKey) {
                      storyEntry = docData.data[matchKey];
                    }
                  }
                  if (docData.updatedAt) sourceDate = docData.updatedAt;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/griotStories:", err);
            }
          }

          if (storyEntry) {
            const storyText = typeof storyEntry === 'string' ? storyEntry : (storyEntry.story || storyEntry.content || storyEntry.text || '');
            const title = typeof storyEntry === 'object' && storyEntry.title ? storyEntry.title : district;
            toolOutput = {
              success: true,
              district,
              title,
              story: storyText,
              updatedAt: sourceDate,
              message: `Histoire vérifiée du quartier ${district} : ${storyText}`
            };
          } else {
            toolOutput = {
              success: false,
              district,
              status: "NO_VERIFIED_DATA",
              message: "pas encore d'histoire vérifiée"
            };
          }

        } else if (fc.name === "compareMobileMoneyFees") {
          const rawAmount = Number(fc.args?.amount);
          const amount = isNaN(rawAmount) ? 0 : rawAmount;
          const opType = (fc.args?.type || 'transfert').toLowerCase().trim();
          let feesDoc: any = null;
          let updatedAtStr: string | null = null;

          if (adminDb) {
            try {
              const snap = await adminDb.collection("referenceData").doc("mobileMoneyFees").get();
              if (snap.exists) {
                feesDoc = snap.data();
                if (feesDoc?.updatedAt) {
                  updatedAtStr = feesDoc.updatedAt;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/mobileMoneyFees:", err);
            }
          }

          const operators = ['Orange', 'MTN', 'Moov', 'Wave'];
          const feesData = feesDoc?.data || feesDoc?.operators || feesDoc;

          const calculateOperatorFee = (opKey: string, opConfig: any): number | null => {
            if (!opConfig) return null;
            if (typeof opConfig === 'number') return opConfig;

            let cfg = opConfig[opType] ?? opConfig[opType.includes('retrait') ? 'retrait' : opType.includes('depot') ? 'depot' : 'transfert'] ?? opConfig;
            if (typeof cfg === 'number') return cfg;
            if (!cfg) return null;

            if (Array.isArray(cfg.brackets || cfg.tiers || cfg.grille)) {
              const brackets = cfg.brackets || cfg.tiers || cfg.grille;
              const matched = brackets.find((b: any) => amount >= (b.min ?? 0) && amount <= (b.max ?? Infinity));
              if (matched) {
                if (typeof matched.fee === 'number') return matched.fee;
                if (typeof matched.fixed === 'number' && typeof matched.percentage === 'number') {
                  return Math.round(matched.fixed + (amount * matched.percentage / 100));
                }
                if (typeof matched.percentage === 'number') return Math.round(amount * matched.percentage / 100);
              }
            }

            if (typeof cfg.percentage === 'number' && typeof cfg.fixed === 'number') {
              return Math.round(cfg.fixed + (amount * cfg.percentage / 100));
            }
            if (typeof cfg.percentage === 'number') {
              return Math.round(amount * cfg.percentage / 100);
            }
            if (typeof cfg.fixed === 'number') {
              return Math.round(cfg.fixed);
            }
            if (typeof cfg.fee === 'number') {
              return cfg.fee;
            }
            return null;
          };

          const results: Array<{ operator: string; fee: number }> = [];

          if (feesData && typeof feesData === 'object') {
            for (const op of operators) {
              const opKey = Object.keys(feesData).find(k => k.toLowerCase() === op.toLowerCase());
              if (opKey) {
                const fee = calculateOperatorFee(opKey, feesData[opKey]);
                if (fee !== null) {
                  results.push({ operator: op, fee });
                }
              }
            }
          }

          if (results.length === 0) {
            toolOutput = {
              success: false,
              amount,
              type: opType,
              status: "NO_DATA",
              message: "pas assez de données"
            };
          } else {
            // Classe du moins cher au plus cher
            results.sort((a, b) => a.fee - b.fee);

            const now = Date.now();
            const dateUpdated = updatedAtStr ? new Date(updatedAtStr) : new Date();
            const daysDiff = (now - dateUpdated.getTime()) / (1000 * 60 * 60 * 24);
            const isOlderThan90Days = isNaN(daysDiff) || daysDiff > 90;
            const disclaimer90 = isOlderThan90Days ? "tarifs à vérifier auprès de l'opérateur" : null;

            const rankingText = results.map((r, i) => `${i + 1}. ${r.operator} : ${r.fee.toLocaleString('fr-FR')} FCFA`).join('\n');
            let messageText = `Comparatif des frais Mobile Money pour ${amount.toLocaleString('fr-FR')} FCFA (${opType}) du moins cher au plus cher (mis à jour le ${dateUpdated.toLocaleDateString('fr-FR')}) :\n${rankingText}`;
            if (disclaimer90) {
              messageText += `\n⚠️ ${disclaimer90}`;
            }

            toolOutput = {
              success: true,
              amount,
              type: opType,
              ranking: results,
              updatedAt: updatedAtStr || dateUpdated.toISOString(),
              daysSinceUpdate: Math.round(daysDiff),
              disclaimer: disclaimer90,
              message: messageText
            };
          }

        } else if (fc.name === "estimateTransportCost") {
          const fromLoc = (fc.args?.from || '').toLowerCase().trim();
          const toLoc = (fc.args?.to || '').toLowerCase().trim();
          let faresDoc: any = null;
          let updatedAtStr: string | null = null;

          if (adminDb && fromLoc && toLoc) {
            try {
              const snap = await adminDb.collection("referenceData").doc("transportFares").get();
              if (snap.exists) {
                faresDoc = snap.data();
                if (faresDoc?.updatedAt) {
                  updatedAtStr = faresDoc.updatedAt;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/transportFares:", err);
            }
          }

          let matchedFares: Record<string, { min: number; max: number; note?: string }> = {};

          if (faresDoc) {
            const routes = Array.isArray(faresDoc.routes) ? faresDoc.routes : (faresDoc.data?.routes || []);
            const foundRoute = routes.find((r: any) => {
              const rFrom = (r.from || r.depart || '').toLowerCase();
              const rTo = (r.to || r.destination || '').toLowerCase();
              return (rFrom.includes(fromLoc) || fromLoc.includes(rFrom)) && (rTo.includes(toLoc) || toLoc.includes(rTo));
            });

            if (foundRoute && foundRoute.fares) {
              matchedFares = foundRoute.fares;
            } else if (faresDoc.data && typeof faresDoc.data === 'object') {
              const directKey = `${fromLoc}_${toLoc}`;
              const foundKey = Object.keys(faresDoc.data).find(k => {
                const lk = k.toLowerCase();
                return lk.includes(directKey) || (lk.includes(fromLoc) && lk.includes(toLoc));
              });
              if (foundKey && faresDoc.data[foundKey]) {
                matchedFares = faresDoc.data[foundKey].fares || faresDoc.data[foundKey];
              }
            } else if (faresDoc.fares && typeof faresDoc.fares === 'object') {
              matchedFares = faresDoc.fares;
            }
          }

          const hasValidFares = Object.keys(matchedFares).length > 0;

          if (!hasValidFares) {
            toolOutput = {
              success: false,
              from: fromLoc,
              to: toLoc,
              status: "NO_DATA",
              message: "pas assez de données"
            };
          } else {
            const dateStr = updatedAtStr 
              ? new Date(updatedAtStr).toLocaleDateString('fr-FR') 
              : new Date().toLocaleDateString('fr-FR');

            const formattedModes = Object.entries(matchedFares).map(([mode, range]: [string, any]) => {
              const min = typeof range === 'number' ? range : (range.min ?? range.fourchetteMin ?? 0);
              const max = typeof range === 'number' ? range : (range.max ?? range.fourchetteMax ?? min);
              return {
                mode,
                fourchette: `${min.toLocaleString('fr-FR')} - ${max.toLocaleString('fr-FR')} FCFA`,
                min,
                max
              };
            });

            const summaryLines = formattedModes.map(m => `- ${m.mode} : ${m.fourchette}`).join('\n');

            toolOutput = {
              success: true,
              from: fromLoc,
              to: toLoc,
              date: dateStr,
              modes: formattedModes,
              message: `Tarifs indicatifs de transport (${fromLoc} ➔ ${toLoc}) au ${dateStr} :\n${summaryLines}`
            };
          }

        } else if (fc.name === "getIncidentsNearby") {
          toolOutput = {
            city: selectedCity?.name || 'Abidjan',
            activeIncidents: territorialContext?.activeIncidents || [],
            count: (territorialContext?.activeIncidents || []).length
          };
        } else if (fc.name === "getRiskIndex") {
          toolOutput = {
            riskScore: territorialContext?.riskScore ?? 15,
            riskLabel: territorialContext?.riskLabel ?? 'Faible',
            city: selectedCity?.name || 'Abidjan'
          };
        } else if (fc.name === "getActiveRoute") {
          toolOutput = {
            activeRoute: false,
            interruptedRoutes: territorialContext?.interruptedRoutes || 0,
            status: "Aucun trajet protégé perturbé"
          };
        }

        functionResponses.push({
          functionResponse: {
            name: fc.name,
            response: { output: toolOutput }
          }
        });
      }

      // POINT 3 : Si tous les appels d'outil du 1er tour sont des actions typées déjà validées, saute le 2e tour Gemini et utilise buildLocalActionConfirmationText
      const allCallsAreValidatedActions =
        functionCalls.length > 0 &&
        functionCalls.every((fc) => fc.name === "performAppAction") &&
        validatedClientActions.length === functionCalls.length;

      if (allCallsAreValidatedActions) {
        responseText = buildLocalActionConfirmationText(validatedClientActions);
        tSecondTurn = 0;
      } else {
        // Deuxième tour : Gemini synthétise la réponse finale avec candidates[0].content EXACTEMENT tel que reçu (y compris thoughtSignature)
        const secondTurnStart = Date.now();
        const synthesisResult = await synthesizeSecondTurnWithFallback({
          userContentPayload: contentPayload,
          firstTurnResponse: response,
          functionResponses,
          validatedClientActions,
          allowClientActions,
          initialText: responseText,
          callSecondTurn: async (secondTurnContents) => {
            return await ai.models.generateContent({
              model: modelUsed,
              contents: secondTurnContents,
              config: {
                systemInstruction,
                temperature: 0.2
              }
            });
          }
        });
        tSecondTurn = Date.now() - secondTurnStart;
        responseText = synthesisResult.text;

        if (!responseText && triggeredSentinelArgs) {
          responseText = `🚨 **URGENCE SÉCURITÉ SIGNALÉE (${(triggeredSentinelArgs.incidentType || 'Agression').toUpperCase()}) :**\n\n1. Mettez-vous immédiatement à l'abri dans un endroit sécurisé ou fréquenté.\n2. Ne tentez pas d'affronter directement une menace physique.\n3. **Le réseau de Sentinelles citoyennes à proximité a été alerté.**\n\n📞 **Numéros d'urgence officiels immédiats :**\n- **Police Secours :** 170 / 110\n- **Sapeurs-Pompiers (GSPM) :** 180\n- **SAMU :** 185`;
        } else if (!responseText && validatedClientActions.length > 0) {
          responseText = buildLocalActionConfirmationText(validatedClientActions);
        }
      }
    }

    // POINT 1 : Si aucun vrai functionCall n'a été reçu mais que hasActionIntent est vrai et que inferActionFromPrompt trouve une action valide
    if (validatedClientActions.length === 0 && userHasActionIntent) {
      const inferred = inferActionFromPrompt(prompt);
      if (inferred) {
        const validated = normalizeAndValidateGeminiToolCall(
          inferred,
          prompt,
          (mId: string) => isModuleOperationalForUser(mId),
          allowClientActions
        );
        if (validated.valid) {
          validatedClientActions.push(validated.data);
        }
      }
    }

    // POINT 1 : Ne jamais afficher de syntaxe d'outil à l'utilisateur : retire performAppAction(...), default_api:... ou appel écrit en texte
    responseText = stripCopilotToolSyntax(responseText);

    if (!responseText && validatedClientActions.length > 0) {
      responseText = buildLocalActionConfirmationText(validatedClientActions);
    }

    if (!responseText) {
      responseText = "Je suis à votre écoute. Comment puis-je vous aider aujourd'hui ?";
    }

    const smartActions: string[] = Array.isArray(req.body.smartActionsTriggered) ? [...req.body.smartActionsTriggered] : [];
    if (triggeredSentinelArgs) {
      smartActions.push("sentinel_dispatch");
    }

    const tTotal = Date.now() - reqStartTime;
    const timings = {
      tAuth,
      attempts: attemptsRecord,
      tSecondTurn,
      tTotal
    };

    // Write observability log to Firestore /raphael_logs before returning
    if (adminDb) {
      const logPayload = {
        userId: verifiedUserId,
        guestId: verifiedUserId === 'guest' ? guestId : null,
        sessionId,
        userName,
        expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000),
        userMessage: sanitizeSensitiveData(prompt),
        raphaelResponse: sanitizeSensitiveData(responseText),
        timestamp: new Date().toISOString(),
        selectedCity: userCity,
        contextPayload: {
          city: userCity,
          gpsPosition: sanitizeGpsForLog(userLocation),
          timestamp: new Date().toISOString()
        },
        smartActionsTriggered: smartActions,
        sentinelDispatchPayload: triggeredSentinelArgs || null,
        modelUsed,
        fallbackUsed,
        totalAttempts,
        timings,
        flagged: false,
        source: 'llm'
      };
      adminDb.collection("raphael_logs").add(logPayload).catch((logErr: any) => {
        console.warn("[Raphaël Logs] Non-blocking log write warning:", logErr?.message || logErr);
      });
    }

    // Écriture souveraine non-bloquante de l'échange dans users/{uid}/raphaelChat/main (exécutée après l'envoi de la réponse HTTP pour latence minimale)
    const userMessageId: string = `msg_u_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const assistantMessageId: string = `msg_a_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const tAiCall = Date.now() - tAiCallStart;
    const tWrite = 0; // Écriture Firestore asynchrone post-réponse (0ms bloquant)
    const tTotalBeforeSend = Date.now() - reqStartTime;

    res.json({
      success: true,
      text: responseText,
      reply: responseText,
      userMessageId,
      assistantMessageId,
      modelUsed,
      fallbackUsed,
      tokenUsage,
      isSecurityFact: isSecurityQuery,
      sourceType: isSecurityQuery ? (territorialContext?.activeIncidents?.length > 0 ? 'REAL_DATA' : 'SYSTEM_ANALYSIS') : null,
      confidenceLevel: isSecurityQuery ? (territorialContext?.activeIncidents?.length > 0 ? 'HIGH' : 'MODERATE') : null,
      smartActionsTriggered: smartActions,
      actions: validatedClientActions,
      clientActions: validatedClientActions,
      allowClientActions,
      sentinelDispatchTriggered: triggeredSentinelArgs,
      timings: {
        tAuth,
        tFirestoreReads,
        tContextBuild,
        tAiCall,
        tWrite,
        tTotal: tTotalBeforeSend
      }
    });

    if (isAuth && verifiedUserId !== 'guest' && adminDb) {
      setImmediate(async () => {
        try {
          const chatDocRef = adminDb.collection("users").doc(verifiedUserId).collection("raphaelChat").doc("main");
          const sanitizedUserText = sanitizeSensitiveData(prompt).slice(0, 4000);
          const sanitizedAssistantText = sanitizeSensitiveData(responseText).slice(0, 4000);
          const nowIso = new Date().toISOString();

          const newUserMsg = {
            id: userMessageId,
            sender: 'user',
            text: sanitizedUserText,
            timestamp: nowIso
          };

          const newAssistantMsg = {
            id: assistantMessageId,
            sender: 'assistant',
            text: sanitizedAssistantText,
            timestamp: nowIso
          };

          await adminDb.runTransaction(async (transaction) => {
            const docSnap = await transaction.get(chatDocRef);
            let currentMessages: Array<{ id: string; sender: string; text: string; timestamp: string }> = [];

            if (docSnap.exists) {
              const data = docSnap.data();
              if (Array.isArray(data?.messages)) {
                currentMessages = data.messages;
              }
            }

            const updatedMessages = [...currentMessages, newUserMsg, newAssistantMsg].slice(-100);

            transaction.set(chatDocRef, {
              messages: updatedMessages,
              updatedAt: nowIso
            }, { merge: true });
          });
        } catch (saveErr: any) {
          console.error("[Raphaël Chat Transaction Error]:", saveErr?.message || saveErr);
        }
      });
    }

    // Extraction Asynchrone de la Mémoire à Long Terme (Règle 5 : max 1/5min, pas sur commande action, pas pendant cooldown quota)
    // Exécutée après la réponse HTTP pour ne pas ralentir l'interaction du citoyen
    if (isAuth && verifiedUserId !== 'guest' && ai) {
      if (canExtractRaphaelMemory(verifiedUserId, prompt, modelFailureCooldowns)) {
        recordUserMemoryExtraction(verifiedUserId);
        setImmediate(() => {
          extractAndUpdateRaphaelMemory(verifiedUserId, prompt, responseText, userMemory, ai)
            .catch((memErr) => {
              console.warn("[Raphaël Memory Background Task Error]:", memErr?.message || memErr);
            });
        });
      } else {
        console.log(`[Raphaël Memory] Extraction passée pour ${verifiedUserId} (règle 5min / commande action / cooldown quota).`);
      }
    }
  } catch (error: any) {
    console.error("[Copilot API Error - Bascule gracieuse sur moteur local]:", error?.message || error);
    if (adminDb) {
      const isAuthErr = Boolean(authUser && authUser.uid);
      const verifiedUserIdErr = isAuthErr ? authUser!.uid : "guest";
      const guestIdErr = typeof req.body?.guestId === 'string' && req.body.guestId.trim() ? req.body.guestId.trim() : (isAuthErr ? null : `guest_${Date.now()}`);
      const sessionIdErr = typeof req.body?.sessionId === 'string' && req.body.sessionId.trim() ? req.body.sessionId.trim() : `sess_${Date.now()}`;
      const userNameErr = req.body?.userProfile?.firstName || req.body?.userProfile?.displayName || req.body?.userName || (isAuthErr ? 'Citoyen' : 'Invité');
      const sanitizeGpsForLog = (loc: any) => {
        if (!loc || typeof loc !== 'object') return null;
        if (typeof loc.lat === 'number' && typeof loc.lng === 'number') {
          return {
            lat: Math.round(loc.lat * 100) / 100,
            lng: Math.round(loc.lng * 100) / 100
          };
        }
        return null;
      };

      const tTotal = Date.now() - reqStartTime;
      const timings = {
        tAuth,
        attempts: attemptsRecord,
        tSecondTurn,
        tTotal
      };

      adminDb.collection("raphael_logs").add({
        userId: verifiedUserIdErr,
        guestId: verifiedUserIdErr === 'guest' ? guestIdErr : null,
        sessionId: sessionIdErr,
        userName: userNameErr,
        expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000),
        userMessage: sanitizeSensitiveData(req.body?.prompt || ''),
        raphaelResponse: sanitizeSensitiveData("Bascule gracieuse sur le moteur local AfriSOS suite à erreur non récupérée."),
        timestamp: new Date().toISOString(),
        selectedCity: req.body?.selectedCity?.name || (typeof req.body?.selectedCity === 'string' ? req.body?.selectedCity : 'Abidjan'),
        contextPayload: {
          city: req.body?.selectedCity?.name || (typeof req.body?.selectedCity === 'string' ? req.body?.selectedCity : 'Abidjan'),
          gpsPosition: sanitizeGpsForLog(req.body?.userLocation),
          timestamp: new Date().toISOString()
        },
        modelUsed: "local_deterministic",
        fallbackUsed: true,
        totalAttempts: attemptsRecord.length,
        timings,
        flagged: false,
        source: 'error_fallback'
      }).catch(() => {});
    }

    res.status(200).json({
      success: false,
      useLocalEngine: true,
      fallbackNotice: "Je suis très sollicité en ce moment, je réponds avec mes informations locales. Réessayez dans un instant.",
      modelUsed: "local_deterministic",
      fallbackUsed: true
    });
  }
});

}
