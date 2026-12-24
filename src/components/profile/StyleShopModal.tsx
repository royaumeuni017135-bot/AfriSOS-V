import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { StyleService } from '../../services/communityService';
import { PUBLIC_STYLE_KINDS, StyleItem, StyleKind } from '../../shared/styleShop';
import { TokenTermsNotice } from '../TokenTermsNotice';
import { WALLPAPER_SCENES } from '../../shared/styleShop';
import { FlagWaveBanner } from './FlagWaveBanner';
import { useFirstPurchasePerk } from '../../hooks/useFirstPurchasePerk';
import { FirstPurchasePerkBanner } from '../shared/FirstPurchasePerkBanner';

interface Props { isOpen: boolean; onClose: () => void; onChanged?: () => void; embedded?: boolean; }

const Preview: React.FC<{ item: StyleItem }> = ({ item }) => {
  if (item.kind === 'nameColor') return <span className="text-sm font-black" style={{ color: item.value }}>Ton nom</span>;
  if (item.kind === 'banner') return <FlagWaveBanner background={item.value} height={24} rounded className="w-full" />;
  if (item.kind === 'title') return <span className="text-[11px] font-bold text-[#8A6A12] dark:text-[#D4AF37]">{item.value}</span>;
  if (item.kind === 'wallpaper') {
    const scene = item.value ? WALLPAPER_SCENES[item.value] : undefined;
    return (
      <div className="relative w-full overflow-hidden rounded-lg border border-black/10" style={{ height: 72, minHeight: 72, background: scene?.background || '#1E1B4B' }}>
        {scene?.particles.slice(0, 4).map((e, i) => (
          <span key={i} className="afri-ambiance-float absolute text-lg" style={{ left: `${12 + i * 22}%`, top: `${20 + (i % 2) * 30}%`, animationDelay: `${i * 0.5}s` }}>{e}</span>
        ))}
        <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.25)' }} />
      </div>
    );
  }
  if (item.kind === 'voice') return <span className="text-[11px] text-gray-500 dark:text-gray-400">Vitesse {item.rate} · Tonalité {item.pitch}</span>;
  return <span className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-lg border-2" style={{ borderColor: item.value }}><span className="afri-ambiance-float inline-block">{item.emoji}</span> Aperçu</span>;
};

type CatalogItems = Array<StyleItem & { edition?: { maxQuantity: number | null; endsAt: string | null; remaining: number | null } | null }>;
interface CatalogCache { items: CatalogItems; owned: string[]; equipped: Record<string, string | null>; balance: number }
// Dernier catalogue connu : la boutique s'affiche tout de suite, puis se met à jour en arrière-plan.
let catalogCache: CatalogCache | null = null;

/** À appeler en avance (ex. quand la Boutique s'ouvre) pour que l'onglet Style s'affiche instantanément. */
export function prefetchStyleCatalog(): void {
  StyleService.catalog().then((r) => { catalogCache = { items: r.items as CatalogItems, owned: r.owned, equipped: r.equipped, balance: r.balance }; }).catch(() => {});
}

