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
import { auth } from '../../config/firebase';
import { 
  AIEngineConfig, 
  AIModelInfo, 
  AIProviderStatus, 
  AIEngineTestResult, 
  AIEngineHistoryLog,
  AIProviderId 
} from '../../services/AIEngineTypes';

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
      const data = await AIEngineService.getEngineState(currentUserEmail);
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

  // Run test on current selected model
  const handleRunTest = async () => {
    setIsTesting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setLastTestResult(null);

    const testRes = await AIEngineService.testModel(
      currentUserEmail,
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

      {/* 3. CONFIGURATION CENTRALE (MODÈLE, TEMPÉRATURE, SECIENT DE SECOURS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* COLONNE GAUCHE (7/12) : CHOIX DU MODÈLE ET TEMPÉRATURE */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* BLOC MODÈLE PRINCIPAL */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-md space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E0D5] dark:border-gray-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]">
                  <Cpu className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white font-mono">
                  1. Modèle Cerveau Principal
                </h3>
              </div>
              <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">
                Fournisseur : {selectedProvider.toUpperCase()}
              </span>
            </div>

            {/* Provider Tabs */}
            <div className="flex items-center gap-2 p-1 bg-[#FAF7F0] dark:bg-[#141414] rounded-2xl border border-[#E5E0D5] dark:border-[#2A2A2A]">
              <button
                type="button"
                onClick={() => { setSelectedProvider('gemini'); setTestToken(null); }}
                className={`flex-1 py-2 px-3 rounded-xl font-mono text-xs font-extrabold transition-all cursor-pointer ${
                  selectedProvider === 'gemini'
                    ? 'bg-[#D4AF37] text-black shadow-md'
                    : 'text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
                }`}
              >
                Google Gemini (Officiel Actif)
              </button>
              <button
                type="button"
                disabled
                className="flex-1 py-2 px-3 rounded-xl font-mono text-xs font-bold opacity-50 cursor-not-allowed text-gray-400 bg-gray-100 dark:bg-gray-900/40 border border-[#E5E0D5] dark:border-gray-800"
                title="Fournisseur préparé dans l'architecture mais non prioritaire"
              >
                OpenAI GPT (Standby)
              </button>
            </div>

            {/* Available Models List */}
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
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
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37] shadow-sm'
                          : 'bg-[#FAF7F0] dark:bg-[#141414] border-[#E5E0D5] dark:border-[#2A2A2A] hover:border-[#D4AF37]/50'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-[#171513] dark:text-white font-mono">
                            {m.name}
                          </span>
                          <span className={`px-2 py-0.2 rounded text-[9px] font-mono font-bold ${
                            m.family === 'Pro' 
                              ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                              : m.family === 'Flash'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          }`}>
                            {m.family}
                          </span>
                          {m.isNew && (
                            <span className="px-2 py-0.2 rounded text-[9px] font-black font-mono bg-rose-500 text-white shadow-sm">
                              ✨ Nouveau
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#57524D] dark:text-gray-400 truncate">
                          {m.description || `Modèle IA ${m.family} haute fidélité pour réaction et analyse sécurité`}
                        </p>
                      </div>

                      <div className="text-right shrink-0 flex flex-col items-end gap-1 font-mono text-[10px]">
                        <span className="text-[#8A6A12] dark:text-[#D4AF37] font-extrabold">
                          ~${m.estimatedCostPerMessageUsd.toFixed(4)} / msg
                        </span>
                        <span className="text-[#57524D] dark:text-gray-500 font-semibold">
                          {m.supportsTools ? '⚡ Outils Actifs' : 'Texte seul'}
                        </span>
                      </div>
                    </div>
                  );
                })}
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
                className="w-full accent-[#D4AF37] h-2 bg-gray-200 dark:bg-gray-800 rounded-lg cursor-pointer"
              />

              <div className="flex items-center gap-2 pt-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => { setTemperature(0.2); setTestToken(null); }}
                  className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold transition-all cursor-pointer ${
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
                  className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold transition-all cursor-pointer ${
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
                  className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold transition-all cursor-pointer ${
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
                      className="p-1 hover:bg-black/5 dark:hover:bg-gray-800 rounded text-[#57524D] dark:text-gray-400 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFallback(idx, 'down')}
                      disabled={idx === fallbackChain.length - 1}
                      className="p-1 hover:bg-black/5 dark:hover:bg-gray-800 rounded text-[#57524D] dark:text-gray-400 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromFallback(idx)}
                      className="p-1 hover:bg-red-500/20 text-red-500 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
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
              onClick={handleRunTest}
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
