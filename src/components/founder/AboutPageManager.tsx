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
  AboutPhotoShape,
  AboutPhotoSize,
  AboutPhotoLayout,
  normalizePhotoStyle,
  DEFAULT_PHOTO_STYLE,
  ABOUT_LIMITS,
  DEFAULT_ABOUT_SETTINGS,
  saveAboutSettings,
  subscribeToAboutSettings,
  validateAboutSettings
} from '../../services/aboutPageService';
import { MediaUploadService } from '../../services/MediaUploadService';
import { FounderPhoto } from '../shared/FounderPhoto';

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
    (settings.founderName || '') !== (savedSnapshot.founderName || '') ||
    (settings.founderTitle || '') !== (savedSnapshot.founderTitle || '') ||
    (settings.founderMessage || '') !== (savedSnapshot.founderMessage || '') ||
    (settings.founderPhotoUrl || '') !== (savedSnapshot.founderPhotoUrl || '') ||
    JSON.stringify(normalizePhotoStyle(settings.photoStyle)) !== JSON.stringify(normalizePhotoStyle(savedSnapshot.photoStyle));

  const style: AboutPhotoStyle = normalizePhotoStyle(settings.photoStyle);
  const patchStyle = (patch: Partial<AboutPhotoStyle>) =>
    setSettings((prev) => ({ ...prev, photoStyle: normalizePhotoStyle({ ...normalizePhotoStyle(prev.photoStyle), ...patch }) }));
  const resetCrop = () => patchStyle({ zoom: 1, posX: 50, posY: 50 });
  const resetAllStyle = () => patchStyle({ ...DEFAULT_PHOTO_STYLE });

  const SHAPE_OPTIONS: Array<{ id: AboutPhotoShape; label: string }> = [
    { id: 'circle', label: 'Cercle' },
    { id: 'rounded', label: 'Carré arrondi' },
    { id: 'square', label: 'Carré' },
    { id: 'wide', label: 'Large (16/9)' }
  ];
  const SIZE_OPTIONS: Array<{ id: AboutPhotoSize; label: string }> = [
    { id: 'small', label: 'Petit' },
    { id: 'medium', label: 'Moyen' },
    { id: 'large', label: 'Grand' },
    { id: 'xlarge', label: 'Très grand' },
    { id: 'full', label: 'Pleine largeur' }
  ];
  const LAYOUT_OPTIONS: Array<{ id: AboutPhotoLayout; label: string }> = [
    { id: 'centered', label: 'Photo au-dessus du texte' },
    { id: 'side', label: 'Photo à côté du texte' }
  ];
  const chipCls = (active: boolean) =>
    `px-3 py-2 rounded-xl border text-xs font-bold min-h-[40px] cursor-pointer ${
      active
        ? 'bg-[#D4AF37] border-[#D4AF37] text-slate-950'
        : 'bg-[#FAF7F0] dark:bg-black/40 border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300'
    }`;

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
                      onDragPosition={(x, y) => patchStyle({ posX: x, posY: y })}
                    />
                  ) : (
                    <div className="w-28 h-28 rounded-full border-2 border-[#D4AF37]/50 bg-[#FAF7F0] dark:bg-black/40 flex items-center justify-center mx-auto">
                      <span className="text-4xl font-black font-serif text-[#8A6A12] dark:text-[#D4AF37]">{initial}</span>
                    </div>
                  )}
                  {photoUrl && !photoBroken && (
                    <p className="text-[11px] text-[#57524D] dark:text-gray-400 mt-1.5 text-center">
                      Fais glisser la photo avec le doigt pour la recadrer.
                    </p>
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

            {photoUrl && !photoBroken && (
              <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800 space-y-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 mb-1.5">Forme</p>
                  <div className="flex flex-wrap gap-2">
                    {SHAPE_OPTIONS.map((o) => (
                      <button key={o.id} type="button" onClick={() => patchStyle({ shape: o.id })} className={chipCls(style.shape === o.id)}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 mb-1.5">Taille</p>
                  <div className="flex flex-wrap gap-2">
                    {SIZE_OPTIONS.map((o) => (
                      <button key={o.id} type="button" onClick={() => patchStyle({ size: o.id })} className={chipCls(style.size === o.id)}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300 mb-1.5">Disposition</p>
                  <div className="flex flex-wrap gap-2">
                    {LAYOUT_OPTIONS.map((o) => (
                      <button key={o.id} type="button" onClick={() => patchStyle({ layout: o.id })} className={chipCls(style.layout === o.id)}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-300">Recadrage</p>
                  <label className="block text-xs font-semibold text-[#57524D] dark:text-gray-300">
                    Zoom ({style.zoom.toFixed(1)}×)
                    <input type="range" min={1} max={3} step={0.1} value={style.zoom} onChange={(e) => patchStyle({ zoom: Number(e.target.value) })} className="w-full accent-[#D4AF37]" />
                  </label>
                  <label className="block text-xs font-semibold text-[#57524D] dark:text-gray-300">
                    Gauche / droite
                    <input type="range" min={0} max={100} step={1} value={style.posX} onChange={(e) => patchStyle({ posX: Number(e.target.value) })} className="w-full accent-[#D4AF37]" />
                  </label>
                  <label className="block text-xs font-semibold text-[#57524D] dark:text-gray-300">
                    Haut / bas
                    <input type="range" min={0} max={100} step={1} value={style.posY} onChange={(e) => patchStyle({ posY: Number(e.target.value) })} className="w-full accent-[#D4AF37]" />
                  </label>
                </div>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <label className="flex items-center gap-2 text-xs font-bold text-[#171513] dark:text-white cursor-pointer min-h-[36px]">
                    <input type="checkbox" checked={style.border} onChange={(e) => patchStyle({ border: e.target.checked })} className="w-4 h-4" />
                    Liseré doré autour de la photo
                  </label>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={resetCrop} className="text-[11px] font-bold text-[#8A6A12] dark:text-[#D4AF37] underline cursor-pointer min-h-[32px]">
                      Remettre le recadrage
                    </button>
                    <button type="button" onClick={resetAllStyle} className="text-[11px] font-bold text-[#8A6A12] dark:text-[#D4AF37] underline cursor-pointer min-h-[32px]">
                      Tout remettre par défaut
                    </button>
                  </div>
                </div>
              </div>
            )}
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
    </div>
  );
};

export default AboutPageManager;
