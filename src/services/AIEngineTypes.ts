export type AIProviderId = 'gemini' | 'openai' | 'anthropic';

export type AIModelFamily = 'Pro' | 'Flash' | 'Lite' | 'Preview';

export interface AIModelInfo {
  id: string;
  name: string;
  provider: AIProviderId;
  family: AIModelFamily;
  supportsText: boolean;
  supportsTools: boolean;
  isNew?: boolean;
  description?: string;
  estimatedCostPerMessageUsd: number; // Cost estimate per query in USD
}

export interface AIEngineConfig {
  primaryProvider: AIProviderId;
  primaryModel: string;
  defaultModel?: string; // Modèle de secours général
  conversationModel?: string; // Discussion libre avec Raphaël
  territoryAnalysisModel?: string; // Analyse de zone/quartier, getRiskIndex, getNeighborhoodStatus
  photoAnalysisModel?: string; // Analyse d'image/photo
  fallbackChain: string[];
  temperature: number; // e.g. 0.2 to 0.7
  updatedAt: string;
  updatedBy: string;
  version: number;
}

export interface AIProviderStatus {
  id: AIProviderId;
  name: string;
  configured: boolean;
  maskedKey: string;
  activeModelCount: number;
  status: 'ACTIVE' | 'READY' | 'MISSING_KEY' | 'ERROR' | 'UNPLUGGED';
  plugged?: boolean;
  note?: string;
}

export interface AIEngineTestResult {
  success: boolean;
  provider: AIProviderId;
  model: string;
  responseText: string;
  latencyMs: number;
  toolCallWorked: boolean;
  error?: string;
  testedAt: string;
}

export interface AIEngineHistoryLog {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  configSnapshot: AIEngineConfig;
}
