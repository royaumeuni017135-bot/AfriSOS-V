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
  Info
} from 'lucide-react';
import { AIEngineService } from '../../services/AIEngineService';
import { 
  AIEngineConfig, 
  AIModelInfo, 
  AIProviderStatus, 
  AIEngineTestResult, 
  AIEngineHistoryLog,
  AIProviderId 
} from '../../services/AIEngineTypes';

const SUPER_FOUNDER_EMAIL = 'jhs.kmj7@gmail.com';

export const RaphaelEngineCenter: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshingModels, setRefreshingModels] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Engine state
  const [config, setConfig] = useState<AIEngineConfig>({
    primaryProvider: 'gemini',
    primaryModel: 'gemini-3.8-flash',
    fallbackChain: ['gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-3.7-flash'],
    temperature: 0.7,
    updatedAt: new Date().toISOString(),
    updatedBy: SUPER_FOUNDER_EMAIL,
    version: 1
  });

  const [providers, setProviders] = useState<AIProviderStatus[]>([]);
  const [models, setModels] = useState<AIModelInfo[]>([]);
  const [history, setHistory] = useState<AIEngineHistoryLog[]>([]);

  // Selected values in form
  const [selectedProvider, setSelectedProvider] = useState<AIProviderId>('gemini');
  const [selectedModel, setSelectedModel] = useState<string>('gemini-3.8-flash');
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

  // Load initial engine state
  const loadEngineState = async (forceRefresh: boolean = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await AIEngineService.getEngineState(SUPER_FOUNDER_EMAIL);
      if (data.success) {
        setConfig(data.config);
        setSelectedProvider(data.config.primaryProvider);
        setSelectedModel(data.config.primaryModel);
        setTemperature(data.config.temperature);
        setFallbackChain(data.config.fallbackChain || []);
        setProviders(data.providers || []);
        setModels(data.models || []);
        setHistory(data.history || []);
      } else {
        setErrorMsg(data.error || 'Impossible de charger l\'état du moteur AI');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur de communication avec le serveur');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEngineState();
  }, []);

  const handleRefreshModels = async () => {
    setRefreshingModels(true);
    try {
      const res = await AIEngineService.listModels(SUPER_FOUNDER_EMAIL, true);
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

  // Run test on current selected model
  const handleRunTest = async () => {
    setIsTesting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setLastTestResult(null);

    const testRes = await AIEngineService.testModel(
      SUPER_FOUNDER_EMAIL,
      selectedProvider,
      selectedModel,
      temperature
    );

    setIsTesting(false);
    setLastTestResult(testRes);

    if (testRes.success) {
      const token = `token_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setTestToken(token);
      setSuccessMsg(`✅ Test réussi en ${testRes.latencyMs}ms ! Enregistrement maintenant débloqué.`);
    } else {
      setTestToken(null);
      setErrorMsg(`❌ Le test du modèle a échoué : ${testRes.error || 'Erreur inconnue'}. L'enregistrement est bloqué.`);
    }
  };

  // Save new configuration (only allowed if test token exists)
  const handleSaveConfig = async () => {
    if (!testPassToken || !lastTestResult?.success) {
      setErrorMsg('⚠️ Enregistrement refusé : Vous devez d\'abord exécuter et réussir le test du modèle !');
      return;
    }

    setIsSavingConfig(true);
    setErrorMsg(null);

    const newConfig: AIEngineConfig = {
      primaryProvider: selectedProvider,
      primaryModel: selectedModel,
      fallbackChain,
      temperature,
      updatedAt: new Date().toISOString(),
      updatedBy: SUPER_FOUNDER_EMAIL,
      version: config.version + 1
    };

    const res = await AIEngineService.saveConfig(SUPER_FOUNDER_EMAIL, newConfig, testPassToken);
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
    const res = await AIEngineService.rollbackConfig(SUPER_FOUNDER_EMAIL, historyId);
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

    const res = await AIEngineService.updateKeys(SUPER_FOUNDER_EMAIL, {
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
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* HEADER BANNER */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-[#0E0E0E] via-[#141414] to-[#0A0A0A] light:from-[#FFFFFF] light:via-[#FDFBF7] light:to-[#FFFFFF] border border-[#D4AF37]/30 light:border-[#E5DFD5] shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Cpu className="w-40 h-40 text-[#D4AF37]" />
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-widest bg-[#D4AF37]/20 text-[#D4AF37] light:bg-[#8C7322]/15 light:text-[#8C7322] border border-[#D4AF37]/40">
                Pôle Moteur Souverain
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Version {config.version} Active
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black font-serif text-white light:text-[#171513] tracking-tight flex items-center gap-2">
              <span>Moteur Intelligence Raphaël</span>
              <Sparkles className="w-6 h-6 text-[#D4AF37]" />
            </h1>
            <p className="text-xs text-gray-400 light:text-[#57524D] max-w-2xl leading-relaxed">
              Pilotez le cerveau IA de l'assistant : sélectionnez le modèle principal, ajustez la température, gérez les fournisseurs (Gemini, OpenAI, Anthropic), testez les appels d'outils et gérez le retour en arrière.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleRefreshModels}
              disabled={refreshingModels}
              className="px-3.5 py-2 rounded-xl bg-[#1A1A1A] light:bg-[#F3EFE6] hover:bg-gray-800 text-xs font-mono font-bold text-gray-300 light:text-[#171513] border border-[#2A2A2A] light:border-[#E5DFD5] transition-all flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50 shadow-sm"
              title="Interroge ai.models.list() pour découvrir les nouveaux modèles en direct"
            >
              <RefreshCw className={`w-4 h-4 text-[#D4AF37] ${refreshingModels ? 'animate-spin' : ''}`} />
              <span>{refreshingModels ? 'Découverte...' : 'Actualiser Modèles'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ALERT BANNERS */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 light:text-red-800 text-xs font-semibold flex items-center gap-3 animate-in slide-in-from-top">
          <AlertTriangle className="w-5 h-5 shrink-0 text-red-400" />
          <span className="flex-1">{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 light:text-emerald-800 text-xs font-semibold flex items-center gap-3 animate-in slide-in-from-top">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
          <span className="flex-1">{successMsg}</span>
        </div>
      )}

      {/* PROVIDER STATUS SUMMARY CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {providers.map((p) => {
          const isActive = config.primaryProvider === p.id;
          return (
            <div 
              key={p.id}
              className={`p-4 rounded-2xl border transition-all ${
                isActive 
                  ? 'bg-[#141414] light:bg-[#FFFFFF] border-[#D4AF37] shadow-lg shadow-[#D4AF37]/10' 
                  : 'bg-[#0A0A0A] light:bg-[#FDFBF7] border-[#2A2A2A] light:border-[#E5DFD5] opacity-85'
              }`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-white/5 light:border-black/5">
                <div className="flex items-center gap-2">
                  <Server className={`w-4 h-4 ${isActive ? 'text-[#D4AF37]' : 'text-gray-400'}`} />
                  <span className="font-bold text-sm text-white light:text-[#171513]">{p.name}</span>
                </div>
                {isActive ? (
                  <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#8C7322] border border-[#D4AF37]/30">
                    SOUVERAIN (PRINCIPAL)
                  </span>
                ) : p.configured ? (
                  <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                    PRÊT À BRANCHER
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                    CLÉ REQUISE
                  </span>
                )}
              </div>

              <div className="pt-3 space-y-1.5 text-xs text-gray-400 light:text-[#57524D]">
                <div className="flex justify-between font-mono text-[11px]">
                  <span>Clé API Côté Serveur :</span>
                  <span className="font-bold text-gray-200 light:text-[#171513]">{p.maskedKey}</span>
                </div>
                <div className="flex justify-between font-mono text-[11px]">
                  <span>Modèles Dispo :</span>
                  <span className="font-bold text-[#D4AF37] light:text-[#8C7322]">{p.activeModelCount} modèle(s)</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* MAIN CONFIGURATION GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT 7 COLS: MODEL SELECTOR & TEMPERATURE */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* SECTION 1: PRIMARY MODEL SELECTION */}
          <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#2A2A2A] light:border-[#E5DFD5] space-y-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-gray-800 light:border-[#E5DFD5]">
              <div className="flex items-center gap-2">
                <Cpu className="w-5 h-5 text-[#D4AF37]" />
                <h2 className="text-sm font-black uppercase tracking-wider text-white light:text-[#171513]">
                  1. Modèle Cerveau Principal
                </h2>
              </div>
              <span className="text-[10px] font-mono text-gray-400 light:text-gray-500">
                Fournisseur : {selectedProvider.toUpperCase()}
              </span>
            </div>

            {/* Provider Radio Tabs */}
            <div className="flex items-center gap-2 p-1 bg-[#141414] light:bg-[#F3EFE6] rounded-2xl border border-[#2A2A2A] light:border-[#E5DFD5]">
              <button
                type="button"
                onClick={() => { setSelectedProvider('gemini'); setTestToken(null); }}
                className={`flex-1 py-2 px-3 rounded-xl font-mono text-xs font-extrabold transition-all cursor-pointer ${
                  selectedProvider === 'gemini'
                    ? 'bg-[#D4AF37] text-black shadow-md'
                    : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
                }`}
              >
                Google Gemini (Actif)
              </button>
              <button
                type="button"
                onClick={() => { setSelectedProvider('openai'); setTestToken(null); }}
                className={`flex-1 py-2 px-3 rounded-xl font-mono text-xs font-extrabold transition-all cursor-pointer ${
                  selectedProvider === 'openai'
                    ? 'bg-[#D4AF37] text-black shadow-md'
                    : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
                }`}
              >
                OpenAI GPT (Prêt)
              </button>
              <button
                type="button"
                onClick={() => { setSelectedProvider('anthropic'); setTestToken(null); }}
                className={`flex-1 py-2 px-3 rounded-xl font-mono text-xs font-extrabold transition-all cursor-pointer ${
                  selectedProvider === 'anthropic'
                    ? 'bg-[#D4AF37] text-black shadow-md'
                    : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
                }`}
              >
                Anthropic Claude (Prêt)
              </button>
            </div>

            {/* Available Models List for Provider */}
            <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
              {models
                .filter(m => m.provider === selectedProvider)
                .map((m) => {
                  const isSelected = selectedModel === m.id;
                  return (
                    <div
                      key={m.id}
                      onClick={() => { setSelectedModel(m.id); setTestToken(null); }}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-[#D4AF37]/15 light:bg-[#D4AF37]/10 border-[#D4AF37] shadow-md'
                          : 'bg-[#141414] light:bg-[#FBF9F4] border-[#2A2A2A] light:border-[#E5DFD5] hover:border-gray-700'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-white light:text-[#171513] font-mono">
                            {m.name}
                          </span>
                          <span className={`px-2 py-0.2 rounded text-[9px] font-mono font-bold ${
                            m.family === 'Pro' 
                              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                              : m.family === 'Flash'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : m.family === 'Preview'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          }`}>
                            {m.family}
                          </span>
                          {m.isNew && (
                            <span className="px-2 py-0.2 rounded text-[9px] font-black font-mono bg-rose-500 text-white animate-pulse shadow-sm">
                              ✨ Nouveau
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-400 light:text-[#6B6661] truncate">
                          {m.description || `Modèle IA ${m.family} pour réponse générale et sécurité`}
                        </p>
                      </div>

                      <div className="text-right shrink-0 flex flex-col items-end gap-1 font-mono text-[10px]">
                        <span className="text-[#D4AF37] light:text-[#8C7322] font-extrabold">
                          ~${m.estimatedCostPerMessageUsd.toFixed(4)} / msg
                        </span>
                        <span className="text-gray-500 light:text-gray-600">
                          {m.supportsTools ? '⚡ Outils Actifs' : 'Texte seul'}
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* SECTION 2: TEMPERATURE CONTROL */}
          <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#2A2A2A] light:border-[#E5DFD5] space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-gray-800 light:border-[#E5DFD5]">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-[#D4AF37]" />
                <h2 className="text-sm font-black uppercase tracking-wider text-white light:text-[#171513]">
                  2. Température Cognitive ({temperature})
                </h2>
              </div>
              <span className="text-xs font-mono font-bold text-[#D4AF37] light:text-[#8C7322]">
                {temperature <= 0.3 ? '🛡️ Sécurité & Faits Stricts' : temperature <= 0.7 ? '💬 Conversation Équilibrée' : '🎨 Créativité'}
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
                className="w-full accent-[#D4AF37] h-2 bg-gray-800 light:bg-gray-200 rounded-lg cursor-pointer"
              />

              {/* Quick Presets Buttons */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => { setTemperature(0.2); setTestToken(null); }}
                  className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold transition-all cursor-pointer ${
                    temperature === 0.2
                      ? 'bg-[#D4AF37] text-black font-extrabold'
                      : 'bg-[#141414] light:bg-[#F3EFE6] text-gray-300 light:text-[#171513] hover:bg-gray-800'
                  }`}
                >
                  🛡️ 0.2 (Sécurité)
                </button>
                <button
                  type="button"
                  onClick={() => { setTemperature(0.7); setTestToken(null); }}
                  className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold transition-all cursor-pointer ${
                    temperature === 0.7
                      ? 'bg-[#D4AF37] text-black font-extrabold'
                      : 'bg-[#141414] light:bg-[#F3EFE6] text-gray-300 light:text-[#171513] hover:bg-gray-800'
                  }`}
                >
                  💬 0.7 (Conversation)
                </button>
                <button
                  type="button"
                  onClick={() => { setTemperature(0.9); setTestToken(null); }}
                  className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold transition-all cursor-pointer ${
                    temperature === 0.9
                      ? 'bg-[#D4AF37] text-black font-extrabold'
                      : 'bg-[#141414] light:bg-[#F3EFE6] text-gray-300 light:text-[#171513] hover:bg-gray-800'
                  }`}
                >
                  🎨 0.9 (Créatif)
                </button>
              </div>
            </div>
          </div>

          {/* SECTION 3: FALLBACK CHAIN ORDERING */}
          <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#2A2A2A] light:border-[#E5DFD5] space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-gray-800 light:border-[#E5DFD5]">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#D4AF37]" />
                <h2 className="text-sm font-black uppercase tracking-wider text-white light:text-[#171513]">
                  3. Chaîne des Modèles de Secours ({fallbackChain.length})
                </h2>
              </div>
              <span className="text-[10px] font-mono text-gray-400 light:text-gray-500">
                Ordre de priorité en cas d'indisponibilité
              </span>
            </div>

            <p className="text-xs text-gray-400 light:text-[#57524D]">
              Si le modèle principal échoue (503 / 429 / timeout 20s), Raphaël bascule automatiquement dans l'ordre de cette chaîne avant le moteur local souverain.
            </p>

            <div className="space-y-2">
              {fallbackChain.map((fbModel, idx) => (
                <div 
                  key={idx}
                  className="p-3 rounded-2xl bg-[#141414] light:bg-[#FBF9F4] border border-[#2A2A2A] light:border-[#E5DFD5] flex items-center justify-between gap-3 text-xs font-mono"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] font-extrabold flex items-center justify-center text-[10px]">
                      {idx + 1}
                    </span>
                    <span className="font-bold text-white light:text-[#171513]">{fbModel}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveFallback(idx, 'up')}
                      disabled={idx === 0}
                      className="p-1 hover:bg-gray-800 rounded text-gray-400 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFallback(idx, 'down')}
                      disabled={idx === fallbackChain.length - 1}
                      className="p-1 hover:bg-gray-800 rounded text-gray-400 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromFallback(idx)}
                      className="p-1 hover:bg-red-500/20 text-red-400 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* RIGHT 5 COLS: TEST SUITE, API KEYS & AUDIT ROLLBACK */}
        <div className="lg:col-span-5 space-y-6">

          {/* TEST & REGISTRATION GATE CARD */}
          <div className="p-5 rounded-3xl bg-gradient-to-b from-[#141414] to-[#0A0A0A] light:from-[#FFFFFF] light:to-[#FDFBF7] border border-[#D4AF37]/40 light:border-[#E5DFD5] space-y-5 shadow-2xl relative">
            
            <div className="flex items-center justify-between pb-3 border-b border-gray-800 light:border-[#E5DFD5]">
              <div className="flex items-center gap-2">
                <Play className="w-5 h-5 text-[#D4AF37]" />
                <h2 className="text-sm font-black uppercase tracking-wider text-white light:text-[#171513]">
                  4. Test & Enregistrement
                </h2>
              </div>
              <span className="text-[10px] font-mono font-bold text-emerald-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Sécurisé
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#F3EFE6] border border-[#2A2A2A] light:border-[#E5DFD5] space-y-2 text-xs text-gray-300 light:text-[#171513]">
              <div className="flex justify-between font-mono">
                <span className="text-gray-400">Modèle Cible :</span>
                <span className="font-extrabold text-[#D4AF37] light:text-[#8C7322]">{selectedModel}</span>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-gray-400">Température :</span>
                <span className="font-bold">{temperature}</span>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-gray-400">Coût estimé / msg :</span>
                <span className="font-bold">~${activeModelDetail.estimatedCostPerMessageUsd.toFixed(4)} USD</span>
              </div>
            </div>

            {/* RUN TEST BUTTON */}
            <button
              type="button"
              onClick={handleRunTest}
              disabled={isTesting}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#E6C65A] to-[#D4AF37] hover:brightness-110 text-black font-mono font-black text-xs transition-all cursor-pointer shadow-lg shadow-[#D4AF37]/20 flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
            >
              <Play className={`w-4 h-4 fill-current ${isTesting ? 'animate-spin' : ''}`} />
              <span>{isTesting ? 'Exécution des Tests en Cours...' : '🧪 Tester le Modèle Choisi'}</span>
            </button>

            {/* TEST RESULTS DISPLAY */}
            {lastTestResult && (
              <div className={`p-4 rounded-2xl border space-y-2.5 text-xs animate-in fade-in ${
                lastTestResult.success 
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300 light:text-emerald-900' 
                  : 'bg-red-500/10 border-red-500/40 text-red-300 light:text-red-900'
              }`}>
                <div className="flex items-center justify-between font-mono font-bold">
                  <span>Résultat du Test :</span>
                  <span>{lastTestResult.success ? '✅ SUCCÈS' : '❌ ÉCHEC'}</span>
                </div>
                
                <div className="flex justify-between font-mono text-[11px] opacity-90">
                  <span>Temps de réponse (Latence) :</span>
                  <span className="font-bold">{lastTestResult.latencyMs} ms</span>
                </div>

                <div className="flex justify-between font-mono text-[11px] opacity-90">
                  <span>Appels d'outils (Function Calling) :</span>
                  <span className="font-bold">{lastTestResult.toolCallWorked ? '⚡ VALIDE' : '⚠️ Non testé'}</span>
                </div>

                {lastTestResult.responseText && (
                  <div className="p-2.5 rounded-xl bg-black/40 light:bg-white/60 font-sans text-[11px] italic leading-relaxed border border-white/10">
                    "{lastTestResult.responseText}"
                  </div>
                )}
              </div>
            )}

            {/* SAVE CONFIG BUTTON (Only enabled when testPassToken is set!) */}
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={!testPassToken || isSavingConfig}
                className={`w-full py-3.5 px-4 rounded-2xl font-mono font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xl ${
                  testPassToken
                    ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-900/30 active:scale-95 animate-pulse'
                    : 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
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

              {!testPassToken && (
                <p className="text-[10px] text-gray-400 light:text-gray-500 italic text-center">
                  *Sécurité : L'enregistrement n'est autorisé que si le test préalable passe. Sinon, l'ancien modèle est conservé.
                </p>
              )}
            </div>

          </div>

          {/* SECTION 4: API KEYS MANAGEMENT */}
          <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#2A2A2A] light:border-[#E5DFD5] space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-gray-800 light:border-[#E5DFD5]">
              <div className="flex items-center gap-2">
                <Key className="w-5 h-5 text-[#D4AF37]" />
                <h2 className="text-sm font-black uppercase tracking-wider text-white light:text-[#171513]">
                  Clés API & Secrets Serveur
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowKeyForm(!showKeyForm)}
                className="text-xs text-[#D4AF37] font-mono font-bold hover:underline cursor-pointer"
              >
                {showKeyForm ? 'Masquer' : 'Modifier Clés'}
              </button>
            </div>

            <p className="text-xs text-gray-400 light:text-[#57524D] leading-relaxed">
              Les clés API sont stockées uniquement côté serveur et dans les secrets sécurisés GCP/Firebase. Elles ne sont **jamais renvoyées au navigateur** (affichage masqué ••••1234).
            </p>

            {showKeyForm && (
              <form onSubmit={handleSaveApiKeys} className="space-y-3 pt-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-gray-300 light:text-gray-700">Clé Gemini (process.env.GEMINI_API_KEY) :</label>
                  <input
                    type="password"
                    placeholder="Entrer nouvelle clé Gemini API..."
                    value={geminiKeyInput}
                    onChange={(e) => setGeminiKeyInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#141414] light:bg-[#F3EFE6] border border-[#2A2A2A] light:border-[#E5DFD5] text-xs font-mono text-white light:text-[#171513] focus:border-[#D4AF37] outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-gray-300 light:text-gray-700">Clé OpenAI GPT (process.env.OPENAI_API_KEY) :</label>
                  <input
                    type="password"
                    placeholder="sk-..."
                    value={openaiKeyInput}
                    onChange={(e) => setOpenaiKeyInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#141414] light:bg-[#F3EFE6] border border-[#2A2A2A] light:border-[#E5DFD5] text-xs font-mono text-white light:text-[#171513] focus:border-[#D4AF37] outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-gray-300 light:text-gray-700">Clé Anthropic Claude (process.env.ANTHROPIC_API_KEY) :</label>
                  <input
                    type="password"
                    placeholder="sk-ant-..."
                    value={anthropicKeyInput}
                    onChange={(e) => setAnthropicKeyInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#141414] light:bg-[#F3EFE6] border border-[#2A2A2A] light:border-[#E5DFD5] text-xs font-mono text-white light:text-[#171513] focus:border-[#D4AF37] outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSavingKeys}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#D4AF37] text-black font-mono font-bold text-xs hover:brightness-110 cursor-pointer active:scale-95 transition-all"
                >
                  {isSavingKeys ? 'Enregistrement...' : '🔒 Mettre à Jour les Clés Côté Serveur'}
                </button>
              </form>
            )}
          </div>

          {/* SECTION 5: HISTOIQUE & ROLLBACK EN 1 CLIC */}
          <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#2A2A2A] light:border-[#E5DFD5] space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-gray-800 light:border-[#E5DFD5]">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-[#D4AF37]" />
                <h2 className="text-sm font-black uppercase tracking-wider text-white light:text-[#171513]">
                  Historique & Rollback
                </h2>
              </div>
              <span className="text-[10px] font-mono text-gray-400">
                {history.length} journalisation(s)
              </span>
            </div>

            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {history.length === 0 ? (
                <p className="text-xs text-gray-500 italic text-center py-4">
                  Aucun changement de configuration enregistré pour le moment.
                </p>
              ) : (
                history.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-2xl bg-[#141414] light:bg-[#FBF9F4] border border-[#2A2A2A] light:border-[#E5DFD5] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 font-mono text-[10px]">
                        <span className="font-bold text-[#D4AF37] light:text-[#8C7322] truncate">{log.action}</span>
                        <span className="text-gray-500">• {new Date(log.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <p className="text-[10px] font-mono text-gray-400 light:text-[#57524D] truncate">
                        Modèle : {log.configSnapshot?.primaryModel} (v{log.configSnapshot?.version})
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRollback(log.id)}
                      className="px-2.5 py-1 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/30 text-[#D4AF37] light:text-[#8C7322] border border-[#D4AF37]/40 text-[10px] font-mono font-bold shrink-0 cursor-pointer active:scale-95 transition-all flex items-center gap-1"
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
