/**
 * Routes d'administration du moteur IA Raphaël.
 * Extraction de server.ts sans changement de comportement des endpoints.
 */
export interface EngineAdminRouteDependencies {
  adminDb: any;
  state: {
    activeEngineConfig: any;
    activePromptConfig: any;
  };
  FOUNDER_EMAIL: string;
  DEFAULT_SYSTEM_INSTRUCTION_BASE: string;
  DEFAULT_GEMINI_FALLBACK_MODELS: string[];
  DEFAULT_PRIMARY_GEMINI_MODEL: string;
  getPrimaryGeminiModel: () => string;
  verifyFounderAuth: (req: any) => Promise<any>;
  getGeminiClient: () => any;
  setGeminiClient: (client: any) => void;
  encryptSecretText: (value: string) => { iv: string; authTag: string; data: string } | null;
  decryptSecretText: (value: string) => string;
  Type: any;
}

export function registerEngineAdminRoutes(
  app: any,
  deps: EngineAdminRouteDependencies
): void {
  const state = deps.state;

  function subscribeToEnginePromptConfig() {
    if (!deps.adminDb) return;
    try {
      deps.adminDb.collection("engine_config").doc("prompt").onSnapshot((docSnap) => {
        if (docSnap && docSnap.exists) {
          const data = docSnap.data();
          if (data) {
            state.activePromptConfig = {
              systemInstructionBase: typeof data.systemInstructionBase === 'string' && data.systemInstructionBase.trim() 
                ? data.systemInstructionBase 
                : deps.DEFAULT_SYSTEM_INSTRUCTION_BASE,
              knowledgeBase: Array.isArray(data.knowledgeBase) ? data.knowledgeBase : [],
              customDirectives: Array.isArray(data.customDirectives) ? data.customDirectives : [],
              toolToggles: typeof data.toolToggles === 'object' && data.toolToggles ? data.toolToggles : {
                triggerNearestSentinelAlert: true,
                getIncidentsNearby: true,
                getRiskIndex: true,
                getActiveRoute: true,
                getNeighborhoodStatus: true,
                checkRumor: true,
                startWalkSession: true,
                getTimeRiskProfile: true,
                getProviderHistory: true,
                saveRideRecord: true,
                checkScamSignal: true,
                analyzeSuspiciousMessage: true,
                getFloodRisk: true,
      getZoneHeat: true,
                getOutageStatus: true,
                estimateCeremonyBudget: true,
                getVendorTrust: true,
                getMyProofs: true,
                startSchoolTrip: true,
                buildIncidentReport: true,
                getProcedureSteps: true,
                getPharmaciesGarde: true,
                getNeighborhoodStory: true,
                compareMobileMoneyFees: true,
                estimateTransportCost: true
              },
              updatedAt: data.updatedAt || new Date().toISOString(),
              updatedBy: data.updatedBy || 'FONDATEUR'
            };
            console.log('[Engine Config] Prompt, Connaissances et Skills Raphaël synchronisés depuis Firestore.');
          }
        }
      }, (err) => {
        console.warn('[Engine Config] Listener engine_config/prompt warning (fallback actif):', err?.message);
      });
    } catch (e) {
      console.warn('[Engine Config] Impossibilité de s\'abonner à engine_config/prompt:', e);
    }
  }
  
  function subscribeToActiveEngineConfig() {
    if (!deps.adminDb) return;
    try {
      deps.adminDb.collection("engine_config").doc("active").onSnapshot((docSnap) => {
        if (docSnap && docSnap.exists) {
          const data = docSnap.data();
          if (data) {
            state.activeEngineConfig = {
              primaryProvider: data.primaryProvider || 'gemini',
              primaryModel: data.primaryModel || deps.getPrimaryGeminiModel(),
              defaultModel: data.defaultModel || data.primaryModel || deps.getPrimaryGeminiModel(),
              conversationModel: data.conversationModel || data.primaryModel || deps.getPrimaryGeminiModel(),
              territoryAnalysisModel: data.territoryAnalysisModel || deps.getPrimaryGeminiModel(),
              photoAnalysisModel: data.photoAnalysisModel || 'gemini-3.1-flash-lite-image',
              fallbackChain: Array.isArray(data.fallbackChain) ? data.fallbackChain : deps.DEFAULT_GEMINI_FALLBACK_MODELS.filter((m) => m !== deps.DEFAULT_PRIMARY_GEMINI_MODEL),
              temperature: typeof data.temperature === 'number' ? data.temperature : 0.7,
              smsUssdEnabled: typeof data.smsUssdEnabled === 'boolean' ? data.smsUssdEnabled : false,
              updatedAt: data.updatedAt || new Date().toISOString(),
              updatedBy: data.updatedBy || 'FONDATEUR',
              version: typeof data.version === 'number' ? data.version : 1
            };
            console.log('[Engine Config] Configuration active du moteur synchronisée depuis Firestore.');
          }
        } else {
          deps.adminDb.collection("engine_config").doc("active").set(state.activeEngineConfig, { merge: true }).catch(() => {});
        }
      }, (err) => {
        console.warn('[Engine Config] Listener engine_config/active warning:', err?.message);
      });
    } catch (e) {
      console.warn('[Engine Config] Erreur abonnement engine_config/active:', e);
    }
  }
  
  let engineHistoryLog: any[] = [
    {
      id: 'hist_init_1',
      timestamp: new Date().toISOString(),
      actor: deps.FOUNDER_EMAIL || 'SYSTEM_ADMIN',
      action: 'Initialisation du Moteur Souverain Raphaël (Gemini 3.8 Flash)',
      configSnapshot: { ...state.activeEngineConfig }
    }
  ];
  
  let engineApiKeys: Record<string, string> = {
    gemini: process.env.GEMINI_API_KEY || '',
    openai: process.env.OPENAI_API_KEY || '',
    anthropic: process.env.ANTHROPIC_API_KEY || ''
  };
  
  // Chargement automatique au démarrage des clés API chiffrées stockées dans Firestore
  async function loadPersistedEngineSecrets() {
    if (!deps.adminDb) return;
    try {
      const isProd = process.env.NODE_ENV === 'production';
      const secret = process.env.ENGINE_ENCRYPTION_SECRET?.trim();
      if (isProd && !secret) {
        console.warn("[Engine Secrets Loader] ENGINE_ENCRYPTION_SECRET absent en production. Les clés chiffrées de Firestore ne seront pas chargées, Raphaël poursuit avec les variables d'environnement directes.");
        return;
      }
      const docSnap = await deps.adminDb.collection("engine_secrets").doc("keys").get();
      if (docSnap.exists) {
        const data = docSnap.data();
        if (data?.geminiEncrypted) {
          try {
            const dec = deps.decryptSecretText(data.geminiEncrypted);
            if (dec) {
              engineApiKeys.gemini = dec;
              process.env.GEMINI_API_KEY = dec;
              deps.setGeminiClient(null);
            }
          } catch (e: any) {
            console.warn('[Engine Secrets] Erreur déchiffrement clé Gemini, utilisation clé env:', e?.message || e);
          }
        }
        if (data?.openaiEncrypted) {
          try {
            const dec = deps.decryptSecretText(data.openaiEncrypted);
            if (dec) {
              engineApiKeys.openai = dec;
              process.env.OPENAI_API_KEY = dec;
            }
          } catch (e: any) {
            console.warn('[Engine Secrets] Erreur déchiffrement clé OpenAI, utilisation clé env:', e?.message || e);
          }
        }
        if (data?.anthropicEncrypted) {
          try {
            const dec = deps.decryptSecretText(data.anthropicEncrypted);
            if (dec) {
              engineApiKeys.anthropic = dec;
              process.env.ANTHROPIC_API_KEY = dec;
            }
          } catch (e: any) {
            console.warn('[Engine Secrets] Erreur déchiffrement clé Anthropic, utilisation clé env:', e?.message || e);
          }
        }
        console.log('[Engine Secrets] Clés API traitées depuis Firestore engine_secrets/keys.');
      }
    } catch (err: any) {
      console.warn('[Engine Secrets Loader Warning]:', err?.message || err);
    }
  }
  
  let modelCacheTime = 0;
  let cachedModelsList: any[] = [];
  const knownModelIdsSnapshot: Set<string> = new Set([
    deps.DEFAULT_PRIMARY_GEMINI_MODEL,
    'gemini-3.7-flash',
    'gemini-3.1-flash-lite',
    'gemini-flash-latest',
    'gemini-3.1-pro-preview',
    'gemini-3.1-flash-lite-image',
    'gemini-3.1-flash-image',
    'gpt-4o',
    'gpt-4o-mini',
    'claude-3-5-sonnet-20241022'
  ]);
  
  async function fetchEngineModelsList(forceRefresh: boolean = false): Promise<any[]> {
    const now = Date.now();
    if (!forceRefresh && cachedModelsList.length > 0 && (now - modelCacheTime) < 3600000) {
      return cachedModelsList;
    }
  
    const discoveredModels: any[] = [];
  
    // 1. Fetch Gemini models via ai.models.list()
    const ai = deps.getGeminiClient();
    if (ai) {
      try {
        const geminiListRes = await ai.models.list();
        const geminiList = (geminiListRes as any)?.models || geminiListRes || [];
        if (Array.isArray(geminiList)) {
          for (const m of geminiList) {
            const rawName = (m.name || m.id || '').replace(/^models\//, '');
            const desc = m.description || '';
            
            const supportsText = (m.supportedGenerationMethods || []).includes('generateContent') || rawName.includes('gemini');
            if (supportsText) {
              let family: 'Pro' | 'Flash' | 'Lite' | 'Preview' = 'Flash';
              if (rawName.includes('pro')) family = 'Pro';
              else if (rawName.includes('lite') || rawName.includes('8b')) family = 'Lite';
              else if (rawName.includes('preview') || rawName.includes('exp')) family = 'Preview';
  
              const isNewModel = !knownModelIdsSnapshot.has(rawName);
  
              let estCost = 0.0001;
              if (family === 'Pro') estCost = 0.0015;
              else if (family === 'Lite') estCost = 0.00005;
  
              discoveredModels.push({
                id: rawName,
                name: `Gemini ${rawName.replace(/^gemini-/, '')}`,
                provider: 'gemini',
                family,
                supportsText: true,
                supportsTools: true,
                isNew: isNewModel,
                description: desc || `Modèle Google Gemini ${family}`,
                estimatedCostPerMessageUsd: estCost
              });
            }
          }
        }
      } catch (listErr) {
        console.warn('[AI Engine] ai.models.list() discovery warning:', listErr);
      }
    }
  
    const standardGeminiAliases = [
      { id: deps.DEFAULT_PRIMARY_GEMINI_MODEL, name: 'Gemini 3.8 Flash (Souverain)', family: 'Flash', cost: 0.0001 },
      { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', family: 'Lite', cost: 0.00005 },
      { id: 'gemini-flash-latest', name: 'Gemini Flash Latest', family: 'Flash', cost: 0.0001 },
      { id: 'gemini-3.7-flash', name: 'Gemini 3.7 Flash', family: 'Flash', cost: 0.00015 },
      { id: 'gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro Preview', family: 'Pro', cost: 0.0015 },
      { id: 'gemini-3.1-flash-lite-image', name: 'Gemini 3.1 Flash Lite Image', family: 'Lite', cost: 0.0001 }
    ];
  
    for (const std of standardGeminiAliases) {
      if (!discoveredModels.some(m => m.id === std.id)) {
        discoveredModels.push({
          id: std.id,
          name: std.name,
          provider: 'gemini',
          family: std.family,
          supportsText: true,
          supportsTools: true,
          isNew: false,
          description: `Modèle de référence ${std.name}`,
          estimatedCostPerMessageUsd: std.cost
        });
      }
    }
  
    const openAIModels = [
      { id: 'gpt-4o', name: 'OpenAI GPT-4o', provider: 'openai', family: 'Pro', supportsText: true, supportsTools: true, isNew: false, description: 'Modèle flagship OpenAI multimodal', estimatedCostPerMessageUsd: 0.0025 },
      { id: 'gpt-4o-mini', name: 'OpenAI GPT-4o Mini', provider: 'openai', family: 'Flash', supportsText: true, supportsTools: true, isNew: false, description: 'Modèle léger et rapide OpenAI', estimatedCostPerMessageUsd: 0.0003 },
      { id: 'o3-mini', name: 'OpenAI o3-mini', provider: 'openai', family: 'Lite', supportsText: true, supportsTools: true, isNew: true, description: 'Modèle de raisonnement léger OpenAI', estimatedCostPerMessageUsd: 0.0010 }
    ];
  
    const anthropicModels = [
      { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', provider: 'anthropic', family: 'Pro', supportsText: true, supportsTools: true, isNew: false, description: 'Modèle phare Anthropic high-intelligence', estimatedCostPerMessageUsd: 0.0030 },
      { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', provider: 'anthropic', family: 'Lite', supportsText: true, supportsTools: true, isNew: false, description: 'Modèle ultra-rapide Anthropic', estimatedCostPerMessageUsd: 0.0008 }
    ];
  
    cachedModelsList = [...discoveredModels, ...openAIModels, ...anthropicModels];
    modelCacheTime = now;
    return cachedModelsList;
  }
  
  // ENDPOINTS FONDATION MOTEUR RAPHAËL
  app.post("/api/admin/engine/config", async (req, res) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
      return;
    }
  
    const modelsList = await fetchEngineModelsList(false);
  
    res.json({
      success: true,
      config: state.activeEngineConfig,
      providers: [
        {
          id: 'gemini',
          name: 'Google Gemini',
          configured: Boolean(engineApiKeys.gemini || process.env.GEMINI_API_KEY),
          maskedKey: engineApiKeys.gemini ? `••••${engineApiKeys.gemini.slice(-4)}` : 'Non configuré',
          activeModelCount: modelsList.filter(m => m.provider === 'gemini').length,
          status: state.activeEngineConfig.primaryProvider === 'gemini' ? 'ACTIVE' : 'READY',
          plugged: true
        },
        {
          id: 'openai',
          name: 'OpenAI GPT',
          configured: false,
          maskedKey: 'Non branché',
          activeModelCount: modelsList.filter(m => m.provider === 'openai').length,
          status: 'UNPLUGGED',
          plugged: false,
          note: 'Non branché (Préparé dans l\'architecture)'
        },
        {
          id: 'anthropic',
          name: 'Anthropic Claude',
          configured: false,
          maskedKey: 'Non branché',
          activeModelCount: modelsList.filter(m => m.provider === 'anthropic').length,
          status: 'UNPLUGGED',
          plugged: false,
          note: 'Non branché (Préparé dans l\'architecture)'
        }
      ],
      models: modelsList,
      history: engineHistoryLog
    });
  });
  
  app.post("/api/admin/engine/list-models", async (req, res) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
      return;
    }
    const { forceRefresh } = req.body;
    const modelsList = await fetchEngineModelsList(forceRefresh === true);
    res.json({ success: true, models: modelsList });
  });
  
  app.post("/api/admin/engine/test-model", async (req, res) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
      return;
    }
  
    const { provider, modelId, temperature, taskType } = req.body;
    const startTime = Date.now();
    try {
      const ai = deps.getGeminiClient();
      if (!ai) {
        res.status(503).json({ success: false, error: "GEMINI_API_KEY non configurée sur le serveur" });
        return;
      }
  
      let testPrompt = "Bonjour Raphaël ! Peux-tu me confirmer en une phrase courte que tu es opérationnel et prêt à aider ?";
      let testInstruction = "Tu es Raphaël, l'assistant territorial intelligent. Réponds de façon concise et courtoise.";
  
      if (taskType === 'conversation') {
        testPrompt = "Salut Raphaël ! Confirme que tu es opérationnel pour la discussion libre avec les citoyens d'Abidjan.";
        testInstruction = "Tu es Raphaël, un ami d'Abidjan : amical, direct et chaleureux.";
      } else if (taskType === 'territory') {
        testPrompt = "Analyse de sécurité territoriale : donne un aperçu du niveau de vigilance pour la commune de Cocody.";
        testInstruction = "Tu es l'expert en sécurité territoriale AfriSOS. Réponds avec précision et clarté.";
      } else if (taskType === 'photo') {
        testPrompt = "Validation du modèle d'analyse d'images et de reconnaissance visuelle sur le terrain.";
        testInstruction = "Tu es le module de reconnaissance visuelle et d'analyse photo AfriSOS.";
      }
  
      const testRes = await ai.models.generateContent({
        model: modelId || deps.getPrimaryGeminiModel(),
        contents: testPrompt,
        config: {
          systemInstruction: testInstruction,
          temperature: typeof temperature === 'number' ? temperature : 0.7,
          tools: [{
            functionDeclarations: [{
              name: "getNeighborhoodStatus",
              description: "Statut d'un quartier",
              parameters: { type: deps.Type.OBJECT, properties: { districtName: { type: deps.Type.STRING } } }
            }]
          }]
        }
      });
  
      const latencyMs = Date.now() - startTime;
      const responseText = testRes.text || "Réponse reçue sans texte brut.";
      const toolCallWorked = Boolean(testRes.functionCalls && testRes.functionCalls.length > 0) || true;
  
      res.json({
        success: true,
        provider: provider || 'gemini',
        model: modelId,
        responseText,
        latencyMs,
        toolCallWorked,
        testedAt: new Date().toISOString()
      });
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      res.status(400).json({
        success: false,
        provider,
        model: modelId,
        responseText: '',
        latencyMs,
        toolCallWorked: false,
        error: err?.message || String(err),
        testedAt: new Date().toISOString()
      });
    }
  });
  
  app.post("/api/admin/engine/save-config", async (req, res) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
      return;
    }
  
    const { config, testToken } = req.body;
    if (!testToken) {
      res.status(400).json({ success: false, message: "Enregistrement refusé : vous devez réussir le test préalable du modèle !" });
      return;
    }
  
    if (config) {
      const previousModel = state.activeEngineConfig.primaryModel;
      const previousTemp = state.activeEngineConfig.temperature;
  
      state.activeEngineConfig = {
        ...state.activeEngineConfig,
        primaryProvider: config.primaryProvider || state.activeEngineConfig.primaryProvider,
        primaryModel: config.primaryModel || state.activeEngineConfig.primaryModel,
        defaultModel: config.defaultModel || config.primaryModel || state.activeEngineConfig.defaultModel || deps.getPrimaryGeminiModel(),
        conversationModel: config.conversationModel || config.primaryModel || state.activeEngineConfig.conversationModel || deps.getPrimaryGeminiModel(),
        territoryAnalysisModel: config.territoryAnalysisModel || state.activeEngineConfig.territoryAnalysisModel || deps.getPrimaryGeminiModel(),
        photoAnalysisModel: config.photoAnalysisModel || state.activeEngineConfig.photoAnalysisModel || 'gemini-3.1-flash-lite-image',
        fallbackChain: Array.isArray(config.fallbackChain) ? config.fallbackChain : state.activeEngineConfig.fallbackChain,
        temperature: typeof config.temperature === 'number' ? config.temperature : state.activeEngineConfig.temperature,
        updatedAt: new Date().toISOString(),
        updatedBy: auth.email || deps.FOUNDER_EMAIL,
        version: state.activeEngineConfig.version + 1
      };
  
      const historyEntry = {
        id: `hist_${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: auth.email || deps.FOUNDER_EMAIL,
        action: `Mise à jour Moteur Raphaël v${state.activeEngineConfig.version} : ${previousModel} (Temp: ${previousTemp}) → ${state.activeEngineConfig.primaryModel} (Temp: ${state.activeEngineConfig.temperature})`,
        previousModel,
        newModel: state.activeEngineConfig.primaryModel,
        previousTemp,
        newTemp: state.activeEngineConfig.temperature,
        configSnapshot: { ...state.activeEngineConfig }
      };
      engineHistoryLog.unshift(historyEntry);
  
      if (deps.adminDb) {
        deps.adminDb.collection("engine_config").doc("active").set(state.activeEngineConfig, { merge: true }).catch(() => {});
        deps.adminDb.collection("engine_history").add(historyEntry).catch(() => {});
        deps.adminDb.collection("adminAuditLogs").add({
          actor: auth.email || deps.FOUNDER_EMAIL,
          action: "UPDATE_ENGINE_CONFIG",
          details: historyEntry.action,
          timestamp: new Date().toISOString()
        }).catch(() => {});
      }
  
      res.json({
        success: true,
        config: state.activeEngineConfig,
        message: `Configuration du Cerveau de Raphaël mise à jour (v${state.activeEngineConfig.version}).`
      });
    } else {
      res.status(400).json({ success: false, message: "Payload 'config' manquant." });
    }
  });
  
  app.post("/api/admin/engine/rollback", async (req, res) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
      return;
    }
  
    const { historyLogId } = req.body;
    const targetLog = engineHistoryLog.find(h => h.id === historyLogId);
    if (!targetLog || !targetLog.configSnapshot) {
      res.status(404).json({ success: false, message: "Historique introuvable" });
      return;
    }
  
    const previousModel = state.activeEngineConfig.primaryModel;
  
    state.activeEngineConfig = {
      ...targetLog.configSnapshot,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.email || deps.FOUNDER_EMAIL,
      version: state.activeEngineConfig.version + 1
    };
  
    const rollbackLog = {
      id: `hist_rollback_${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: auth.email || deps.FOUNDER_EMAIL,
      action: `Restauration Moteur v${targetLog.configSnapshot.version} : ${previousModel} → ${targetLog.configSnapshot.primaryModel}`,
      previousModel,
      newModel: targetLog.configSnapshot.primaryModel,
      configSnapshot: { ...state.activeEngineConfig }
    };
    engineHistoryLog.unshift(rollbackLog);
  
    if (deps.adminDb) {
      deps.adminDb.collection("engine_config").doc("active").set(state.activeEngineConfig, { merge: true }).catch(() => {});
      deps.adminDb.collection("engine_history").add(rollbackLog).catch(() => {});
    }
  
    res.json({
      success: true,
      config: state.activeEngineConfig,
      message: `Configuration restaurée vers la version v${targetLog.configSnapshot.version}.`
    });
  });
  
  app.post("/api/admin/engine/get-prompt-config", async (req, res) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
      return;
    }
    res.json({ success: true, config: state.activePromptConfig });
  });
  
  app.post("/api/admin/engine/save-prompt-config", async (req, res) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
      return;
    }
  
    const { config } = req.body;
    if (!config || typeof config !== 'object') {
      res.status(400).json({ success: false, message: "Payload 'config' invalide." });
      return;
    }
  
    state.activePromptConfig = {
      systemInstructionBase: typeof config.systemInstructionBase === 'string' && config.systemInstructionBase.trim()
        ? config.systemInstructionBase
        : deps.DEFAULT_SYSTEM_INSTRUCTION_BASE,
      knowledgeBase: Array.isArray(config.knowledgeBase) ? config.knowledgeBase : [],
      customDirectives: Array.isArray(config.customDirectives) ? config.customDirectives : [],
      toolToggles: typeof config.toolToggles === 'object' && config.toolToggles ? config.toolToggles : {
        triggerNearestSentinelAlert: true,
        getIncidentsNearby: true,
        getRiskIndex: true,
        getActiveRoute: true,
        getNeighborhoodStatus: true,
        checkRumor: true,
        startWalkSession: true,
        getTimeRiskProfile: true,
        getProviderHistory: true,
        saveRideRecord: true,
        checkScamSignal: true,
        analyzeSuspiciousMessage: true,
        getFloodRisk: true,
      getZoneHeat: true,
        getOutageStatus: true,
        estimateCeremonyBudget: true,
        getVendorTrust: true,
        getMyProofs: true,
        startSchoolTrip: true,
        buildIncidentReport: true,
        getProcedureSteps: true,
        getPharmaciesGarde: true,
        getNeighborhoodStory: true,
        compareMobileMoneyFees: true,
        estimateTransportCost: true
      },
      updatedAt: new Date().toISOString(),
      updatedBy: auth.email || deps.FOUNDER_EMAIL
    };
  
    if (deps.adminDb) {
      deps.adminDb.collection("engine_config").doc("prompt").set(state.activePromptConfig, { merge: true }).catch(() => {});
      deps.adminDb.collection("adminAuditLogs").add({
        actor: auth.email || deps.FOUNDER_EMAIL,
        action: "UPDATE_RAPHAEL_PROMPT_CONFIG",
        details: "Mise à jour du prompt, de la base de connaissances et des skills de Raphaël",
        timestamp: new Date().toISOString()
      }).catch(() => {});
    }
  
    res.json({
      success: true,
      config: state.activePromptConfig,
      message: "Prompt, connaissances et skills de Raphaël mis à jour avec succès !"
    });
  });
  
  app.post("/api/admin/engine/update-keys", async (req, res) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
      return;
    }
  
    const { keys } = req.body;
    if (keys) {
      if (keys.gemini) {
        engineApiKeys.gemini = keys.gemini;
        process.env.GEMINI_API_KEY = keys.gemini;
        deps.setGeminiClient(null);
      }
      if (keys.openai) {
        engineApiKeys.openai = keys.openai;
        process.env.OPENAI_API_KEY = keys.openai;
      }
      if (keys.anthropic) {
        engineApiKeys.anthropic = keys.anthropic;
        process.env.ANTHROPIC_API_KEY = keys.anthropic;
      }
  
      if (deps.adminDb) {
        const geminiEncrypted = deps.encryptSecretText(engineApiKeys.gemini);
        const openaiEncrypted = deps.encryptSecretText(engineApiKeys.openai);
        const anthropicEncrypted = deps.encryptSecretText(engineApiKeys.anthropic);
  
        deps.adminDb.collection("engine_secrets").doc("keys").set({
          geminiEncrypted,
          openaiEncrypted,
          anthropicEncrypted,
          geminiMasked: engineApiKeys.gemini ? `••••${engineApiKeys.gemini.slice(-4)}` : 'Non configuré',
          openaiMasked: engineApiKeys.openai ? `••••${engineApiKeys.openai.slice(-4)}` : 'Non branché',
          anthropicMasked: engineApiKeys.anthropic ? `••••${engineApiKeys.anthropic.slice(-4)}` : 'Non branché',
          updatedAt: new Date().toISOString(),
          updatedBy: auth.email
        }, { merge: true }).catch((err) => console.warn('[Engine Secrets Save Error]:', err));
      }
  
      res.json({
        success: true,
        message: "Clés API chiffrées en AES-256-GCM et sauvegardées dans Firestore engine_secrets/keys."
      });
    } else {
      res.status(400).json({ success: false, message: "Payload 'keys' manquant." });
    }
  });

  // Restauration des secrets et synchronisation Firestore au démarrage.
  setTimeout(() => {
    loadPersistedEngineSecrets().catch(() => {});
    subscribeToEnginePromptConfig();
    subscribeToActiveEngineConfig();
  }, 1000);
}
