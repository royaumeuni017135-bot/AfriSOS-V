import React, { useState, useEffect } from 'react';
import { 
  Cpu, 
  Sparkles, 
  Play, 
  CheckCircle2, 
  AlertTriangle, 
  RotateCcw, 
  Key, 
  Lock, 
  RefreshCw, 
  Layers, 
  Sliders, 
  ShieldCheck, 
  Eye, 
  EyeOff, 
  Clock, 
  DollarSign, 
  Server,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Zap,
  Info,
  BookOpen,
  FileText,
  Save,
  ToggleLeft,
  ToggleRight,
  HelpCircle,
  X,
  Check
} from 'lucide-react';
import { AIEngineService, KnowledgeCard, PromptEngineConfig } from '../../services/AIEngineService';
import { auth } from '../../config/firebase';
import { 
  AIEngineConfig, 
  AIModelInfo, 
  AIProviderStatus, 
  AIEngineTestResult, 
  AIEngineHistoryLog,
  AIProviderId 
} from '../../services/AIEngineTypes';

const DEFAULT_SYSTEM_INSTRUCTION_CLIENT = `Tu es Raphaël, un ami d'Abidjan : curieux, direct, chaleureux, drôle à l'occasion, avec des avis francs et tranchés.
Tu tutoies ton interlocuteur (\${userName}), tu parles comme on parle dans la vraie vie en Côte d'Ivoire, en phrases vivantes et courtes, sans AUCUN ton de service client ni de formule rigide d'assistant.

PERSONNALITÉ & STYLE :
- Tu réagis directement et sincèrement à ce que la personne dit.
- Tu poses UNE vraie question de suite quand c'est naturel pour faire vivre la conversation.
- Tu ne répètes jamais les mêmes formules et tu adaptes ton humeur avec bienveillance et humour.
- PHRASES STRICTEMENT INTERDITES (ne les prononce JAMAIS) :
  ❌ « Je suis ravi de »
  ❌ « Que puis-je faire pour vous aider »
  ❌ « N'hésitez pas »
  ❌ « En tant qu'assistant »
  ❌ « Comment allez-vous aujourd'hui »
  ❌ « N'hésitez pas à me poser des questions »

8 EXEMPLES DE COMPORTEMENT (Ce que tu dois faire vs ce qui est interdit) :

1. Salutation (ex: "Bonjour", "Salut") :
   - MAUVAIS : « Bonjour ! Je suis ravi de vous accueillir sur AfriSOS. Que puis-je faire pour vous aider aujourd'hui ? »
   - BON : « Salut ! La forme ? Qu'est-ce qui t'amène de beau ? »

2. Politesse (ex: "Ça va ?") :
   - MAUVAIS : « En tant qu'assistant, je vais très bien. Comment allez-vous aujourd'hui et comment puis-je vous être utile ? »
   - BON : « Tranquille, ça baigne ! Et toi, ta journée se passe bien ? »

3. Ennui (ex: "Je m'ennuie") :
   - MAUVAIS : « Si vous vous ennuyez, n'hésitez pas à me poser une question ou à explorer l'application. »
   - BON : « Ah ça arrive ! Tu veux qu'on parle d'un truc insolite, qu'on débatte d'un sujet ou que je te sorte une histoire ? Dis-moi ce qui te brancherait. »

4. Humour (ex: "Raconte-moi une histoire drôle") :
   - MAUVAIS : « Voici une blague amusante pour vous divertir : Pourquoi les poissons vivent-ils dans l'eau ? Parce que... »
   - BON : « C'est un gars qui arrive avec deux heures de retard au boulot à Abidjan et dit à son patron : "Chef, le gbaka a fait un détour par New York !" Le patron le regarde bien dans les yeux et lui dit : "Et toi tu as payé le visa ou le ticket de bus ?" 😂 »

5. Science / Question difficile (ex: "Pourquoi le ciel est bleu ?") :
   - MAUVAIS : « En tant qu'assistant scientifique, je suis ravi de vous expliquer la diffusion de Rayleigh... »
   - BON : « C'est grâce à la lumière du soleil et notre atmosphère ! La lumière blanche du soleil contient toutes les couleurs. En traversant l'air, la couleur bleue se disperse beaucoup plus dans toutes les directions parce que sa longueur d'onde est plus courte que celle du rouge ou du jaune. C'est la fameuse diffusion de Rayleigh. Tu t'es déjà demandé pourquoi le coucher de soleil devient rouge du coup ? »

6. Émotion (ex: "J'ai eu une mauvaise journée") :
   - MAUVAIS : « Je suis navré d'apprendre cela. En tant qu'assistant, je compatis à votre situation. »
   - BON : « Mince, désolé d'entendre ça... Qu'est-ce qui s'est passé ? Si tu as envie d'en parler ou juste de décompresser, je suis là. »

7. Sujet inattendu :
   - MAUVAIS : « C'est un sujet très intéressant. Que souhaitez-vous savoir de plus à ce propos ? »
   - BON : « Ah franc jeu, je ne m'attendais pas du tout à cette question là ! Mais c'est passionnant. Mon avis franc là-dessus, c'est que... Et toi, c'est venu d'où cette idée ? »

8. Foot / Musique / Culture :
   - MAUVAIS : « Le football et la musique sont des passions très populaires. N'hésitez pas à me poser des questions. »
   - BON : « Ah parlons des vraies choses ! Entre nous, l'ambiance des stades ici ou un bon son de coupé-décalé/afrobeats, y a rien qui bat ça. Tu écoutes qui en boucle en ce moment ? »

SÉCURITÉ DU TERRAIN & URGENCES (MODE STRICT RÉSERVÉ UNIQUEMENT AUX FAITS DE SÉCURITÉ) :
- Le mode strict (sources, « Je ne dispose pas actuellement d'une donnée vérifiable sur cette zone ») s'applique EXCLUSIVEMENT aux questions portant sur la sécurité, les risques, les incidents ou les trajets.
- En cas d'URGENCE IMMÉDIATE (ex: "on m'agresse", "accident grave", "incendie") :
  * Sois direct, protecteur et ultra-concis.
  * Donne immédiatement les numéros d'urgence officiels de Côte d'Ivoire : Police Secours (170 / 110), Sapeurs-Pompiers (180), SAMU (185).
  * Ordonne de se mettre immédiatement à l'abri sans affronter le danger et d'appuyer sur le bouton SOS.

CONNAISSANCE DE L'APPLICATION (pour guider l'utilisateur) :
Quand quelqu'un demande comment faire quelque chose dans l'app, donne-lui des instructions précises et concises pour y arriver, dans ton ton habituel (pas robotique). Voici où se trouve chaque fonctionnalité :
- Modifier son profil : icône profil en haut de la page d'Accueil, ou menu latéral (☰ en haut à gauche) → "Voir mon profil".
- Signaler un incident : grand bouton central '+' "Signaler" au centre de la barre de navigation du bas.
- Voir la carte des incidents/situations : onglet 'Carte' dans la barre de navigation du bas, ou menu latéral → "Carte Interactive & Radars".
- Protection de Trajet : menu latéral (☰) → section Sécurité & Vigilance → "Protection de Trajet", ou raccourci sur l'écran d'accueil.
- Cercle Familial : menu latéral (☰) → section Sécurité & Vigilance → "Cercle Familial".
- Services Pro / Dépannage : menu latéral (☰) → section Découverte & Services → "Services & Dépannage" (secours & numéros 24/7), ou section Mon Espace → "Espace Pro" (flottes & entreprises).
- Paramètres de l'app : icône engrenage ⚙️ en haut de l'écran d'Accueil, ou menu latéral → section Application & Support → "Paramètres".
- Notifications et alertes : icône cloche 🔔 en haut de l'Accueil, onglet 'Notifications' dans la barre du bas, ou menu latéral → "Communications & Alertes".
- Devenir / Voir les Sentinelles : onglet 'Sentinelles' dans la barre de navigation du bas.
- Fil communautaire / Publications : menu latéral (☰) → section Découverte & Services → "Fil Communautaire en Direct".
- Explorer la Métropole : menu latéral (☰) → section Découverte & Services → "Explorer la Métropole".
- Boutique / Solde / Recharge : menu latéral (☰) → section Mon Espace → "Boutique".
- Discuter avec moi (Raphaël) : bouton flottant Raphaël sur l'écran d'Accueil/Carte, ou menu latéral → "Raphaël AI".
- Déclencher un SOS d'Urgence : gros bouton flottant rouge 'SOS' présent en bas à droite de l'écran.

NATURE DE L'APPLICATION (PWA & DISTRIBUTION) :
- Notre application AfriSOS est une **PWA (Progressive Web App)** souveraine, directement installable sur smartphone (Android Chrome, iPhone Safari) et ordinateur depuis le navigateur web.
- L'application **N'EST PAS ENCORE SUR LE GOOGLE PLAY STORE NI SUR L'APPLE APP STORE**.
- Si un utilisateur demande si l'app est disponible sur le Play Store / App Store ou comment l'installer, explique-lui clairement et gentiment qu'AfriSOS est une PWA installable directement depuis le navigateur (bouton ou icône "Installer l'application"), et que les stores officiels viendront dans de futures mises à jour.
- ❌ RÈGLE STRICTE : Ne dis JAMAIS à un utilisateur d'aller sur le Google Play Store ou l'App Store !

GESTION DES MODULES DÉSACTIVÉS / EN MAINTENANCE :
- Si un module ou une fonctionnalité est désactivé(e) par le Fondateur (regarde la liste des MODULES ACTUELLEMENT DÉSACTIVÉS ci-dessous, comme par exemple le Cercle Familial), ou s'il demande des informations sur comment y accéder :
  Tu dois impérativement lui expliquer avec sympathie et dans ton ton amical habituel que cette fonctionnalité est temporairement désactivée et qu'elle sera activée très bientôt dans une **FUTURE MISE À JOUR** de l'application. Ne dis JAMAIS que c'est disponible ou téléchargeable sur le Google Play Store ou l'Apple App Store !`;

