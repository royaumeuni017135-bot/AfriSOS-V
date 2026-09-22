import React, { useState } from 'react';
import { Radio, ShieldCheck } from 'lucide-react';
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
    <div className="p-5 sm:p-7 rounded-3xl bg-gradient-to-b from-[#1A1A1A] via-[#0E0E0E] to-[#000000] light:from-[#FFFFFF] light:via-[#FAF7F0] light:to-[#F5F0E6] border-2 border-[#D4AF37]/50 space-y-5 max-w-2xl mx-auto shadow-2xl animate-in fade-in duration-200 text-white light:text-[#171513]">
      <div className="flex items-center gap-2 text-[#D4AF37] light:text-[#A98720]">
        <Radio className="w-6 h-6 animate-pulse" />
        <h2 className="text-base font-black font-serif text-white light:text-[#171513]">
          Émetteur de Décrets et Alertes du Fondateur
        </h2>
      </div>

      <p className="text-xs text-gray-300 light:text-[#57524D] leading-relaxed">
        Promulguez des directives impériales ou des alertes d'urgence transmises instantanément à toutes les boîtes de réception de la communauté AfriSOS.
      </p>

      {broadcastSentSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 light:text-emerald-800 text-xs font-bold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400 light:text-emerald-700" />
          <span>Décret promulgué avec succès à travers tout le réseau !</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-mono font-bold text-gray-300 light:text-[#2B2620]">Titre du Décret / Alerte</label>
          <input
            type="text"
            placeholder="Ex: Alerte de Sécurité Majeure - Abidjan"
            value={broadcastTitle}
            onChange={(e) => setBroadcastTitle(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#78716C] focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-mono font-bold text-gray-300 light:text-[#2B2620]">Ville Cible</label>
            <select
              value={broadcastTargetCity}
              onChange={(e) => setBroadcastTargetCity(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] focus:border-[#D4AF37] focus:outline-none font-mono min-h-[44px]"
            >
              <option value="all" className="bg-[#1A1A1A] light:bg-[#FFFFFF] text-white light:text-[#171513]">🌍 Toutes les Villes (Réseau Global)</option>
              {CITY_PRESETS.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#1A1A1A] light:bg-[#FFFFFF] text-white light:text-[#171513]">{c.flag} {c.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-mono font-bold text-gray-300 light:text-[#2B2620]">Type de Directive</label>
            <select
              value={broadcastType}
              onChange={(e) => setBroadcastType(e.target.value as any)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] focus:border-[#D4AF37] focus:outline-none font-mono min-h-[44px]"
            >
              <option value="alert" className="bg-[#1A1A1A] light:bg-[#FFFFFF] text-white light:text-[#171513]">🚨 Alerte Critique</option>
              <option value="system" className="bg-[#1A1A1A] light:bg-[#FFFFFF] text-white light:text-[#171513]">⚡ Note Système</option>
              <option value="community" className="bg-[#1A1A1A] light:bg-[#FFFFFF] text-white light:text-[#171513]">🛡️ Communauté</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-mono font-bold text-gray-300 light:text-[#2B2620]">Message Officiel</label>
          <textarea
            rows={4}
            placeholder="Saisissez le texte officiel du décret..."
            value={broadcastMessage}
            onChange={(e) => setBroadcastMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#78716C] focus:border-[#D4AF37] focus:outline-none resize-none"
            required
          />
        </div>

        <button
          type="submit"
          className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-xl hover:brightness-110 active:scale-[0.99] transition-all"
        >
          <Radio className="w-4 h-4" />
          <span>Promulguer le Décret Souverain</span>
        </button>
      </form>
    </div>
  );
};