export const StyleShopModal: React.FC<Props> = ({ isOpen, onClose, onChanged, embedded = false }) => {
  const [kind, setKind] = useState<StyleKind>('nameColor');
  const [items, setItems] = useState<CatalogItems>(catalogCache?.items || []);
  const [loaded, setLoaded] = useState(!!catalogCache);
  const [owned, setOwned] = useState<string[]>(catalogCache?.owned || []);
  const [equipped, setEquipped] = useState<Record<string, string | null>>(catalogCache?.equipped || {});
  const [balance, setBalance] = useState(catalogCache?.balance || 0);
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const perk = useFirstPurchasePerk(isOpen);

  const load = useCallback(() => {
    StyleService.catalog()
      .then((r) => { catalogCache = { items: r.items as CatalogItems, owned: r.owned, equipped: r.equipped, balance: r.balance }; setItems(r.items); setOwned(r.owned); setEquipped(r.equipped); setBalance(r.balance); setMsg(''); setLoaded(true); })
      .catch((e) => { setMsg(e.message); setLoaded(true); });
  }, []);
  useEffect(() => { if (isOpen) load(); }, [isOpen, load]);

  if (!isOpen) return null;

  const act = async (id: string, fn: () => Promise<any>, ok: string) => {
    setBusyId(id);
    try { await fn(); setMsg(ok); load(); perk.refresh(); onChanged?.(); } catch (e: any) { setMsg(e.message); load(); } finally { setBusyId(null); }
  };

  const list = items.filter((i) => i.kind === kind);
  const current = equipped[kind] || null;

  return (
    <div className={embedded ? 'w-full' : 'fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm'} onClick={embedded ? undefined : onClose} role={embedded ? undefined : 'dialog'} aria-modal={embedded ? undefined : true} aria-label="Boutique de style">
      <div className={embedded ? 'w-full flex flex-col rounded-2xl border border-[#D4AF37]/40 bg-white dark:bg-[#111] overflow-hidden' : 'w-full max-w-md max-h-[88vh] flex flex-col rounded-3xl border border-[#D4AF37]/40 bg-white dark:bg-[#111] shadow-2xl overflow-hidden'} onClick={(e) => e.stopPropagation()}>
        {!embedded && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-800">
          <div>
            <h3 className="text-sm font-black text-gray-900 dark:text-white">Boutique de style</h3>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">Ton solde : <b className="text-[#D4AF37]">{balance} jeton(s)</b></p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-2 text-gray-500 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        )}
        <div className="flex gap-1.5 px-4 py-2.5 overflow-x-auto">
          {PUBLIC_STYLE_KINDS.filter((k) => k.id !== 'voice' || items.some((i) => i.kind === 'voice')).map((k) => (
            <button key={k.id} type="button" onClick={() => setKind(k.id)} className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer ${kind === k.id ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>{k.label}</button>
          ))}
        </div>
        <TokenTermsNotice className="mx-4 mb-2" />
        <FirstPurchasePerkBanner remaining={perk.remaining} percent={perk.percent} className="mx-4 mb-2" />
        {msg && <p className="mx-4 mb-1 text-[11px] text-[#8A6A12] dark:text-[#D4AF37]">{msg}</p>}
        <div className="px-4 pb-4 overflow-y-auto space-y-2">
          {kind !== 'voice' && current && (
            <button type="button" onClick={() => act('none', () => StyleService.equip(kind, null), 'Retiré.')} className="text-[11px] font-bold text-red-500 cursor-pointer">Retirer l'article équipé</button>
          )}
          {kind === 'voice' && current && (
            <button type="button" onClick={() => act('none', () => StyleService.equip(kind, null), 'Voix par défaut remise.')} className="text-[11px] font-bold text-red-500 cursor-pointer">Revenir à la voix par défaut</button>
          )}
          {!loaded && list.length === 0 && <p className="text-xs text-gray-500" data-testid="style-loading">Chargement…</p>}
          {loaded && list.length === 0 && <p className="text-xs text-gray-500">Rien à afficher dans cette catégorie.</p>}
          {list.map((it) => {
            const isOwned = owned.includes(it.id);
            const isOn = current === it.id;
            return (
              <div key={it.id} className={`p-3 rounded-2xl border space-y-2 ${isOn ? 'border-[#D4AF37] bg-amber-50/50 dark:bg-[#D4AF37]/5' : 'border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#0A0A0A]'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-gray-900 dark:text-white">{it.name}</span>
                  {!isOwned && (
                    <span className="text-[11px] font-mono font-bold text-[#D4AF37]">
                      {perk.price(it.price) < it.price && <span className="line-through opacity-60 mr-1">{it.price}</span>}
                      {perk.price(it.price)} jetons
                    </span>
                  )}
                  {isOwned && <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">{isOn ? '✓ Équipé' : 'Possédé'}</span>}
                </div>
                {it.edition && (
                  <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                    ⏳ Édition limitée{it.edition.remaining !== null ? ` · ${it.edition.remaining} restant(s)` : ''}{it.edition.endsAt ? ` · jusqu'au ${new Date(it.edition.endsAt).toLocaleDateString('fr-FR')}` : ''}
                  </p>
                )}
                <Preview item={it} />
                <div>
                  {!isOwned ? (
                    <button type="button" disabled={busyId === it.id || balance < perk.price(it.price)} onClick={() => act(it.id, () => StyleService.purchase(it.id, it.price), 'Achat réussi !')} className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-black text-[11px] font-black disabled:opacity-40 cursor-pointer">
                      {balance < perk.price(it.price) ? 'Jetons insuffisants' : 'Acheter'}
                    </button>
                  ) : !isOn ? (
                    <button type="button" disabled={busyId === it.id} onClick={() => act(it.id, () => StyleService.equip(kind, it.id), 'Équipé.')} className="px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-[11px] font-black cursor-pointer disabled:opacity-40">Équiper</button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default StyleShopModal;
