import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ServiceRequestService } from '../../services/ServiceRequestService';
import { shrinkImage } from '../../utils/shrinkImage';

interface Props { entryId: string; name: string; onClose: () => void }

const MAX_FILES = 3;

/** Grande fenêtre pour proposer des photos d'une pharmacie. Elles ne s'affichent qu'après validation du Fondateur. */
export const PharmacyPhotoSubmit: React.FC<Props> = ({ entryId, name, onClose }) => {
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const send = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const list = Array.from(files).slice(0, MAX_FILES);
    setBusy(true); setLines([]); setDone(false);
    const out: string[] = [];
    let okCount = 0;
    for (let i = 0; i < list.length; i++) {
      try {
        const dataUrl = await shrinkImage(list[i]);
        const d = await ServiceRequestService.authedCall(`/api/directory/${encodeURIComponent(entryId)}/photo-submit`, { method: 'POST', body: { dataUrl } });
        if (d?.success) { okCount++; out.push(`✅ Photo ${i + 1} envoyée.`); }
        else { out.push(`⚠️ Photo ${i + 1} : ${d?.error || 'échec.'}`); if (/Connecte-toi|Authentification/i.test(String(d?.error))) break; }
      } catch {
        out.push(`⚠️ Photo ${i + 1} : image illisible ou réseau coupé.`);
      }
      setLines([...out]);
    }
    setBusy(false);
    setDone(okCount > 0);
  };

  return createPortal(
    <div data-testid="pharmacy-photo-modal" style={{ position: 'fixed', inset: 0, zIndex: 100000, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, backgroundColor: '#FFFFFF', color: '#171513', borderRadius: '20px 20px 0 0', padding: 20, maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
          <div>
            <p style={{ fontSize: 11, fontWeight: 900, color: '#8A6A12', textTransform: 'uppercase', letterSpacing: 1 }}>📷 Ajouter des photos</p>
            <p style={{ fontSize: 17, fontWeight: 900, lineHeight: 1.2 }}>{name}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#171513', color: '#FFFFFF', fontWeight: 900, border: 'none', cursor: 'pointer', flexShrink: 0 }}>✕</button>
        </div>
        <p style={{ fontSize: 13, marginTop: 10, color: '#57524D' }}>
          Photographie la façade ou l'entrée de la pharmacie, pour aider les autres à la reconnaître. Jusqu'à {MAX_FILES} photos à la fois.
          Elles s'afficheront après vérification par l'équipe AfriSOS. Pas de personnes, pas de visages, pas de plaques.
        </p>
        <input ref={inputRef} data-testid="pharmacy-photo-input" type="file" accept="image/*" multiple style={{ display: 'none' }} disabled={busy}
          onChange={(e) => { void send(e.target.files); e.target.value = ''; }} />
        <button type="button" disabled={busy} onClick={() => inputRef.current?.click()}
          style={{ marginTop: 14, width: '100%', minHeight: 50, borderRadius: 14, backgroundColor: '#D4AF37', color: '#000000', fontWeight: 900, fontSize: 15, border: 'none', cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>
          {busy ? 'Envoi en cours…' : '📷 Choisir ou prendre des photos'}
        </button>
        {lines.length > 0 && (
          <div style={{ marginTop: 12, fontSize: 13, fontWeight: 700 }}>
            {lines.map((l, i) => <p key={i} style={{ marginTop: 4 }}>{l}</p>)}
          </div>
        )}
        {done && <p style={{ marginTop: 10, fontSize: 13, fontWeight: 800, color: '#166534' }}>Merci ! Tes photos seront visibles après validation.</p>}
      </div>
    </div>,
    document.body
  );
};
