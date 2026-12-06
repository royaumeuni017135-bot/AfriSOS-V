import React, { useEffect, useMemo, useState } from 'react';
import { Gift, X, Check, Plus, AlertCircle, CheckCircle2, Save } from 'lucide-react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { priceWithFees } from '../../config/securityPacks';
import { payOfferWithSaspay } from '../../services/offerCheckout';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';
import {
  PACKS_DOC, PACK_COMPONENTS, PACK_STATUSES, MAX_PACKS, MAX_COMPONENT_DAYS, ShopPack, PackStatus, PackComponentKind,
  effectivePacks, packBenefits, packBuyable, packsToShow, sanitizePacks, isStudentEmail
} from '../../config/shopPacks';
import { StatusDotsMenu } from './StatusDotsMenu';

const FIELD = 'w-full min-h-[44px] rounded-xl px-3 text-sm bg-[var(--card)] text-[var(--text-primary)] border border-[var(--card-border)]';
let packsCache: ShopPack[] | null = null;

/** Catalogue de packs en direct (le Fondateur peut le modifier à tout moment). */
export function useShopPacks(): { packs: ShopPack[]; save: (next: ShopPack[]) => Promise<void> } {
  const [packs, setPacks] = useState<ShopPack[]>(packsCache || effectivePacks(undefined));
  useEffect(() => {
    let unsub: (() => void) | undefined;
    try {
      unsub = onSnapshot(doc(db, PACKS_DOC.collection, PACKS_DOC.id),
        (snap) => { const v = effectivePacks(snap.exists() ? snap.data() : undefined); packsCache = v; setPacks(v); },
        () => { /* catalogue indisponible : packs de départ (masqués) */ });
    } catch { /* ignoré */ }
    return () => { try { unsub?.(); } catch { /* ignoré */ } };
  }, []);
  const save = async (next: ShopPack[]) => {
    const clean = sanitizePacks({ packs: next });
    await setDoc(doc(db, PACKS_DOC.collection, PACKS_DOC.id), { packs: clean, updatedAt: new Date().toISOString() });
  };
  return { packs, save };
}

const statusLabel = (s: PackStatus) => PACK_STATUSES.find((x) => x.value === s)?.label || s;

