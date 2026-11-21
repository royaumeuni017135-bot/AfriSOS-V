import React, { useEffect, useRef, useState } from 'react';
import {
  Users,
  Camera,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Info
} from 'lucide-react';
import {
  AboutPageSettings,
  AboutPhotoStyle,
  normalizePhotoStyle,
  ABOUT_LIMITS,
  DEFAULT_ABOUT_SETTINGS,
  DEFAULT_EMERGENCY_NUMBERS_TEXT,
  saveAboutSettings,
  subscribeToAboutSettings,
  validateAboutSettings
} from '../../services/aboutPageService';
import { MediaUploadService } from '../../services/MediaUploadService';
import { FounderPhoto } from '../shared/FounderPhoto';
import { PhotoAdjustModal } from './PhotoAdjustModal';

interface AboutPageManagerProps {
  onNotify?: (msg: string) => void;
}

/**
 * Module Fondateur : gère la page publique « Qui est derrière AfriSOS ».
 * Photo, nom, titre et mot du fondateur. Tout est facultatif : la page publique
 * n'affiche que ce qui est rempli.
 */
export const AboutPageManager: React.FC<AboutPageManagerProps> = ({ onNotify }) => {
  const [settings, setSettings] = useState<AboutPageSettings>(DEFAULT_ABOUT_SETTINGS);
  const [savedSnapshot, setSavedSnapshot] = useState<AboutPageSettings>(DEFAULT_ABOUT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [photoBroken, setPhotoBroken] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hasLoadedOnce = useRef(false);

  useEffect(() => {
    const unsub = subscribeToAboutSettings((data) => {
      const next: AboutPageSettings = {
        founderName: data?.founderName || '',
        founderTitle: data?.founderTitle || '',
        founderMessage: data?.founderMessage || '',
        founderPhotoUrl: data?.founderPhotoUrl || '',
        photoStyle: normalizePhotoStyle(data?.photoStyle),
        showEmergency: data?.showEmergency === true,
        emergencyNumbers: data?.emergencyNumbers || '',
        showShare: data?.showShare === true,
        showReport: data?.showReport === true,
        showVersion: data?.showVersion === true,
        updatedAt: data?.updatedAt
      };
      setSavedSnapshot(next);
      // On ne remplace le formulaire qu'au premier chargement, pour ne pas écraser ce que le Fondateur est en train de taper.
      if (!hasLoadedOnce.current) {
        hasLoadedOnce.current = true;
        setSettings(next);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setPhotoBroken(false);
  }, [settings.founderPhotoUrl]);

  const isDirty =
    (settings.showEmergency === true) !== (savedSnapshot.showEmergency === true) ||
    (settings.emergencyNumbers || '') !== (savedSnapshot.emergencyNumbers || '') ||
    (settings.showShare === true) !== (savedSnapshot.showShare === true) ||
    (settings.showReport === true) !== (savedSnapshot.showReport === true) ||
    (settings.showVersion === true) !== (savedSnapshot.showVersion === true) ||
    (settings.founderName || '') !== (savedSnapshot.founderName || '') ||
    (settings.founderTitle || '') !== (savedSnapshot.founderTitle || '') ||
    (settings.founderMessage || '') !== (savedSnapshot.founderMessage || '') ||
    (settings.founderPhotoUrl || '') !== (savedSnapshot.founderPhotoUrl || '') ||
    JSON.stringify(normalizePhotoStyle(settings.photoStyle)) !== JSON.stringify(normalizePhotoStyle(savedSnapshot.photoStyle));

  const style: AboutPhotoStyle = normalizePhotoStyle(settings.photoStyle);
  const [adjustOpen, setAdjustOpen] = useState(false);

  const handlePickPhoto = () => {
    fileInputRef.current?.click();
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setStatus({ type: 'error', message: 'Choisis une image (JPG, PNG ou WebP).' });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);
    setStatus(null);
    try {
      const res = await MediaUploadService.uploadFile(file, 'announcements/images');
      if (res.success && res.mediaUrl) {
        setSettings((prev) => ({ ...prev, founderPhotoUrl: res.mediaUrl }));
        setAdjustOpen(true);
        setStatus({
          type: 'success',
          message: "Photo téléversée. Appuie sur « Enregistrer » pour la publier sur la page."
        });
      } else {
        setStatus({ type: 'error', message: res.error || 'Erreur lors du téléversement de la photo.' });
      }
    } catch (err: any) {
      setStatus({ type: 'error', message: err?.message || 'Échec du téléversement.' });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = () => {
    setSettings((prev) => ({ ...prev, founderPhotoUrl: '' }));
    setStatus({ type: 'success', message: "Photo retirée. Appuie sur « Enregistrer » pour confirmer." });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateAboutSettings(settings);
    if (!check.valid) {
      setStatus({ type: 'error', message: check.errors.join(' ') });
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      await saveAboutSettings(settings);
      setStatus({ type: 'success', message: 'Page « Qui est derrière AfriSOS » enregistrée.' });
      onNotify?.('Page « Qui est derrière AfriSOS » mise à jour.');
    } catch (err: any) {
      setStatus({ type: 'error', message: err?.message || "Erreur lors de l'enregistrement." });
    } finally {
      setSaving(false);
    }
  };

  const photoUrl = (settings.founderPhotoUrl || '').trim();
  const initial = (settings.founderName || 'A').trim().charAt(0).toUpperCase() || 'A';

  return (
    <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-6">
      <div className="flex items-center gap-3.5 border-b border-[#D4AF37]/20 pb-4">
        <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
          <Users className="w-6 h-6 text-[#D4AF37]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white">
            Qui est derrière AfriSOS
          </h2>
          <p className="text-xs text-[#57524D] dark:text-gray-400">
            Gère la page publique que tout le monde peut ouvrir depuis Réglages, puis « À propos d'AfriSOS ».
          </p>
        </div>
      </div>

      <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-[11px] text-[#57524D] dark:text-gray-300">
        <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <p>
          Tout est facultatif. Si tu ne remplis rien, la page affiche un texte simple sans nom ni photo.
          Mets seulement ce que tu veux rendre <span className="font-bold">public</span>. Les coordonnées de contact
          viennent de la carte « Contact &amp; Support Officiel ».
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-[#57524D] dark:text-gray-400 animate-pulse">Chargement…</p>
      ) : (
        <form onSubmit={handleSave} className="space-y-5">
          {/* Photo */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start gap-4">
              <div className="w-full sm:w-auto flex justify-center sm:block">
                <div className="w-full max-w-[300px]">
                  {photoUrl && !photoBroken ? (
                    <FounderPhoto
                      url={photoUrl}
                      alt="Aperçu de ta photo"
                      style={style}
                      onError={() => setPhotoBroken(true)}
                    />
                  ) : (
                    <div className="w-28 h-28 rounded-full border-2 border-[#D4AF37]/50 bg-[#FAF7F0] dark:bg-black/40 flex items-center justify-center mx-auto">
                      <span className="text-4xl font-black font-serif text-[#8A6A12] dark:text-[#D4AF37]">{initial}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="space-y-2 min-w-0">
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleUploadPhoto} className="hidden" />
                <button
                  type="button"
                  onClick={handlePickPhoto}
                  disabled={uploading}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4AF37] text-slate-950 text-xs font-bold min-h-[44px] cursor-pointer disabled:opacity-60"
                >
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  <span>{uploading ? 'Téléversement…' : photoUrl ? 'Changer ma photo' : 'Ajouter ma photo'}</span>
                </button>
                {photoUrl && !photoBroken && (
                  <button
                    type="button"
                    onClick={() => setAdjustOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#D4AF37] text-[#8A6A12] dark:text-[#D4AF37] text-xs font-bold min-h-[44px] cursor-pointer"
                  >
                    <span>Régler ma photo (forme, taille, recadrage)</span>
                  </button>
                )}
                {photoUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="flex items-center gap-1.5 text-[11px] font-bold text-red-600 dark:text-red-400 cursor-pointer min-h-[32px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Retirer la photo</span>
                  </button>
                )}
                {photoBroken && photoUrl && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    La photo ne s'affiche pas. Essaie d'en téléverser une autre.
                  </p>
                )}
              </div>
            </div>

          </div>

          {/* Nom & titre */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                Nom affiché
              </label>
              <input
                type="text"
                maxLength={ABOUT_LIMITS.name}
                value={settings.founderName || ''}
                onChange={(e) => setSettings({ ...settings, founderName: e.target.value })}
                placeholder="Ex : Prénom Nom"
                className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-sm text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                Titre
              </label>
              <input
                type="text"
                maxLength={ABOUT_LIMITS.title}
                value={settings.founderTitle || ''}
                onChange={(e) => setSettings({ ...settings, founderTitle: e.target.value })}
                placeholder="Ex : Fondateur d'AfriSOS"
                className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-sm text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          {/* Message */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
              Mot du fondateur
            </label>
            <textarea
              rows={6}
              maxLength={ABOUT_LIMITS.message}
              value={settings.founderMessage || ''}
              onChange={(e) => setSettings({ ...settings, founderMessage: e.target.value })}
              placeholder="Pourquoi tu as créé AfriSOS, en quelques phrases simples."
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-sm text-[#171513] dark:text-white outline-none focus:border-[#D4AF37] resize-y"
            />
            <p className="text-[11px] text-[#57524D] dark:text-gray-400 mt-1 text-right">
              {(settings.founderMessage || '').length} / {ABOUT_LIMITS.message}
            </p>
          </div>

          {/* Sous-éléments de la page (tous éteints par défaut) */}
          <div className="space-y-2" data-testid="about-extras">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300">
              Éléments de la page (tu peux les activer ou les cacher)
            </div>
            {([
              { key: 'showEmergency', label: 'Numéros d\'urgence', help: 'Police, pompiers, SAMU, avec bouton appeler.' },
              { key: 'showShare', label: 'Bouton « Partager AfriSOS sur WhatsApp »', help: 'Les gens recommandent l\'appli à leurs contacts.' },
              { key: 'showReport', label: 'Bloc « Signaler un problème »', help: 'Ouvre ton WhatsApp avec un message prêt (il faut un WhatsApp dans Contact).' },
              { key: 'showVersion', label: 'Version et date de mise à jour', help: 'Petite ligne en bas de la page, utile pour le support.' }
            ] as const).map((o) => (
              <label key={o.key} className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings[o.key] === true}
                  onChange={(e) => setSettings({ ...settings, [o.key]: e.target.checked })}
                  className="mt-0.5 w-5 h-5 accent-[#D4AF37]"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-[#171513] dark:text-white">{o.label}</span>
                  <span className="block text-[11px] text-[#57524D] dark:text-gray-400">{o.help}</span>
                </span>
              </label>
            ))}
            {settings.showEmergency === true && (
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 block mb-1">
                  Numéros (une ligne par numéro : Libellé : numéro)
                </label>
                <textarea
                  rows={4}
                  maxLength={400}
                  value={settings.emergencyNumbers || ''}
                  onChange={(e) => setSettings({ ...settings, emergencyNumbers: e.target.value })}
                  placeholder={DEFAULT_EMERGENCY_NUMBERS_TEXT}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-sm text-[#171513] dark:text-white"
                />
                <p className="text-[11px] text-[#57524D] dark:text-gray-400 mt-1">Vérifie bien les numéros avant d'activer. Laisse vide pour les numéros par défaut.</p>
              </div>
            )}
          </div>

          {status && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                status.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                  : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-400'
              }`}
            >
              {status.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{status.message}</span>
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving || uploading || !isDirty}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#D4AF37] text-slate-950 text-sm font-bold min-h-[48px] cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Enregistrement…' : 'Enregistrer'}</span>
            </button>
            {isDirty && !saving && (
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                Modifications non enregistrées
              </span>
            )}
          </div>
        </form>
      )}
      {adjustOpen && photoUrl && (
        <PhotoAdjustModal
          url={photoUrl}
          name={settings.founderName}
          initialStyle={settings.photoStyle}
          onApply={(st) => {
            setSettings((prev) => ({ ...prev, photoStyle: st }));
            setAdjustOpen(false);
            setStatus({ type: 'success', message: "Réglages de la photo appliqués. Appuie sur « Enregistrer » pour les publier." });
          }}
          onCancel={() => setAdjustOpen(false)}
        />
      )}
    </div>
  );
};

export default AboutPageManager;
