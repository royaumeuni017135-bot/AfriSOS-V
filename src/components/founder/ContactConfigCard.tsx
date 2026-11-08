import React, { useState, useEffect } from 'react';
import { 
  Phone, 
  Mail, 
  MessageCircle, 
  Clock, 
  Globe, 
  CheckCircle2, 
  AlertCircle, 
  Save, 
  Eye, 
  Sparkles,
  ExternalLink,
  ShieldAlert
} from 'lucide-react';
import { 
  AppContactSettings, 
  AvailabilityMode, 
  validateContactSettings, 
  saveContactSettings, 
  subscribeToContactSettings,
  DEFAULT_CONTACT_SETTINGS,
  getWhatsAppLink
} from '../../services/contactConfigService';

interface ContactConfigCardProps {
  onNotify?: (msg: string) => void;
}

export const ContactConfigCard: React.FC<ContactConfigCardProps> = ({ onNotify }) => {
  const [settings, setSettings] = useState<AppContactSettings>(DEFAULT_CONTACT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    const unsub = subscribeToContactSettings((data) => {
      if (data) {
        setSettings({
          email: data.email || '',
          phone: data.phone || '',
          whatsapp: data.whatsapp || '',
          whatsappMessage: data.whatsappMessage || '',
          whatsappGroupUrl: data.whatsappGroupUrl || '',
          supportHours: data.supportHours || '',
          availabilityMode: data.availabilityMode || 'ONLINE',
          facebookUrl: data.facebookUrl || '',
          tiktokUrl: data.tiktokUrl || '',
          aboutFounderName: data.aboutFounderName || '',
          aboutFounderTitle: data.aboutFounderTitle || '',
          aboutFounderMessage: data.aboutFounderMessage || '',
          updatedAt: data.updatedAt
        });
      }
      setLoading(false);
    });

    return () => unsub();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveSuccess(false);

    const check = validateContactSettings(settings);
    if (!check.valid) {
      setValidationErrors(check.errors);
      return;
    }
    setValidationErrors([]);
    setSaving(true);

    try {
      await saveContactSettings(settings);
      setSaveSuccess(true);
      if (onNotify) {
        onNotify('Coordonnées de contact mises à jour avec succès sur Firestore.');
      }
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err: any) {
      console.error('Erreur enregistrement contact:', err);
      setValidationErrors([err.message || 'Erreur lors de la sauvegarde']);
    } finally {
      setSaving(false);
    }
  };

  const getModeBadge = (mode?: AvailabilityMode) => {
    switch (mode) {
      case 'ONLINE':
        return {
          text: 'En ligne',
          classes: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
          dot: 'bg-emerald-500 animate-pulse'
        };
      case 'REPLY_WITHIN_24H':
        return {
          text: 'Réponse sous 24 h',
          classes: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
          dot: 'bg-amber-500'
        };
      case 'OFFLINE':
      default:
        return {
          text: 'Hors ligne',
          classes: 'bg-stone-500/15 text-stone-400 border-stone-500/30',
          dot: 'bg-stone-500'
        };
    }
  };

  const hasAnyContact = Boolean(
    settings.email || 
    settings.phone || 
    settings.whatsapp || 
    settings.whatsappGroupUrl || 
    settings.supportHours || 
    settings.facebookUrl || 
    settings.tiktokUrl
  );

  const previewBadge = getModeBadge(settings.availabilityMode);

  return (
    <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#D4AF37]/20 pb-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
            <Mail className="w-6 h-6 text-[#D4AF37]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                GOUVERNANCE OFFICIELLE
              </span>
              <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                COLLECTION appSettings/contact
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
              Contact & Support Officiel
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`px-3 py-1.5 rounded-2xl border text-xs font-mono font-bold flex items-center gap-2 ${previewBadge.classes}`}>
            <span className={`w-2 h-2 rounded-full ${previewBadge.dot}`} />
            <span>Mode citoyen : {previewBadge.text}</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Formulaire de gestion */}
        <form onSubmit={handleSave} className="lg:col-span-7 space-y-4">
          <p className="text-xs text-[#6B6661] dark:text-gray-400">
            Configurez les canaux officiels d'assistance. Tout champ laissé vide est masqué côté citoyen.
          </p>

          {validationErrors.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs space-y-1">
              <div className="flex items-center gap-2 font-bold">
                <ShieldAlert className="w-4 h-4 shrink-0 text-red-500" />
                <span>Erreurs de validation :</span>
              </div>
              <ul className="list-disc list-inside space-y-0.5 pl-2 text-[11px]">
                {validationErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {saveSuccess && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 font-bold animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
              <span>Paramètres de contact enregistrés avec succès dans Firestore !</span>
            </div>
          )}

          <div className="space-y-3.5">
            {/* Mode de disponibilité */}
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                Mode de Disponibilité
              </label>
              <select
                value={settings.availabilityMode || 'ONLINE'}
                onChange={(e) => setSettings({ ...settings, availabilityMode: e.target.value as AvailabilityMode })}
                className="w-full p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white font-bold outline-none focus:border-[#D4AF37]"
              >
                <option value="ONLINE">En ligne (ONLINE)</option>
                <option value="REPLY_WITHIN_24H">Réponse sous 24 h (REPLY_WITHIN_24H)</option>
                <option value="OFFLINE">Hors ligne (OFFLINE)</option>
              </select>
            </div>

            {/* Email */}
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                Email Officiel du Support
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={settings.email || ''}
                  onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                  placeholder="contact_at_domaine.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            {/* Téléphone & WhatsApp */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                  Téléphone (+225)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={settings.phone || ''}
                    onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                    placeholder="+225 07 00 00 00 00"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs font-mono text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                  WhatsApp (+225)
                </label>
                <div className="relative">
                  <MessageCircle className="w-4 h-4 text-emerald-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={settings.whatsapp || ''}
                    onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })}
                    placeholder="+225 07 00 00 00 00"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs font-mono text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>
            </div>

            {/* Message pré-rempli WhatsApp & Aperçu */}
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                Message pré-rempli WhatsApp (optionnel)
              </label>
              <input
                type="text"
                value={settings.whatsappMessage || ''}
                onChange={(e) => setSettings({ ...settings, whatsappMessage: e.target.value })}
                placeholder="Ex: Bonjour AfriSOS, j'ai besoin d'assistance..."
                className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
              />
              {settings.whatsapp && (
                <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] flex items-center justify-between gap-2">
                  <span className="text-emerald-400 font-mono truncate">
                    {getWhatsAppLink(settings.whatsapp, settings.whatsappMessage)}
                  </span>
                  <a
                    href={getWhatsAppLink(settings.whatsapp, settings.whatsappMessage)}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10px] shrink-0 hover:bg-emerald-500 transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <span>Tester</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>

            {/* Horaires de support */}
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                Horaires d'ouverture / d'écoute
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={settings.supportHours || ''}
                  onChange={(e) => setSettings({ ...settings, supportHours: e.target.value })}
                  placeholder="Ex: Du Lundi au Samedi, 8h00 - 20h00"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            {/* Page « Qui est derrière AfriSOS » (facultatif) */}
            <div className="space-y-3 p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800">
              <p className="text-[11px] font-black uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">
                Page « Qui est derrière AfriSOS » (facultatif)
              </p>
              <p className="text-[11px] text-[#57524D] dark:text-gray-400">
                Si tu laisses vide, la page affiche un texte simple sans nom. Remplis seulement ce que tu veux rendre public.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                    Nom affiché
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={settings.aboutFounderName || ''}
                    onChange={(e) => setSettings({ ...settings, aboutFounderName: e.target.value })}
                    placeholder="Ex: Prénom Nom"
                    className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                    Titre
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={settings.aboutFounderTitle || ''}
                    onChange={(e) => setSettings({ ...settings, aboutFounderTitle: e.target.value })}
                    placeholder="Ex: Fondateur d'AfriSOS"
                    className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                  Mot du fondateur (1200 caractères max)
                </label>
                <textarea
                  rows={4}
                  maxLength={1200}
                  value={settings.aboutFounderMessage || ''}
                  onChange={(e) => setSettings({ ...settings, aboutFounderMessage: e.target.value })}
                  placeholder="Pourquoi tu as créé AfriSOS, en quelques phrases."
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37] resize-y"
                />
              </div>
            </div>

            {/* Réseaux sociaux & Communauté */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                    Page Facebook (https://)
                  </label>
                  <div className="relative">
                    <Globe className="w-4 h-4 text-blue-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={settings.facebookUrl || ''}
                      onChange={(e) => setSettings({ ...settings, facebookUrl: e.target.value })}
                      placeholder="https://facebook.com/..."
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                    Compte TikTok (https://)
                  </label>
                  <div className="relative">
                    <Globe className="w-4 h-4 text-pink-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={settings.tiktokUrl || ''}
                      onChange={(e) => setSettings({ ...settings, tiktokUrl: e.target.value })}
                      placeholder="https://tiktok.com/@..."
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                  Lien du Groupe WhatsApp Officiel (https://chat.whatsapp.com/...)
                </label>
                <div className="relative">
                  <MessageCircle className="w-4 h-4 text-emerald-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={settings.whatsappGroupUrl || ''}
                    onChange={(e) => setSettings({ ...settings, whatsappGroupUrl: e.target.value })}
                    placeholder="https://chat.whatsapp.com/..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between">
            <span className="text-[10px] font-mono text-gray-400">
              {settings.updatedAt ? `Dernière MAJ : ${new Date(settings.updatedAt).toLocaleString('fr-FR')}` : 'Aucune MAJ enregistrée'}
            </span>

            <button
              type="submit"
              disabled={saving || loading}
              className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs flex items-center gap-2 transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Enregistrement...' : 'Enregistrer'}</span>
            </button>
          </div>
        </form>

        {/* Aperçu en direct : Tel que vu par les citoyens */}
        <div className="lg:col-span-5 flex flex-col justify-between p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 space-y-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-600 dark:text-[#D4AF37] mb-3">
              <Eye className="w-4 h-4" />
              <span>Aperçu en direct (Vue Citoyen)</span>
            </div>

            {hasAnyContact ? (
              <div className="space-y-3">
                {/* Carte Conseiller en Direct */}
                <div className="p-3.5 rounded-2xl bg-white dark:bg-[#111114] border border-[#D4AF37]/40 shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#171513] dark:text-white font-serif">
                      Conseiller AfriSOS en Direct
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border flex items-center gap-1 ${previewBadge.classes}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${previewBadge.dot}`} />
                      {previewBadge.text}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#57524D] dark:text-gray-300 leading-snug">
                    Échangez directement avec un conseiller pour toute demande d'assistance.
                  </p>

                  <div className="space-y-1.5 pt-1 text-[11px]">
                    {settings.email && (
                      <div className="flex items-center justify-between text-gray-400">
                        <span>Email :</span>
                        <strong className="text-[#D4AF37] font-mono">{settings.email}</strong>
                      </div>
                    )}
                    {settings.phone && (
                      <div className="flex items-center justify-between text-gray-400">
                        <span>Téléphone :</span>
                        <span className="font-mono text-[#171513] dark:text-white">{settings.phone}</span>
                      </div>
                    )}
                    {settings.whatsapp && (
                      <div className="flex items-center justify-between text-gray-400">
                        <span>WhatsApp :</span>
                        <span className="font-mono text-emerald-400">{settings.whatsapp}</span>
                      </div>
                    )}
                    {settings.supportHours && (
                      <div className="flex items-center justify-between text-gray-400">
                        <span>Horaires :</span>
                        <span className="text-[#171513] dark:text-gray-200">{settings.supportHours}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bandeau Support Direct minimal */}
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-[11px] text-gray-400 flex items-center justify-between">
                  <span>Support direct : <strong className="text-[#D4AF37]">{settings.email || 'Non configuré'}</strong></span>
                  <span className="font-mono">{settings.phone || ''}</span>
                </div>

                {/* Liens réseaux sociaux & Communauté */}
                {(settings.facebookUrl || settings.tiktokUrl || settings.whatsappGroupUrl) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                    {settings.facebookUrl && (
                      <a 
                        href={settings.facebookUrl} 
                        target="_blank" 
                        rel="noreferrer" 
                        className="flex items-center gap-1 text-blue-500 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" /> Facebook
                      </a>
                    )}
                    {settings.tiktokUrl && (
                      <a 
                        href={settings.tiktokUrl} 
                        target="_blank" 
                        rel="noreferrer" 
                        className="flex items-center gap-1 text-pink-500 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" /> TikTok
                      </a>
                    )}
                    {settings.whatsappGroupUrl && (
                      <a 
                        href={settings.whatsappGroupUrl} 
                        target="_blank" 
                        rel="noreferrer" 
                        className="flex items-center gap-1 text-emerald-500 hover:underline"
                      >
                        <MessageCircle className="w-3 h-3" /> Groupe WhatsApp
                      </a>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 text-center rounded-2xl bg-white dark:bg-[#111114] border border-dashed border-[#E5E0D5] dark:border-gray-800 space-y-2">
                <Sparkles className="w-6 h-6 text-amber-500/50 mx-auto" />
                <p className="text-xs font-bold text-[#171513] dark:text-white">Contact bientôt disponible</p>
                <p className="text-[10px] text-gray-400">
                  Aucun canal de contact n'est actuellement configuré. Les citoyens voient la mention par défaut.
                </p>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#E5E0D5] dark:border-gray-800/80 text-[10px] text-gray-400 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Mise à jour instantanée et synchronisée en temps réel pour tous les utilisateurs.</span>
          </div>
        </div>
      </div>
    </div>
  );
};