/** Fiche d'un pack : avantages réels et achat direct. */
export const PackModal: React.FC<{ pack: ShopPack | null; isFounder: boolean; onClose: () => void }> = ({ pack, isFounder, onClose }) => {
  const { firebaseUser, isGuest, triggerAuthRequiredModal } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  if (!pack) return null;
  const price = priceWithFees(pack.priceNetXof);
  const studentBlocked = pack.audience === 'student' && !isFounder && !(firebaseUser?.emailVerified && isStudentEmail(firebaseUser?.email));
  const canBuy = (packBuyable(pack) || isFounder) && !studentBlocked;

  const buy = async () => {
    setError(null);
    if (isGuest || !firebaseUser) { triggerAuthRequiredModal(`Pour acheter ${pack.title}, connecte-toi avec ton compte Google.`); return; }
    if (!assertEmailVerifiedForAction({ user: firebaseUser })) return;
    setBusy(true);
    try {
      await payOfferWithSaspay({ type: 'SHOP_PACK', itemId: pack.id }, price, {
        onWaiting: () => setInfo("Page de paiement ouverte. Ton pack s'active tout seul dès que le paiement est reçu."),
        onPaid: () => setInfo(`C'est fait : ${pack.title} est actif.`),
        onError: (m) => { setInfo(null); setError(m); }
      });
    } catch (e: any) { setError(e?.message || 'Erreur lors du lancement du paiement.'); }
    finally { setBusy(false); }
  };

  return (
    <div data-desktop-overlay="true" data-testid="pack-modal" className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label={pack.title} onClick={(e) => e.stopPropagation()} className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg,#0E0E0E)] text-[var(--text-primary)] border border-[var(--gold)]/50 shadow-2xl">
        <div className="flex items-center justify-between gap-2 p-4 border-b border-[var(--card-border)]">
          <div className="flex items-center gap-2"><Gift className="w-5 h-5 text-[var(--gold)]" /><h2 className="text-sm font-black">{pack.title}</h2></div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-3">
          {pack.tagline && <p className="text-sm text-[var(--text-primary)]">{pack.tagline}</p>}
          <ul className="space-y-1.5">
            {packBenefits(pack).map((b) => (
              <li key={b} className="flex items-start gap-2 text-xs text-[var(--text-primary)]"><Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-500" /><span>{b}</span></li>
            ))}
          </ul>
          <p className="text-lg font-serif font-black text-[var(--gold)]">{price.toLocaleString('fr-FR')} FCFA</p>
          <p className="text-xs text-[var(--text-secondary)]">Paiement direct par Mobile Money. Prix final, un seul paiement, sans renouvellement automatique.</p>
          {pack.audience === 'student' && <p className="text-xs text-[var(--text-secondary)]">Réservé aux étudiants : il faut une adresse e-mail d'école ou d'université vérifiée.</p>}
          {studentBlocked && <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/40 text-xs text-[var(--text-primary)]">Connecte-toi avec ton adresse e-mail d'école ou d'université pour acheter ce pack.</div>}
          {isFounder && pack.status !== 'ACTIVE' && <div className="p-3 rounded-2xl bg-[var(--gold)]/10 border border-[var(--gold)]/40 text-xs text-[var(--text-primary)]">Aperçu Fondateur : ce pack est « {statusLabel(pack.status)} » pour les citoyens. Toi, tu peux l'acheter pour tester.</div>}
          {!packBuyable(pack) && !isFounder && <div className="p-3 rounded-2xl bg-[var(--card)] border border-[var(--card-border)] text-xs text-[var(--text-primary)]">{pack.status === 'MAINTENANCE' ? "Ce pack est momentanément indisponible." : "Ce pack arrive bientôt."}</div>}
          {error && <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/50 text-red-500 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span className="font-semibold">{error}</span></div>}
          {info && <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/50 text-emerald-600 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" /><span className="font-semibold">{info}</span></div>}
          <button type="button" onClick={buy} disabled={busy || !canBuy} data-testid="pack-buy" className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-black font-black text-sm disabled:opacity-40 cursor-pointer">{busy ? 'Ouverture du paiement…' : 'Acheter'}</button>
        </div>
      </div>
    </div>
  );
};

/** Éditeur d'un pack (Fondateur). Les avantages sont générés par le code à partir des composants : rien de faux n'est possible. */
const PackEditor: React.FC<{ initial: ShopPack; onCancel: () => void; onSave: (p: ShopPack) => Promise<void> }> = ({ initial, onCancel, onSave }) => {
  const [p, setP] = useState<ShopPack>(initial);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const kinds = Object.keys(PACK_COMPONENTS) as PackComponentKind[];
  const toggle = (k: PackComponentKind) => setP((cur) => cur.components.some((c) => c.kind === k)
    ? { ...cur, components: cur.components.filter((c) => c.kind !== k) }
    : { ...cur, components: [...cur.components, { kind: k, days: 30 }] });
  const setDays = (k: PackComponentKind, d: number) => setP((cur) => ({ ...cur, components: cur.components.map((c) => c.kind === k ? { ...c, days: d } : c) }));

  const submit = async () => {
    setErr(null);
    if (!p.title.trim()) return setErr('Donne un nom au pack.');
    if (p.components.length === 0) return setErr('Choisis au moins un avantage.');
    if (!Number.isInteger(p.priceNetXof) || p.priceNetXof < 200) return setErr('Prix net : au moins 200 F (nombre entier).');
    setSaving(true);
    try { await onSave(p); } catch { setErr("Enregistrement impossible. Vérifie que les règles Firestore sont publiées."); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-3" data-testid="pack-editor">
      <input className={FIELD} maxLength={50} placeholder="Nom du pack" value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} data-testid="pack-edit-title" />
      <input className={FIELD} maxLength={120} placeholder="Phrase d'accroche" value={p.tagline} onChange={(e) => setP({ ...p, tagline: e.target.value })} />
      <label className="block text-xs font-bold text-[var(--text-secondary)]">Prix net en FCFA (+5 % de frais ajoutés au paiement)</label>
      <input className={FIELD} inputMode="numeric" value={String(p.priceNetXof)} onChange={(e) => setP({ ...p, priceNetXof: Number(e.target.value.replace(/\D/g, '')) || 0 })} data-testid="pack-edit-price" />
      <label className="block text-xs font-bold text-[var(--text-secondary)]">Pour qui ?</label>
      <select className={FIELD} value={p.audience} onChange={(e) => setP({ ...p, audience: e.target.value === 'student' ? 'student' : 'all' })}>
        <option value="all">Tout le monde</option>
        <option value="student">Étudiants (e-mail d'école vérifié)</option>
      </select>
      <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--gold)]">Ce que contient le pack (réel)</p>
      {kinds.map((k) => {
        const c = p.components.find((x) => x.kind === k);
        return (
          <div key={k} className="p-3 rounded-2xl bg-[var(--card)] border border-[var(--card-border)] flex items-center gap-3">
            <input type="checkbox" checked={!!c} onChange={() => toggle(k)} className="w-5 h-5" aria-label={PACK_COMPONENTS[k].label} />
            <span className="flex-1 text-sm font-bold">{PACK_COMPONENTS[k].label}</span>
            {c && (
              <label className="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                <input className="w-16 min-h-[44px] rounded-xl px-2 text-sm bg-[var(--card)] text-[var(--text-primary)] border border-[var(--card-border)]" inputMode="numeric" value={String(c.days)} onChange={(e) => setDays(k, Math.min(MAX_COMPONENT_DAYS, Number(e.target.value.replace(/\D/g, '')) || 0))} aria-label={`Jours de ${PACK_COMPONENTS[k].label}`} /> jours
              </label>
            )}
          </div>
        );
      })}
      {p.components.length > 0 && (
        <ul className="space-y-1 text-xs text-[var(--text-secondary)]">{packBenefits(p).map((b) => <li key={b}>• {b}</li>)}</ul>
      )}
      {err && <p className="text-xs text-red-500 font-semibold" role="alert">{err}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="flex-1 min-h-[48px] rounded-2xl border border-[var(--card-border)] font-bold text-sm cursor-pointer">Annuler</button>
        <button type="button" onClick={submit} disabled={saving} data-testid="pack-edit-save" className="flex-1 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#E6C65A] to-[#D4AF37] text-black font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"><Save className="w-4 h-4" />{saving ? '…' : 'Enregistrer'}</button>
      </div>
    </div>
  );
};

/** Liste de TOUS les packs pour le Fondateur : statut par « ⋯ », modifier, supprimer, ajouter. */
export const PacksManager: React.FC<{ isOpen: boolean; packs: ShopPack[]; save: (next: ShopPack[]) => Promise<void>; onClose: () => void }> = ({ isOpen, packs, save, onClose }) => {
  const [editing, setEditing] = useState<ShopPack | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  if (!isOpen) return null;

  const run = async (next: ShopPack[], ok: string) => {
    setMsg(null);
    try { await save(next); setMsg(ok); } catch { setMsg("Enregistrement impossible. Vérifie les règles Firestore."); }
  };
  const newPack = (): ShopPack => ({ id: `pack_${Date.now().toString(36)}`, title: 'Nouveau pack', tagline: '', priceNetXof: 2000, audience: 'all', status: 'HIDDEN', components: [{ kind: 'trip_pass', days: 30 }] });

  return (
    <div data-desktop-overlay="true" data-testid="packs-manager" className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label="Packs de la Boutique" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg,#0E0E0E)] text-[var(--text-primary)] border border-[var(--gold)]/50 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 p-4 bg-[var(--card)] border-b border-[var(--card-border)]">
          <h2 className="text-sm font-black">Packs de la Boutique ({packs.length})</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-3">
          {editing ? (
            <PackEditor
              initial={editing}
              onCancel={() => setEditing(null)}
              onSave={async (p) => {
                const exists = packs.some((x) => x.id === p.id);
                await save(exists ? packs.map((x) => (x.id === p.id ? p : x)) : [...packs, p]);
                setEditing(null); setMsg('Pack enregistré.');
              }}
            />
          ) : (
            <>
              <p className="text-xs text-[var(--text-secondary)]">Tous les packs sont masqués au départ. Active celui que tu veux montrer. Les citoyens ne voient que les packs Actif, Maintenance ou Bientôt.</p>
              {packs.map((p) => (
                <div key={p.id} className="p-3 rounded-2xl bg-[var(--card)] border border-[var(--card-border)] flex items-center gap-3" data-testid="pack-row">
                  <button type="button" onClick={() => setEditing(p)} className="flex-1 min-w-0 text-left cursor-pointer min-h-[44px]">
                    <span className="block text-sm font-black truncate">{p.title}</span>
                    <span className="block text-xs text-[var(--text-secondary)]">{priceWithFees(p.priceNetXof).toLocaleString('fr-FR')} F · {p.components.map((c) => `${PACK_COMPONENTS[c.kind].label} ${c.days} j`).join(' + ')}</span>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-bold bg-[var(--gold)]/15 text-[var(--gold)]">{statusLabel(p.status)}</span>
                  </button>
                  <StatusDotsMenu
                    current={p.status}
                    choices={PACK_STATUSES}
                    label="Statut du pack"
                    testId={`pack-menu-${p.id}`}
                    onPick={(v) => run(packs.map((x) => (x.id === p.id ? { ...x, status: v as PackStatus } : x)), `« ${p.title} » : ${statusLabel(v as PackStatus)}.`)}
                    extras={[
                      { label: 'Modifier', onClick: () => setEditing(p) },
                      { label: 'Supprimer', danger: true, onClick: () => { if (window.confirm(`Supprimer « ${p.title} » ?`)) void run(packs.filter((x) => x.id !== p.id), 'Pack supprimé.'); } }
                    ]}
                  />
                </div>
              ))}
              <button type="button" disabled={packs.length >= MAX_PACKS} onClick={() => setEditing(newPack())} data-testid="pack-add" className="w-full min-h-[48px] rounded-2xl border border-dashed border-[var(--gold)]/60 text-[var(--gold)] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"><Plus className="w-4 h-4" /> Ajouter un pack</button>
            </>
          )}
          {msg && <p className="text-xs font-semibold text-[var(--gold)]" role="status">{msg}</p>}
        </div>
      </div>
    </div>
  );
};

/** Rayon « Packs » : un citoyen ne voit que les packs visibles ; le Fondateur en Mode Fondateur voit tout (les packs masqués sont marqués). */
export const PacksSection: React.FC<{ packs: ShopPack[]; onOpen: (p: ShopPack) => void; asFounder?: boolean }> = ({ packs, onOpen, asFounder = false }) => {
  const shown = useMemo(() => packsToShow(packs, asFounder), [packs, asFounder]);
  if (shown.length === 0) return null;
  return (
    <section className="space-y-2" aria-label="Packs" data-testid="boutique-packs">
      <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--gold)] px-1">Packs</h2>
      <div className="grid grid-cols-1 gap-3">
        {shown.map((p) => (
          <button key={p.id} type="button" onClick={() => onOpen(p)} data-testid="pack-card" className="w-full p-4 rounded-3xl bg-[var(--card)] border border-[var(--gold)]/40 hover:border-[var(--gold)] text-left flex items-center gap-3 active:scale-[0.99] transition-all cursor-pointer">
            <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-yellow-500 to-amber-600 flex items-center justify-center text-white shrink-0"><Gift className="w-6 h-6" /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-black text-[var(--text-primary)]">{p.title}</span>
              {p.tagline && <span className="block text-xs text-[var(--text-secondary)] leading-snug">{p.tagline}</span>}
              <span className="block text-sm font-black text-[var(--gold)] mt-1">{priceWithFees(p.priceNetXof).toLocaleString('fr-FR')} FCFA{p.status !== 'ACTIVE' ? ` · ${statusLabel(p.status)}` : ''}{asFounder && p.status === 'HIDDEN' ? ' · 🙈 invisible aux citoyens' : ''}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};
