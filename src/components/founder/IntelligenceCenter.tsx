import React from 'react';
import { Sparkles, TrendingUp, AlertTriangle, ShieldCheck, Cpu } from 'lucide-react';

export const IntelligenceCenter: React.FC = () => {
  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      
      {/* Intelligence Header */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-[#1E160B] via-[#111722] to-[#0A0D14] border border-[#D4AF37]/40 space-y-3 shadow-xl">
        <div className="flex items-center gap-2 text-[#D4AF37]">
          <Sparkles className="w-5 h-5 animate-pulse" />
          <h3 className="text-sm font-black text-white font-serif uppercase tracking-wider">
            AfriSOS Intelligence — Analyse Prédictive & Tendances Réseau
          </h3>
        </div>
        <p className="text-xs text-gray-300 leading-relaxed">
          Moteur d'analyse comportementale et spatiale basé sur l'IA d'AfriSOS. Détecte les anomalies de trafic, les zones à risque et les signaux faibles pour le Fondateur.
        </p>
      </div>

      {/* Insights Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        
        <div className="p-4 rounded-2xl bg-[#0B0F18] border border-gray-800 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-[#D4AF37]">
            <span className="flex items-center gap-1.5"><TrendingUp className="w-4 h-4" /> Tendance Détectée</span>
            <span className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full text-[9px]">Signal Faible</span>
          </div>
          <h4 className="text-sm font-extrabold text-white">Hausse des signalements routiers (Abidjan - Cocody)</h4>
          <p className="text-xs text-gray-300 leading-relaxed">
            Une augmentation de 24% des incidents liés aux nids-de-poule et aux ralentissements a été observée entre 07h et 09h.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#0B0F18] border border-gray-800 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-emerald-400">
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" /> Stabilité Réseau</span>
            <span className="bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full text-[9px]">Optimal</span>
          </div>
          <h4 className="text-sm font-extrabold text-white">Zone de Dakar - Activité nominale</h4>
          <p className="text-xs text-gray-300 leading-relaxed">
            Le réseau de sentinelles de Dakar présente un taux de confirmation de 99.4%, garantissant une fiabilité maximale des alertes.
          </p>
        </div>

      </div>

    </div>
  );
};
