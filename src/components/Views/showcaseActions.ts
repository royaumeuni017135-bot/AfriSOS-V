import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { MediaUploadService } from '../../services/MediaUploadService';
import { MAX_SHOWCASE_ITEMS, SHOWCASE_DOC, Showcase, ShowcaseTarget, sanitizeShowcase } from '../../config/boutiqueShowcase';

/** Enregistre la vitrine (Fondateur seulement : les règles Firestore le vérifient). */
export async function saveShowcase(next: Showcase): Promise<void> {
  const clean = sanitizeShowcase(next);
  await setDoc(doc(db, SHOWCASE_DOC.collection, SHOWCASE_DOC.id), { ...clean, updatedAt: new Date().toISOString() });
}

/** Téléverse une image choisie sur le téléphone et rend son adresse https. */
export async function uploadShopImage(file: File): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!file.type.startsWith('image/')) return { ok: false, error: 'Choisis une image (JPG, PNG ou WebP).' };
  try {
    const res = await MediaUploadService.uploadFile(file, 'announcements/images');
    if (res.success && res.mediaUrl) return { ok: true, url: res.mediaUrl };
    return { ok: false, error: res.error || 'Téléversement impossible.' };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'Téléversement impossible.' };
  }
}

/** Ajoute le rayon aux tendances, ou l'en retire. */
export function toggleTrending(s: Showcase, target: ShowcaseTarget, title: string, subtitle: string): Showcase {
  const has = s.items.some((i) => i.target === target);
  if (has) return { ...s, items: s.items.filter((i) => i.target !== target) };
  if (s.items.length >= MAX_SHOWCASE_ITEMS) return s;
  return { ...s, items: [...s.items, { id: `t_${target}`, title, subtitle, tag: '🔥 Tendance', imageUrl: '', target }] };
}

export function setTileImage(s: Showcase, target: ShowcaseTarget, url: string): Showcase {
  const tileImages = { ...(s.tileImages || {}) };
  if (url) tileImages[target] = url; else delete tileImages[target];
  return { ...s, tileImages };
}
