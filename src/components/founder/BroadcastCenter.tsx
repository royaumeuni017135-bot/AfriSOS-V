import React, { useState } from 'react';
import { Radio, ShieldCheck, Send } from 'lucide-react';
import { CITY_PRESETS } from '../../data/mockData';

interface BroadcastCenterProps {
  onSendBroadcast: (title: string, message: string, targetCity: string, type: 'alert' | 'system' | 'community') => void;
  broadcastSentSuccess: boolean;
}

export const BroadcastCenter: React.FC<BroadcastCenterProps> = ({
  onSendBroadcast,
  broadcastSentSuccess
}) => {
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastTargetCity, setBroadcastTargetCity] = useState('all');
  const [broadcastType, setBroadcastType] = useState<'alert' | 'system' | 'community'>('alert');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) return;
    onSendBroadcast(broadcastTitle, broadcastMessage, broadcastTargetCity, broadcastType);
    setBroadcastTitle('');
    setBroadcastMessage('');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none max-w-4xl mx-auto">
      
      {/* 1. EN-TÊTE SOUVERAIN DE L'ÉMETTEUR DE DÉCRETS */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <Radio className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 1 · GOUVERNANCE & DÉCRETS
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  DIFFUSION INSTANTANÉE
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Émetteur de Décrets & Directives
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Promulgation de directives impériales et d'alertes majeures répercutées instantanément sur l'espace citoyen.
              </p>
            </div>
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* SUCCESS BANNER */}
      {broadcastSentSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2.5 shadow-sm">
          <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Décret souverain promulgué avec succès à travers l'ensemble du réseau !</span>
        </div>
      )}

      {/* 2. FORMULAIRE DU DÉCRET */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/40 shadow-sm dark:shadow-md space-y-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-mono font-extrabold text-[#57524D] dark:text-gray-300 uppercase">Titre du Décret / Alerte</label>
            <input
              type="text"
              placeholder="Ex: Alerte de Vigilance Majeure — Région Abidjan"
              value={broadcastTitle}
              onChange={(e) => setBroadcastTitle(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-700 text-xs text-[#171513] dark:text-white placeholder-[#8C867E] dark:placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-mono font-extrabold text-[#57524D] dark:text-gray-300 uppercase">Territoire Cible</label>
              <select
                value={broadcastTargetCity}
                onChange={(e) => setBroadcastTargetCity(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-700 text-xs text-[#171513] dark:text-white focus:border-[#D4AF37] focus:outline-none font-mono min-h-[44px] cursor-pointer"
              >
                <option value="all">🌍 Toutes les Villes (Réseau Global)</option>
                {CITY_PRESETS.map((c) => (
                  <option key={c.id} value={c.id}>{c.flag} {c.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono font-extrabold text-[#57524D] dark:text-gray-300 uppercase">Type de Directive</label>
              <select
                value={broadcastType}
                onChange={(e) => setBroadcastType(e.target.value as any)}
                className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-700 text-xs text-[#171513] dark:text-white focus:border-[#D4AF37] focus:outline-none font-mono min-h-[44px] cursor-pointer"
              >
                <option value="alert">🚨 Alerte Critique</option>
                <option value="system">⚡ Note Système</option>
                <option value="community">🛡️ Communauté</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-mono font-extrabold text-[#57524D] dark:text-gray-300 uppercase">Corps du Message Officiel</label>
            <textarea
              rows={4}
              placeholder="Saisissez le texte officiel de la directive souveraine..."
              value={broadcastMessage}
              onChange={(e) => setBroadcastMessage(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-700 text-xs text-[#171513] dark:text-white placeholder-[#8C867E] dark:placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none resize-none"
              required
            />
          </div>

          <button
            type="submit"
            className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer min-h-[46px]"
          >
            <Send className="w-4 h-4 text-black" />
            <span>Promulguer le Décret Souverain</span>
          </button>
        </form>
      </div>

    </div>
  );
};