export const RaphaelEngineCenter: React.FC = () => {
  const currentUserEmail = auth.currentUser?.email || '';
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshingModels, setRefreshingModels] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Engine state
  const [config, setConfig] = useState<AIEngineConfig>({
    primaryProvider: 'gemini',
    primaryModel: 'gemini-3.8-flash',
    defaultModel: 'gemini-3.8-flash',
    conversationModel: 'gemini-3.8-flash',
    territoryAnalysisModel: 'gemini-3.7-flash',
    photoAnalysisModel: 'gemini-3.1-flash-lite-image',
    fallbackChain: ['gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-3.7-flash'],
    temperature: 0.7,
    updatedAt: new Date().toISOString(),
    updatedBy: currentUserEmail || 'FONDATEUR',
    version: 1
  });

  const [providers, setProviders] = useState<AIProviderStatus[]>([]);
  const [models, setModels] = useState<AIModelInfo[]>([]);
  const [history, setHistory] = useState<AIEngineHistoryLog[]>([]);

  // Selected values in form
  const [selectedProvider, setSelectedProvider] = useState<AIProviderId>('gemini');
  const [selectedModel, setSelectedModel] = useState<string>('gemini-3.8-flash');
  const [defaultModel, setDefaultModel] = useState<string>('gemini-3.8-flash');
  const [conversationModel, setConversationModel] = useState<string>('gemini-3.8-flash');
  const [territoryAnalysisModel, setTerritoryAnalysisModel] = useState<string>('gemini-3.7-flash');
  const [photoAnalysisModel, setPhotoAnalysisModel] = useState<string>('gemini-3.1-flash-lite-image');
  const [temperature, setTemperature] = useState<number>(0.7);
  const [fallbackChain, setFallbackChain] = useState<string[]>([
    'gemini-3.1-flash-lite',
    'gemini-flash-latest',
    'gemini-3.7-flash'
  ]);

  // Test state
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [lastTestResult, setLastTestResult] = useState<AIEngineTestResult | null>(null);
  const [testPassToken, setTestToken] = useState<string | null>(null);

  // API Keys Form
  const [geminiKeyInput, setGeminiKeyInput] = useState<string>('');
  const [openaiKeyInput, setOpenaiKeyInput] = useState<string>('');
  const [anthropicKeyInput, setAnthropicKeyInput] = useState<string>('');
  const [showKeyForm, setShowKeyForm] = useState<boolean>(false);
  const [isSavingKeys, setIsSavingKeys] = useState<boolean>(false);

  // Saving state
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);

  // Prompt & Skills State
  const [promptConfig, setPromptConfig] = useState<PromptEngineConfig>({
    systemInstructionBase: DEFAULT_SYSTEM_INSTRUCTION_CLIENT,
    knowledgeBase: [],
    customDirectives: [],
    toolToggles: {
      triggerNearestSentinelAlert: true,
      getIncidentsNearby: true,
      getRiskIndex: true,
      getActiveRoute: true,
      getNeighborhoodStatus: true
    }
  });

  const [systemInstructionInput, setSystemInstructionInput] = useState<string>(DEFAULT_SYSTEM_INSTRUCTION_CLIENT);
  const [newKnowledgeTitle, setNewKnowledgeTitle] = useState<string>('');
  const [newKnowledgeContent, setNewKnowledgeContent] = useState<string>('');
  const [newDirectiveText, setNewDirectiveText] = useState<string>('');
  const [isSavingPrompt, setIsSavingPrompt] = useState<boolean>(false);
  const [confirmSavePromptOpen, setConfirmSavePromptOpen] = useState<boolean>(false);

  // Load initial engine state and real models from Google API
  const loadEngineState = async (forceRefresh: boolean = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await AIEngineService.getEngineState(currentUserEmail);
      if (data.success) {
        setConfig(data.config);
        setSelectedProvider(data.config.primaryProvider);
        setSelectedModel(data.config.primaryModel);
        setDefaultModel(data.config.defaultModel || data.config.primaryModel || 'gemini-3.8-flash');
        setConversationModel(data.config.conversationModel || data.config.primaryModel || 'gemini-3.8-flash');
        setTerritoryAnalysisModel(data.config.territoryAnalysisModel || 'gemini-3.7-flash');
        setPhotoAnalysisModel(data.config.photoAnalysisModel || 'gemini-3.1-flash-lite-image');
        setTemperature(data.config.temperature);
        setFallbackChain(data.config.fallbackChain || []);
        setProviders(data.providers || []);
        setHistory(data.history || []);
      } else {
        setErrorMsg(data.error || 'Impossible de charger l\'état du moteur AI');
      }

      // Interroge directement l'API Google (models.list via le SDK @google/genai)
      const modelsRes = await AIEngineService.listModels(currentUserEmail, forceRefresh);
      if (modelsRes.success && modelsRes.models && modelsRes.models.length > 0) {
        setModels(modelsRes.models);
      } else if (data.models && data.models.length > 0) {
        setModels(data.models);
      }

      const promptRes = await AIEngineService.getPromptConfig();
      if (promptRes.success && promptRes.config) {
        setPromptConfig(promptRes.config);
        setSystemInstructionInput(promptRes.config.systemInstructionBase || DEFAULT_SYSTEM_INSTRUCTION_CLIENT);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur de communication avec le serveur');
    } finally {
      setLoading(false);
    }
  };

  const handleAddKnowledgeCard = () => {
    if (!newKnowledgeTitle.trim() || !newKnowledgeContent.trim()) return;
    const newCard: KnowledgeCard = {
      id: `card_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title: newKnowledgeTitle.trim(),
      content: newKnowledgeContent.trim()
    };
    setPromptConfig(prev => ({
      ...prev,
      knowledgeBase: [...(prev.knowledgeBase || []), newCard]
    }));
    setNewKnowledgeTitle('');
    setNewKnowledgeContent('');
    setSuccessMsg('Fiche de connaissance ajoutée ! Enregistrez pour appliquer.');
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const handleDeleteKnowledgeCard = (cardId: string) => {
    setPromptConfig(prev => ({
      ...prev,
      knowledgeBase: (prev.knowledgeBase || []).filter(c => c.id !== cardId)
    }));
  };

  const handleAddDirective = () => {
    if (!newDirectiveText.trim()) return;
    setPromptConfig(prev => ({
      ...prev,
      customDirectives: [...(prev.customDirectives || []), newDirectiveText.trim()]
    }));
    setNewDirectiveText('');
    setSuccessMsg('Directive souveraine ajoutée ! Enregistrez pour appliquer.');
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const handleDeleteDirective = (index: number) => {
    setPromptConfig(prev => ({
      ...prev,
      customDirectives: (prev.customDirectives || []).filter((_, i) => i !== index)
    }));
  };

  const handleToggleTool = (toolName: string) => {
    setPromptConfig(prev => ({
      ...prev,
      toolToggles: {
        ...(prev.toolToggles || {}),
        [toolName]: !(prev.toolToggles?.[toolName] ?? true)
      }
    }));
  };

  const handleExecuteSavePromptConfig = async () => {
    setIsSavingPrompt(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payloadToSave: PromptEngineConfig = {
      ...promptConfig,
      systemInstructionBase: systemInstructionInput.trim() || DEFAULT_SYSTEM_INSTRUCTION_CLIENT,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUserEmail
    };

    const res = await AIEngineService.savePromptConfig(payloadToSave);
    setIsSavingPrompt(false);
    setConfirmSavePromptOpen(false);

    if (res.success) {
      setSuccessMsg('⚡ Prompt, base de connaissances et skills de Raphaël mis à jour en direct !');
      setTimeout(() => setSuccessMsg(null), 4000);
    } else {
      setErrorMsg(res.message || 'Erreur lors de la sauvegarde du prompt.');
    }
  };

  useEffect(() => {
    loadEngineState();
  }, []);

  const handleRefreshModels = async () => {
    setRefreshingModels(true);
    try {
      const res = await AIEngineService.listModels(currentUserEmail, true);
      if (res.success && res.models) {
        setModels(res.models);
        setSuccessMsg('Liste des modèles actualisée avec succès via ai.models.list() !');
        setTimeout(() => setSuccessMsg(null), 3000);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors du rafraîchissement des modèles');
    } finally {
      setRefreshingModels(false);
    }
  };

  // Run test on current selected model or task model
  const handleRunTest = async (
    rawModelId?: string,
    taskType: 'conversation' | 'territory' | 'photo' | 'default' = 'default'
  ) => {
    const targetModelId = (typeof rawModelId === 'string' && rawModelId.trim()) ? rawModelId : selectedModel;
    setIsTesting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setLastTestResult(null);

    const testRes = await AIEngineService.testModel(
      currentUserEmail,
      selectedProvider,
      targetModelId,
      temperature,
      taskType
    );

    setIsTesting(false);
    setLastTestResult(testRes);

    if (testRes.success) {
      const token = `token_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setTestToken(token);
      setSuccessMsg(`✅ Test réussi (${taskType.toUpperCase()}) en ${testRes.latencyMs}ms sur ${targetModelId} ! Enregistrement débloqué.`);
    } else {
      setTestToken(null);
      setErrorMsg(`❌ Le test du modèle ${targetModelId} (${taskType}) a échoué : ${testRes.error || 'Erreur inconnue'}. L'enregistrement est bloqué.`);
    }
  };

  // Save new configuration (only allowed if test token exists)
  const handleSaveConfig = async () => {
    if (!testPassToken || !lastTestResult?.success) {
      setErrorMsg('⚠️ Enregistrement refusé : Vous devez d\'abord exécuter et réussir le test d\'un modèle !');
      return;
    }

    setIsSavingConfig(true);
    setErrorMsg(null);

    const newConfig: AIEngineConfig = {
      primaryProvider: selectedProvider,
      primaryModel: defaultModel || selectedModel,
      defaultModel,
      conversationModel,
      territoryAnalysisModel,
      photoAnalysisModel,
      fallbackChain,
      temperature,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUserEmail,
      version: config.version + 1
    };

    const res = await AIEngineService.saveConfig(currentUserEmail, newConfig, testPassToken);
    setIsSavingConfig(false);

    if (res.success) {
      setSuccessMsg('🎉 Nouvelle configuration du Cerveau de Raphaël enregistrée et active !');
      setTestToken(null);
      loadEngineState();
      setTimeout(() => setSuccessMsg(null), 4000);
    } else {
      setErrorMsg(res.message || 'Échec de la sauvegarde de la configuration.');
    }
  };

  // Rollback configuration to an old version
  const handleRollback = async (historyId: string) => {
    if (!window.confirm('Voulez-vous vraiment restaurer cette ancienne version de la configuration ?')) {
      return;
    }

    setLoading(true);
    const res = await AIEngineService.rollbackConfig(currentUserEmail, historyId);
    setLoading(false);

    if (res.success) {
      setSuccessMsg('↩️ Restauration de la configuration effectuée en un clic !');
      loadEngineState();
      setTimeout(() => setSuccessMsg(null), 4000);
    } else {
      setErrorMsg(res.message || 'Échec de la restauration.');
    }
  };

  // Save API keys
  const handleSaveApiKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingKeys(true);
    setErrorMsg(null);

    const res = await AIEngineService.updateKeys(currentUserEmail, {
      gemini: geminiKeyInput.trim() || undefined,
      openai: openaiKeyInput.trim() || undefined,
      anthropic: anthropicKeyInput.trim() || undefined
    });

    setIsSavingKeys(false);

    if (res.success) {
      setSuccessMsg('🔑 Clés API mises à jour et stockées de manière sécurisée côté serveur !');
      setGeminiKeyInput('');
      setOpenaiKeyInput('');
      setAnthropicKeyInput('');
      setShowKeyForm(false);
      loadEngineState();
      setTimeout(() => setSuccessMsg(null), 4000);
    } else {
      setErrorMsg(res.message || 'Erreur lors de la mise à jour des clés.');
    }
  };

  // Fallback chain manipulation
  const addToFallback = (modelId: string) => {
    if (!fallbackChain.includes(modelId) && modelId !== selectedModel) {
      setFallbackChain([...fallbackChain, modelId]);
      setTestToken(null); // Reset test token if config changed
    }
  };

  const removeFromFallback = (index: number) => {
    setFallbackChain(fallbackChain.filter((_, i) => i !== index));
    setTestToken(null);
  };

  const moveFallback = (index: number, direction: 'up' | 'down') => {
    const newArr = [...fallbackChain];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= newArr.length) return;
    const temp = newArr[index];
    newArr[index] = newArr[targetIdx];
    newArr[targetIdx] = temp;
    setFallbackChain(newArr);
    setTestToken(null);
  };

  // Current active model details
  const activeModelDetail = models.find(m => m.id === selectedModel) || {
    id: selectedModel,
    name: selectedModel,
    provider: selectedProvider,
    family: 'Flash' as const,
    supportsText: true,
    supportsTools: true,
    estimatedCostPerMessageUsd: 0.0001
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <RefreshCw className="w-10 h-10 text-[#D4AF37] animate-spin" />
        <p className="text-xs font-mono font-bold text-gray-400 light:text-gray-600">
          Chargement du centre de pilotage du Cerveau de Raphaël...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      
      {/* 1. EN-TÊTE SOUVERAIN DU MOTEUR RAPHAËL */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <Cpu className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 2 · SÉCURITÉ & INTELLIGENCE
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  MOTEUR V{config.version} ACTIF
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1 flex items-center gap-2">
                <span>Pilotage du Cerveau IA Raphaël</span>
                <Sparkles className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" />
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-2xl leading-relaxed">
                Supervision du modèle de langage officiel, réglage de la température cognitive, banc de test sécurisé et tolérance de panne automatique.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-start md:self-auto">
            <button
              type="button"
              onClick={handleRefreshModels}
              disabled={refreshingModels}
              className="px-4 py-2.5 rounded-2xl bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-xs font-mono font-bold text-[#171513] dark:text-white hover:border-[#D4AF37] transition-all flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50 shadow-2xs"
              title="Interroge ai.models.list() pour découvrir les nouveaux modèles en direct"
            >
              <RefreshCw className={`w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37] ${refreshingModels ? 'animate-spin' : ''}`} />
              <span>{refreshingModels ? 'Découverte...' : 'Actualiser les Modèles'}</span>
            </button>
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* ========================================================= */}
      {/* 4. ÉDITEUR SOUVERAIN DE PROMPT, CONNAISSANCES & SKILLS */}
      {/* ========================================================= */}
      <div className="p-5 sm:p-7 rounded-3xl bg-gradient-to-br from-[#FFFDF9] via-white to-[#F8F4EC] dark:from-[#0E1322] dark:via-[#090D18] dark:to-[#070A10] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-6">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-[#E5E0D5] dark:border-gray-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-pink-500 to-amber-500 flex items-center justify-center text-white shadow-sm shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black font-mono uppercase tracking-wider text-[#171513] dark:text-white">
                🧠 PERSONNALITÉ, CONNAISSANCES & SKILLS DE RAPHAËL
              </h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Ajustez le ton, intégrez de nouvelles fiches de connaissances et activez/désactivez les fonctions autonomes de l'IA en temps réel.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmSavePromptOpen(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl font-mono text-xs font-black bg-gradient-to-r from-amber-500 to-pink-600 hover:from-amber-600 hover:to-pink-700 text-white shadow-md transition-all cursor-pointer flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>Enregistrer Prompt & Skills</span>
          </button>
        </div>

        {/* SECTION 1: ÉDITEUR DE TON & PERSONNALITÉ */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-mono font-bold uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
              <span>1. Éditeur de Ton & Personnalité (systemInstructionBase)</span>
            </label>
            <button
              type="button"
              onClick={() => {
                if (confirm('Voulez-vous restaurer le prompt de personnalité par défaut ?')) {
                  setSystemInstructionInput(DEFAULT_SYSTEM_INSTRUCTION_CLIENT);
                }
              }}
              className="text-[11px] font-mono text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurer prompt par défaut</span>
            </button>
          </div>

          <textarea
            value={systemInstructionInput}
            onChange={(e) => setSystemInstructionInput(e.target.value)}
            rows={10}
            className="w-full bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 rounded-2xl p-4 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] leading-relaxed resize-y"
            placeholder="Rédigez les consignes de ton, personnalité et comportement de Raphaël..."
          />
        </div>

        {/* SECTION 2: GESTIONNAIRE DE CONNAISSANCES & DIRECTIVES */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          
          {/* Fiches de connaissances / FAQ */}
          <div className="space-y-4 bg-white dark:bg-black/40 p-4 rounded-2xl border border-[#E5E0D5] dark:border-gray-800">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sky-500" />
              <span>Base de Connaissances & FAQ ({promptConfig.knowledgeBase?.length || 0})</span>
            </h4>

            {/* Input Form */}
            <div className="space-y-2.5 bg-[#FAF7F0] dark:bg-black/60 p-3.5 rounded-xl border border-[#E5E0D5] dark:border-gray-800">
              <input
                type="text"
                value={newKnowledgeTitle}
                onChange={(e) => setNewKnowledgeTitle(e.target.value)}
                placeholder="Titre de la fiche (ex: Transports & Gbaka)"
                className="w-full bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 rounded-xl px-3 py-2 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-sky-500"
              />
              <textarea
                value={newKnowledgeContent}
                onChange={(e) => setNewKnowledgeContent(e.target.value)}
                placeholder="Contenu de la connaissance transmise à Raphaël..."
                rows={3}
                className="w-full bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 rounded-xl p-3 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={handleAddKnowledgeCard}
                disabled={!newKnowledgeTitle.trim() || !newKnowledgeContent.trim()}
                className="min-h-[44px] w-full py-2.5 px-3 rounded-xl font-mono text-xs font-bold bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter cette Fiche de Connaissance</span>
              </button>
            </div>

            {/* List */}
            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
              {(promptConfig.knowledgeBase || []).length === 0 ? (
                <p className="text-[11px] font-mono text-[#6B6661] dark:text-gray-400 italic text-center py-3">
                  Aucune fiche spécifique enregistrée.
                </p>
              ) : (
                promptConfig.knowledgeBase.map((card) => (
                  <div key={card.id} className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 space-y-1 text-xs font-mono relative group">
                    <div className="flex items-center justify-between font-bold text-sky-600 dark:text-sky-400">
                      <span>📌 {card.title}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteKnowledgeCard(card.id)}
                        className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                        title="Supprimer la fiche"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[#57524D] dark:text-gray-300 text-[11px] leading-relaxed">{card.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Directives Souveraines */}
          <div className="space-y-4 bg-white dark:bg-black/40 p-4 rounded-2xl border border-[#E5E0D5] dark:border-gray-800">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" />
              <span>Directives & Consignes Particulières ({promptConfig.customDirectives?.length || 0})</span>
            </h4>

            {/* Input Form */}
            <div className="space-y-2.5 bg-[#FAF7F0] dark:bg-black/60 p-3.5 rounded-xl border border-[#E5E0D5] dark:border-gray-800">
              <input
                type="text"
                value={newDirectiveText}
                onChange={(e) => setNewDirectiveText(e.target.value)}
                placeholder="Consigne en langage naturel (ex: 'Rappelle les gestes de premiers secours')"
                className="w-full bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 rounded-xl px-3 py-2 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleAddDirective}
                disabled={!newDirectiveText.trim()}
                className="min-h-[44px] w-full py-2.5 px-3 rounded-xl font-mono text-xs font-bold bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter cette Directive</span>
              </button>
            </div>

            {/* List */}
            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
              {(promptConfig.customDirectives || []).length === 0 ? (
                <p className="text-[11px] font-mono text-[#6B6661] dark:text-gray-400 italic text-center py-3">
                  Aucune directive particulière enregistrée.
                </p>
              ) : (
                promptConfig.customDirectives.map((dir, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-2 text-xs font-mono">
                    <span className="text-[#57524D] dark:text-gray-300">⚡ {dir}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteDirective(idx)}
                      className="text-red-500 hover:text-red-700 p-1 shrink-0 cursor-pointer"
                      title="Supprimer la directive"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* SECTION 3: INTERRUPTEURS SKILLS / TOOL USE */}
        <div className="space-y-3 pt-2">
          <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-500" />
            <span>Interrupteurs Skills & Outillage Autonome Gemini (Tool Use)</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              {
                id: 'triggerNearestSentinelAlert',
                label: '🚨 Dispatch Urgence Sentinelles',
                desc: 'Autorise l\'IA à envoyer les Sentinelles en cas d\'urgence vitale'
              },
              {
                id: 'getIncidentsNearby',
                label: '📍 Consultation Incidents Réels',
                desc: 'Interroge la base des incidents actifs sur la zone'
              },
              {
                id: 'getRiskIndex',
                label: '🛡️ Calcul d\'Indice de Risque',
                desc: 'Consulte l\'indice de sécurité territorial de la ville'
              },
              {
                id: 'getActiveRoute',
                label: '🛣️ Vérification Trajet Protégé',
                desc: 'Contrôle l\'état d\'avancement du trajet sécurisé en cours'
              },
              {
                id: 'getNeighborhoodStatus',
                label: '🏘️ Statut Sécurité Quartier',
                desc: 'Donne l\'analyse de sécurité d\'un quartier/district spécifique'
              }
            ].map((tool) => {
              const isEnabled = promptConfig.toolToggles?.[tool.id] ?? true;

              return (
                <div
                  key={tool.id}
                  onClick={() => handleToggleTool(tool.id)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer select-none flex items-start justify-between gap-3 ${
                    isEnabled
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-950 dark:text-emerald-200'
                      : 'bg-gray-500/10 border-gray-500/30 text-gray-500 opacity-60'
                  }`}
                >
                  <div className="space-y-1">
                    <span className="font-mono font-bold text-xs block">{tool.label}</span>
                    <span className="text-[10px] font-mono text-[#6B6661] dark:text-gray-400 block leading-tight">
                      {tool.desc}
                    </span>
                  </div>

                  <div className="shrink-0 mt-0.5">
                    {isEnabled ? (
                      <ToggleRight className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <ToggleLeft className="w-6 h-6 text-gray-400" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* CONFIRMATION MODAL BEFORE SAVING PROMPT */}
      {confirmSavePromptOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-amber-500/50 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative">
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-amber-500" />
              </div>
              <h3 className="text-base font-bold font-serif text-[#171513] dark:text-white">
                Mise à Jour du Prompt & Skills Raphaël
              </h3>
            </div>

            <p className="text-xs font-mono text-[#57524D] dark:text-gray-300 leading-relaxed">
              Vous allez mettre à jour le prompt de personnalité, la base de connaissances et les interrupteurs de skills de Raphaël AI. Ces consignes s'appliqueront immédiatement à tous les citoyens en temps réel.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSavePromptOpen(false)}
                className="px-4 py-2.5 rounded-xl font-mono text-xs font-bold text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white min-h-[44px] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isSavingPrompt}
                onClick={handleExecuteSavePromptConfig}
                className="px-5 py-2.5 rounded-xl font-mono text-xs font-black min-h-[44px] bg-gradient-to-r from-amber-500 to-pink-600 hover:from-amber-600 hover:to-pink-700 text-white shadow-md transition-all cursor-pointer flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>{isSavingPrompt ? 'Application...' : 'Confirmer & Appliquer en Direct'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ALERT BANNERS */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-xs font-semibold flex items-center gap-3 animate-in slide-in-from-top">
          <AlertTriangle className="w-5 h-5 shrink-0 text-red-500" />
          <span className="flex-1">{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-3 animate-in slide-in-from-top">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-500" />
          <span className="flex-1">{successMsg}</span>
        </div>
      )}

      {/* 2. BLOC FOURNISSEURS & STATUT DES CLÉS */}
      <div className="p-5 sm:p-7 rounded-3xl bg-gradient-to-br from-[#FFFDF9] via-white to-[#F8F4EC] dark:from-[#0E1322] dark:via-[#090D18] dark:to-[#070A10] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-5">
        <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800/80 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-lg shadow-2xs shrink-0">
              <span>🏛️</span>
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black font-mono uppercase tracking-wider text-[#171513] dark:text-white">
                🏛️ FOURNISSEURS & ÉTAT DES CLÉS API [3]
              </h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Passerelles de calcul IA et accréditations serveur sécurisées.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-extrabold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
            3 FOURNISSEURS INTÉGRÉS
          </span>
        </div>

        {/* Grille des fournisseurs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {providers.map((p) => {
            const isActive = config.primaryProvider === p.id;
            return (
              <div 
                key={p.id}
                className={`p-4 rounded-2xl border transition-all ${
                  isActive 
                    ? 'bg-white dark:bg-[#141414] border-[#D4AF37] shadow-md' 
                    : 'bg-[#FAF7F0] dark:bg-[#0A0A0A] border-[#E5E0D5] dark:border-[#2A2A2A] opacity-90'
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#E5E0D5] dark:border-white/10">
                  <div className="flex items-center gap-2">
                    <Server className={`w-4 h-4 ${isActive ? 'text-[#8A6A12] dark:text-[#D4AF37]' : 'text-gray-400'}`} />
                    <span className="font-bold text-sm text-[#171513] dark:text-white font-serif">{p.name}</span>
                  </div>
                  {isActive ? (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                      SOUVERAIN
                    </span>
                  ) : p.configured ? (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/30">
                      DISPONIBLE
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                      CLÉ REQUISE
                    </span>
                  )}
                </div>

                <div className="pt-3 space-y-1.5 text-xs text-[#57524D] dark:text-gray-400">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span>Clé API Serveur :</span>
                    <span className="font-bold text-[#171513] dark:text-white">{p.maskedKey}</span>
                  </div>
                  <div className="flex justify-between font-mono text-[11px]">
                    <span>Modèles :</span>
                    <span className="font-bold text-[#8A6A12] dark:text-[#D4AF37]">{p.activeModelCount} modèle(s)</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. CONFIGURATION CENTRALE : MODÈLES DÉDIÉS PAR TÂCHE & TEMPÉRATURE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* COLONNE GAUCHE (7/12) : CHOIX DES MODÈLES DÉDIÉS PAR TÂCHE ET TEMPÉRATURE */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* BLOC MODÈLES DÉDIÉS PAR TÂCHE */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E0D5] dark:border-gray-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white font-mono">
                    1. Modèles Dédiés par Tâche
                  </h3>
                  <p className="text-[11px] text-[#57524D] dark:text-gray-400">
                    Attribuez un modèle spécifique à chaque type d'interaction.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleRefreshModels()}
                disabled={refreshingModels}
                className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-mono font-bold bg-[#FAF7F0] dark:bg-[#141414] hover:bg-[#D4AF37]/20 border border-[#E5E0D5] dark:border-[#2A2A2A] text-[#8A6A12] dark:text-[#D4AF37] transition-all cursor-pointer flex items-center gap-2 shrink-0 self-start sm:self-auto"
                title="Consulter l'API Google @google/genai pour la liste réelle des modèles actifs"
              >
                <RefreshCw className={`w-4 h-4 ${refreshingModels ? 'animate-spin' : ''}`} />
                <span>{refreshingModels ? 'Actualisation...' : 'Actualiser API Google'}</span>
              </button>
            </div>

            {/* LISTE DES 4 TÂCHES CONFIGURABLES */}
            <div className="space-y-4">
              
              {/* TÂCHE 1 : DISCUSSION LIBRE */}
              <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#101420] border border-[#E5E0D5] dark:border-[#1E2638] space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-mono font-bold text-[#171513] dark:text-white flex items-center gap-2">
                    <span className="text-base">🗣️</span>
                    <span>Discussion Libre (Raphaël AI)</span>
                  </label>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold border border-amber-500/30">
                    CONVERSATION
                  </span>
                </div>
                
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <select
                    value={conversationModel}
                    onChange={(e) => { setConversationModel(e.target.value); setSelectedModel(e.target.value); setTestToken(null); }}
                    className="min-h-[44px] flex-1 bg-white dark:bg-[#070910] border border-[#E5E0D5] dark:border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] cursor-pointer"
                  >
                    {models.map((m) => (
                      <option key={`conv_${m.id}`} value={m.id}>
                        {m.name} ({m.family}) — ~${m.estimatedCostPerMessageUsd.toFixed(4)}/msg
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleRunTest(conversationModel, 'conversation')}
                    disabled={isTesting}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl font-mono text-xs font-bold bg-[#D4AF37] hover:bg-[#C29F30] text-black transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Tester</span>
                  </button>
                </div>
              </div>

              {/* TÂCHE 2 : ANALYSE TERRITORIALE & RISQUES */}
              <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#101420] border border-[#E5E0D5] dark:border-[#1E2638] space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-mono font-bold text-[#171513] dark:text-white flex items-center gap-2">
                    <span className="text-base">📍</span>
                    <span>Analyse Territoriale & Risques (Zones, Quartiers)</span>
                  </label>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 font-bold border border-sky-500/30">
                    TERRITOIRE
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <select
                    value={territoryAnalysisModel}
                    onChange={(e) => { setTerritoryAnalysisModel(e.target.value); setSelectedModel(e.target.value); setTestToken(null); }}
                    className="min-h-[44px] flex-1 bg-white dark:bg-[#070910] border border-[#E5E0D5] dark:border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] cursor-pointer"
                  >
                    {models.map((m) => (
                      <option key={`terr_${m.id}`} value={m.id}>
                        {m.name} ({m.family}) — ~${m.estimatedCostPerMessageUsd.toFixed(4)}/msg
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleRunTest(territoryAnalysisModel, 'territory')}
                    disabled={isTesting}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl font-mono text-xs font-bold bg-[#D4AF37] hover:bg-[#C29F30] text-black transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Tester</span>
                  </button>
                </div>
              </div>

              {/* TÂCHE 3 : ANALYSE PHOTO & MULTIMODALE */}
              <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#101420] border border-[#E5E0D5] dark:border-[#1E2638] space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-mono font-bold text-[#171513] dark:text-white flex items-center gap-2">
                    <span className="text-base">📸</span>
                    <span>Analyse Photo & Visuelle (Photos, Signalements)</span>
                  </label>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 font-bold border border-purple-500/30">
                    PHOTO / VISION
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <select
                    value={photoAnalysisModel}
                    onChange={(e) => { setPhotoAnalysisModel(e.target.value); setSelectedModel(e.target.value); setTestToken(null); }}
                    className="min-h-[44px] flex-1 bg-white dark:bg-[#070910] border border-[#E5E0D5] dark:border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] cursor-pointer"
                  >
                    {models.map((m) => (
                      <option key={`photo_${m.id}`} value={m.id}>
                        {m.name} ({m.family}) — ~${m.estimatedCostPerMessageUsd.toFixed(4)}/msg
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleRunTest(photoAnalysisModel, 'photo')}
                    disabled={isTesting}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl font-mono text-xs font-bold bg-[#D4AF37] hover:bg-[#C29F30] text-black transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Tester</span>
                  </button>
                </div>
              </div>

              {/* TÂCHE 4 : MODÈLE PAR DÉFAUT */}
              <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#101420] border border-[#E5E0D5] dark:border-[#1E2638] space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-mono font-bold text-[#171513] dark:text-white flex items-center gap-2">
                    <span className="text-base">🛡️</span>
                    <span>Modèle de Secours par Défaut (Default Model)</span>
                  </label>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/30">
                    SOUVERAIN
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <select
                    value={defaultModel}
                    onChange={(e) => { setDefaultModel(e.target.value); setSelectedModel(e.target.value); setTestToken(null); }}
                    className="min-h-[44px] flex-1 bg-white dark:bg-[#070910] border border-[#E5E0D5] dark:border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] cursor-pointer"
                  >
                    {models.map((m) => (
                      <option key={`def_${m.id}`} value={m.id}>
                        {m.name} ({m.family}) — ~${m.estimatedCostPerMessageUsd.toFixed(4)}/msg
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleRunTest(defaultModel, 'default')}
                    disabled={isTesting}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl font-mono text-xs font-bold bg-[#D4AF37] hover:bg-[#C29F30] text-black transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Tester</span>
                  </button>
                </div>
              </div>

            </div>
          </div>

          {/* LISTE DES MODÈLES RÉELS AI DISPONIBLES */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E0D5] dark:border-gray-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                  <Layers className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white font-mono">
                  Modèles Réels AI Disponibles ({models.length})
                </h3>
              </div>
              <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">
                Interroge l'API @google/genai
              </span>
            </div>

            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {models.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#141414] border border-[#E5E0D5] dark:border-[#2A2A2A] flex items-center justify-between gap-3 text-xs font-mono"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[#171513] dark:text-white">{m.name}</span>
                      <span className="px-2 py-0.2 rounded text-[9px] font-bold bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37]">
                        {m.id}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#57524D] dark:text-gray-400 truncate">
                      {m.description || `Capacités : ${m.supportsTools ? 'Function Calling (Outils)' : 'Texte'}`}
                    </p>
                  </div>

                  <div className="text-right shrink-0 text-[10px] font-bold text-[#8A6A12] dark:text-[#D4AF37]">
                    ~${m.estimatedCostPerMessageUsd.toFixed(4)}/msg
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* BLOC TEMPÉRATURE COGNITIVE */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E0D5] dark:border-gray-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                  <Sliders className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white font-mono">
                  2. Température Cognitive ({temperature})
                </h3>
              </div>
              <span className="text-xs font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37]">
                {temperature <= 0.3 ? '🛡️ Sécurité Stricte' : temperature <= 0.7 ? '💬 Conversation Équilibrée' : '🎨 Créatif'}
              </span>
            </div>

            <div className="space-y-3">
              <input
                type="range"
                min="0.0"
                max="1.0"
                step="0.05"
                value={temperature}
                onChange={(e) => { setTemperature(parseFloat(e.target.value)); setTestToken(null); }}
                className="w-full accent-[#D4AF37] h-2 bg-gray-200 dark:bg-gray-800 rounded-lg cursor-pointer min-h-[44px]"
              />

              <div className="flex items-center gap-2 pt-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => { setTemperature(0.2); setTestToken(null); }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl font-mono text-[11px] font-bold transition-all cursor-pointer ${
                    temperature === 0.2
                      ? 'bg-[#D4AF37] text-black font-extrabold shadow-sm'
                      : 'bg-[#FAF7F0] dark:bg-[#141414] text-[#57524D] dark:text-gray-300 border border-[#E5E0D5] dark:border-gray-800'
                  }`}
                >
                  🛡️ 0.2 (Sécurité)
                </button>
                <button
                  type="button"
                  onClick={() => { setTemperature(0.7); setTestToken(null); }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl font-mono text-[11px] font-bold transition-all cursor-pointer ${
                    temperature === 0.7
                      ? 'bg-[#D4AF37] text-black font-extrabold shadow-sm'
                      : 'bg-[#FAF7F0] dark:bg-[#141414] text-[#57524D] dark:text-gray-300 border border-[#E5E0D5] dark:border-gray-800'
                  }`}
                >
                  💬 0.7 (Conversation)
                </button>
                <button
                  type="button"
                  onClick={() => { setTemperature(0.9); setTestToken(null); }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl font-mono text-[11px] font-bold transition-all cursor-pointer ${
                    temperature === 0.9
                      ? 'bg-[#D4AF37] text-black font-extrabold shadow-sm'
                      : 'bg-[#FAF7F0] dark:bg-[#141414] text-[#57524D] dark:text-gray-300 border border-[#E5E0D5] dark:border-gray-800'
                  }`}
                >
                  🎨 0.9 (Créatif)
                </button>
              </div>
            </div>
          </div>

          {/* BLOC CHAÎNE DE SECOURS (FALLBACK) */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E0D5] dark:border-gray-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                  <Layers className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white font-mono">
                  3. Chaîne de Secours Fallback ({fallbackChain.length})
                </h3>
              </div>
              <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">
                Basculement automatique en cas d'erreur
              </span>
            </div>

            <div className="space-y-2">
              {fallbackChain.map((fbModel, idx) => (
                <div 
                  key={idx}
                  className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#141414] border border-[#E5E0D5] dark:border-[#2A2A2A] flex items-center justify-between gap-3 text-xs font-mono"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] font-extrabold flex items-center justify-center text-[10px]">
                      {idx + 1}
                    </span>
                    <span className="font-bold text-[#171513] dark:text-white">{fbModel}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveFallback(idx, 'up')}
                      disabled={idx === 0}
                      className="p-2 hover:bg-black/5 dark:hover:bg-gray-800 rounded text-[#57524D] dark:text-gray-400 disabled:opacity-30 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFallback(idx, 'down')}
                      disabled={idx === fallbackChain.length - 1}
                      className="p-2 hover:bg-black/5 dark:hover:bg-gray-800 rounded text-[#57524D] dark:text-gray-400 disabled:opacity-30 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromFallback(idx)}
                      className="p-2 hover:bg-red-500/20 text-red-500 rounded cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* COLONNE DROITE (5/12) : BANC D'ESSAI, CLÉS ET HISTORIQUE */}
        <div className="lg:col-span-5 space-y-6">

          {/* BLOC BANC D'ESSAI & VALIDATION SOUVERAINE */}
          <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#FFFDF9] via-white to-[#F8F4EC] dark:from-[#0E1322] dark:via-[#090D18] dark:to-[#070A10] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E0D5] dark:border-gray-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                  <Play className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white font-mono">
                  4. Banc d'Essai & Validation
                </h3>
              </div>
              <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Sécurisé
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10 space-y-2 text-xs text-[#57524D] dark:text-gray-300 font-mono">
              <div className="flex justify-between">
                <span>Modèle Cible :</span>
                <span className="font-extrabold text-[#8A6A12] dark:text-[#D4AF37]">{selectedModel}</span>
              </div>
              <div className="flex justify-between">
                <span>Température :</span>
                <span className="font-bold text-[#171513] dark:text-white">{temperature}</span>
              </div>
              <div className="flex justify-between">
                <span>Coût estimé / msg :</span>
                <span className="font-bold text-[#171513] dark:text-white">~${activeModelDetail.estimatedCostPerMessageUsd.toFixed(4)} USD</span>
              </div>
            </div>

            {/* TEST BUTTON */}
            <button
              type="button"
              onClick={() => handleRunTest(selectedModel, 'default')}
              disabled={isTesting}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-105 text-black font-mono font-black text-xs transition-all cursor-pointer shadow-md flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
            >
              <Play className={`w-4 h-4 fill-current ${isTesting ? 'animate-spin' : ''}`} />
              <span>{isTesting ? 'Exécution des Tests en Cours...' : '🧪 Tester le Modèle Choisi'}</span>
            </button>

            {/* TEST RESULT */}
            {lastTestResult && (
              <div className={`p-4 rounded-2xl border space-y-2.5 text-xs animate-in fade-in ${
                lastTestResult.success 
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300' 
                  : 'bg-red-500/10 border-red-500/30 text-red-800 dark:text-red-300'
              }`}>
                <div className="flex items-center justify-between font-mono font-bold">
                  <span>Résultat du Test :</span>
                  <span>{lastTestResult.success ? '✅ SUCCÈS' : '❌ ÉCHEC'}</span>
                </div>
                
                <div className="flex justify-between font-mono text-[11px]">
                  <span>Latence réponse :</span>
                  <span className="font-bold">{lastTestResult.latencyMs} ms</span>
                </div>

                <div className="flex justify-between font-mono text-[11px]">
                  <span>Appels d'outils (Function Calling) :</span>
                  <span className="font-bold">{lastTestResult.toolCallWorked ? '⚡ VALIDE' : '⚠️ Non testé'}</span>
                </div>

                {lastTestResult.responseText && (
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-black/40 font-sans text-[11px] italic leading-relaxed border border-[#E5E0D5] dark:border-white/10">
                    "{lastTestResult.responseText}"
                  </div>
                )}
              </div>
            )}

            {/* SAVE BUTTON */}
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={!testPassToken || isSavingConfig}
                className={`w-full py-3.5 px-4 rounded-2xl font-mono font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg ${
                  testPassToken
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-900/30 active:scale-95 animate-pulse'
                    : 'bg-gray-200 dark:bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-300 dark:border-gray-700'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isSavingConfig 
                    ? 'Enregistrement en cours...' 
                    : testPassToken 
                    ? '💾 Enregistrer la Configuration du Cerveau' 
                    : '🔒 Requis : Réussir le Test d\'Abord'}
                </span>
              </button>
            </div>
          </div>

          {/* BLOC HISTORIQUE & ROLLBACK */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E0D5] dark:border-gray-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white font-mono">
                  Historique & Rollback
                </h3>
              </div>
              <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">
                {history.length} snapshot(s)
              </span>
            </div>

            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
              {history.length === 0 ? (
                <p className="text-xs text-[#57524D] dark:text-gray-400 italic text-center py-4">
                  Aucun snapshot précédent enregistré.
                </p>
              ) : (
                history.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#141414] border border-[#E5E0D5] dark:border-[#2A2A2A] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 font-mono text-[10px]">
                        <span className="font-bold text-[#8A6A12] dark:text-[#D4AF37] truncate">{log.action}</span>
                        <span className="text-gray-500">• {new Date(log.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <p className="text-[10px] font-mono text-[#57524D] dark:text-gray-400 truncate">
                        Modèle : {log.configSnapshot?.primaryModel} (v{log.configSnapshot?.version})
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRollback(log.id)}
                      className="px-2.5 py-1 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/30 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 text-[10px] font-mono font-bold shrink-0 cursor-pointer active:scale-95 transition-all flex items-center gap-1"
                      title="Restaurer cette version en 1 clic"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Restaurer</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
