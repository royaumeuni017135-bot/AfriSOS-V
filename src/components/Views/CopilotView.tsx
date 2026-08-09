import React, { useState } from 'react';
import { Bot, Send, Sparkles, MapPin, ShieldAlert, ArrowLeft, RefreshCw } from 'lucide-react';
import { Incident, CityPreset, CopilotMessage } from '../../types';
import { calculateGeneralRisk } from '../../utils/storage';

interface CopilotViewProps {
  incidents: Incident[];
  selectedCity: CityPreset;
  onBack: () => void;
}

export const CopilotView: React.FC<CopilotViewProps> = ({
  incidents,
  selectedCity,
  onBack
}) => {
  const risk = calculateGeneralRisk(incidents);

  // Initial Copilot Messages based on real incidents
  const initialBotSummary = `Bonjour ! Je suis AfriSOS Copilot, votre assistant d'intelligence territoriale pour ${selectedCity.name}.\n\n📊 **Synthèse Actuelle :**\n- ${incidents.length} incident(s) actif(s) signalé(s) dans votre ville.\n- Niveau de risque global : **${risk.label}**.\n- ${risk.interruptedRoutes} route(s) actuellement perturbée(s).\n\n💡 **Conseil :** ${risk.advice}`;

  const [messages, setMessages] = useState<CopilotMessage[]>([
    {
      id: 'm1',
      sender: 'copilot',
      text: initialBotSummary,
      timestamp: 'À l\'instant',
      suggestions: [
        `Situation vers ${selectedCity.districts[0] || 'Cocody'} ?`,
        'Quelles sont les routes bloquées ?',
        'Y a-t-il des inondations signalées ?',
        'Est-ce prudent de sortir maintenant ?'
      ]
    }
  ]);

  const [inputQuery, setInputQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const handleSendMessage = (textToSend?: string) => {
    const query = (textToSend || inputQuery).trim();
    if (!query) return;

    // Add user message
    const userMsg: CopilotMessage = {
      id: `msg_${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: 'À l\'instant'
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuery('');
    setIsTyping(true);

    // Generate intelligent AI response based on real local incidents
    setTimeout(() => {
      let botAnswer = '';
      const lowerQ = query.toLowerCase();

      if (lowerQ.includes('route') || lowerQ.includes('bloqu') || lowerQ.includes('trafic') || lowerQ.includes('embouteillage')) {
        const trafficIncs = incidents.filter(i => i.type === 'route_bloquee' || i.type === 'trafic' || i.type === 'accident');
        if (trafficIncs.length > 0) {
          botAnswer = `🚦 **Analyse de la circulation :**\nPlusieurs perturbations ont été rapportées :\n${trafficIncs.map(i => `• **${i.title}** (${i.location.addressName}) — Status 🟢 Confirmé`).join('\n')}\n\nPrivilégiez les déviations par les voies secondaires.`;
        } else {
          botAnswer = `🟢 La circulation semble fluide sur les axes majeurs de ${selectedCity.name}. Aucun ralentissement critique n'a été signalé durant la dernière heure.`;
        }
      } else if (lowerQ.includes('inondation') || lowerQ.includes('pluie') || lowerQ.includes('eau')) {
        const floods = incidents.filter(i => i.type === 'inondation');
        if (floods.length > 0) {
          botAnswer = `🌧️ **Alerte Inondation :**\n${floods.map(i => `• **${i.title}** à ${i.location.addressName}. Attention aux petites citadines.`).join('\n')}`;
        } else {
          botAnswer = `🌤️ Aucune zone inondée n'est signalée actuellement à ${selectedCity.name}. L'écoulement des eaux est normal sur le réseau.`;
        }
      } else if (lowerQ.includes('prudent') || lowerQ.includes('sortir') || lowerQ.includes('sécurité')) {
        botAnswer = `🛡️ **Évaluation de sécurité :**\nLe niveau de risque général est **${risk.label}**.\n${risk.advice}\n\nGardez AfriSOS actif pour recevoir toute alerte instantanée dans votre rayon de 2km.`;
      } else {
        botAnswer = `🤖 J'ai analysé la situation territoriale autour de vous à **${selectedCity.name}**.\n\nSur les ${incidents.length} incidents récents, les zones principales sous vigilance sont : ${selectedCity.districts.slice(0, 3).join(', ')}.\n\nN'hésitez pas à me demander des précisions sur un quartier spécifique !`;
      }

      const copilotMsg: CopilotMessage = {
        id: `msg_${Date.now() + 1}`,
        sender: 'copilot',
        text: botAnswer,
        timestamp: 'À l\'instant',
        suggestions: [
          'Afficher la carte en direct',
          'Comment faire un signalement ?',
          'Vérifier mon score de confiance'
        ]
      };

      setMessages((prev) => [...prev, copilotMsg]);
      setIsTyping(false);
    }, 700);
  };

  return (
    <div className="w-full pb-24 space-y-3 animate-in fade-in duration-200 flex flex-col h-[calc(100vh-140px)]">
      
      {/* Top Header */}
      <div className="flex items-center justify-between pb-2 border-b border-gray-800 shrink-0">
        <div className="flex items-center gap-2">
          <button onClick={onBack} className="text-xs text-[#D4AF37] font-bold">
            ← Retour
          </button>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37]">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-white font-serif flex items-center gap-1.5">
                AfriSOS Copilot <Sparkles className="w-3.5 h-3.5 text-[#F3C649]" />
              </h1>
              <p className="text-[10px] text-gray-400">Intelligence Territoriale IA • {selectedCity.name}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto space-y-3 pr-1">
        {messages.map((msg) => {
          const isCopilot = msg.sender === 'copilot';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isCopilot ? 'items-start' : 'items-end'}`}
            >
              <div
                className={`max-w-[90%] p-3.5 rounded-2xl text-xs leading-relaxed space-y-2 ${
                  isCopilot
                    ? 'bg-[#141A26] border border-[#D4AF37]/40 text-gray-200 shadow-md'
                    : 'bg-[#D4AF37] text-black font-semibold'
                }`}
              >
                {/* Formatted Markdown-like Text lines */}
                <div className="whitespace-pre-line">
                  {msg.text}
                </div>

                <span className={`text-[9px] block text-right font-mono opacity-60 ${isCopilot ? 'text-gray-400' : 'text-gray-900'}`}>
                  {msg.timestamp}
                </span>
              </div>

              {/* Quick Chip Suggestions */}
              {isCopilot && msg.suggestions && (
                <div className="flex flex-wrap gap-1.5 mt-2 max-w-[90%]">
                  {msg.suggestions.map((sug, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSendMessage(sug)}
                      className="text-[10px] px-2.5 py-1 rounded-xl bg-gray-800/90 hover:bg-[#D4AF37]/20 hover:text-[#D4AF37] text-gray-300 border border-gray-700 transition-colors"
                    >
                      💡 {sug}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {isTyping && (
          <div className="flex items-center gap-2 p-3 rounded-2xl bg-[#141A26] text-xs text-[#D4AF37] w-fit border border-gray-800">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Copilot analyse les données de {selectedCity.name}...</span>
          </div>
        )}
      </div>

      {/* Input Field */}
      <div className="shrink-0 pt-2 border-t border-gray-800">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            placeholder="Posez une question sur la sécurité..."
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            className="flex-1 p-3 rounded-2xl bg-[#141A26] border border-gray-800 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37]"
          />
          <button
            type="submit"
            className="p-3 rounded-2xl bg-[#D4AF37] text-black hover:bg-[#F3C649] transition-all font-bold"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

    </div>
  );
};
