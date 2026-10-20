import React, { useState, useEffect } from 'react';
import { Globe, Lock, CheckCircle2, Shield, RefreshCw } from 'lucide-react';
import { LanguageConfigService, LanguageItem } from '../../services/LanguageConfigService';

export const LanguageManagerCenter: React.FC = () => {
  const [languages, setLanguages] = useState<LanguageItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsub = LanguageConfigService.subscribeLanguages((list) => {
      setLanguages(list);
    });
    return () => unsub();
  }, []);

  const handleToggleStatus = async (item: LanguageItem) => {
    if (item.code === 'fr') {
      setNoticeMessage('Le Français est la langue de secours souveraine et ne peut pas être désactivé.');
      setTimeout(() => setNoticeMessage(null), 4000);
      return;
    }

    setIsLoading(true);
    const newStatus = item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const res = await LanguageConfigService.updateLanguageStatus(item.code, newStatus, 'fondateur');
    setIsLoading(false);

    if (!res.success) {
      setNoticeMessage(res.error || 'Échec de mise à jour du statut.');
      setTimeout(() => setNoticeMessage(null), 4000);
    } else {
      setNoticeMessage(`Langue ${item.name} passée sur ${newStatus}.`);
      setTimeout(() => setNoticeMessage(null), 3000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 sm:p-5 rounded-2xl bg-black/60 border border-gray-800 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
            <Globe className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span>Gestion des Langues de l'Application</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30">
                Souverain
              </span>
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Contrôlez les langues disponibles sur le sélecteur du profil citoyen.
            </p>
          </div>
        </div>
      </div>

      {noticeMessage && (
        <div className="p-3.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-xs font-bold text-[#D4AF37] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{noticeMessage}</span>
        </div>
      )}

      {/* Liste des Langues */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {languages.map((item) => {
          const isFrench = item.code === 'fr';
          const isActive = item.status === 'ACTIVE';

          return (
            <div
              key={item.code}
              className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                isActive
                  ? 'bg-gray-900/60 border-gray-800 text-white'
                  : 'bg-black/40 border-gray-900/80 text-gray-400'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`p-2.5 rounded-xl font-mono text-xs font-black uppercase shrink-0 ${
                  isActive
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                    : 'bg-gray-800 text-gray-500 border border-gray-700'
                }`}>
                  {item.code}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-gray-100 truncate">
                      {item.name}
                    </span>
                    {isFrench && (
                      <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0" title="Langue de secours obligatoire">
                        <Lock className="w-2.5 h-2.5" />
                        <span>Socle Obligatoire</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-gray-500 mt-0.5 font-mono">
                    Statut : <span className={isActive ? 'text-emerald-400 font-bold' : 'text-gray-500'}>{item.status}</span>
                  </p>
                </div>
              </div>

              {/* Switch Toggle */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isFrench || isLoading}
                  onClick={() => handleToggleStatus(item)}
                  aria-label={`Bascule statut pour ${item.name}`}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
                    isFrench
                      ? 'cursor-not-allowed opacity-80 bg-emerald-600'
                      : isActive
                      ? 'bg-[#D4AF37]'
                      : 'bg-gray-800'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      isActive ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
