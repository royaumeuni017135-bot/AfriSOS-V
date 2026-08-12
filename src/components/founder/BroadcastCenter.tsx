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
    <div className="p-5 sm:p-7 rounded-3xl bg-gradient-to-b from-[#1A1A1A] via-[#121212] to-[#000000] border-2 border-[#D4AF37]/50 space-y-5 max-w-2xl mx-auto shadow-2xl animate-in fade-in duration-200 text-white">
      <div className="flex items-center gap-2 text-[#D4AF37]">
        <Radio className="w-6 h-6 animate-pulse" />
        <h2 className="text-base font-black font-serif">
          Émetteur de Décrets et Alertes du Fondateur
        </h2>
      </div>

      <p className="text-xs text-gray-300 leading-relaxed">
        Promulguez des directives impériales ou des alertes d'urgence transmises instantanément à toutes les boîtes de réception de la communauté AfriSOS.
      </p>

      {broadcastSentSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-xs font-bold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Décret promulgué avec succès à travers tout le réseau !</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-mono font-bold text-gray-300">Titre du Décret / Alerte</label>
          <input
            type="text"
            placeholder="Ex: Alerte de Sécurité Majeure - Abidjan"
            value={broadcastTitle}
            onChange={(e) => setBroadcastTitle(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-mono font-bold text-gray-300">Ville Cible</label>
            <select
              value={broadcastTargetCity}
              onChange={(e) => setBroadcastTargetCity(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white focus:border-[#D4AF37] focus:outline-none font-mono"
            >
              <option value="all">🌍 Toutes les Villes (Réseau Global)</option>
              {CITY_PRESETS.map((c) => (
                <option key={c.id} value={c.id}>{c.flag} {c.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-mono font-bold text-gray-300">Type de Directive</label>
            <select
              value={broadcastType}
              onChange={(e) => setBroadcastType(e.target.value as any)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white focus:border-[#D4AF37] focus:outline-none font-mono"
            >
              <option value="alert">🚨 Alerte Critique</option>
              <option value="system">⚡ Note Système</option>
              <option value="community">🛡️ Communauté</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-mono font-bold text-gray-300">Message Officiel</label>
          <textarea
            rows={4}
            placeholder="Saisissez le texte officiel du décret..."
            value={broadcastMessage}
            onChange={(e) => setBroadcastMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none resize-none"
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
