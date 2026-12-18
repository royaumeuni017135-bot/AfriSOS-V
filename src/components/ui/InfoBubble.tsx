import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';

/**
 * Aide contextuelle uniforme d'AfriSOS (remplace les textes « Comment ça marche ? » qui se dépliaient dans la page).
 *  - court  → bulle qui sort du bouton, avec une flèche qui pointe vers lui ;
 *  - long   → grand pop-up centré avec une croix à droite.
 * Les couleurs viennent des variables du thème (clair / sombre), jamais de noir en dur.
 */
export interface InfoBubbleProps {
  /** Texte du bouton (ex. « Comment ça marche ? »). Sans texte : simple « ? » rond. */
  label?: string;
  /** Titre affiché en haut du contenu. */
  title?: string;
  /** Contenu long (plusieurs paragraphes, listes) → pop-up centré au lieu d'une bulle. */
  long?: boolean;
  /** Variante visuelle du bouton. */
  variant?: 'pill' | 'row' | 'icon';
  className?: string;
  children: React.ReactNode;
  testId?: string;
}

const GAP = 10;
const MARGIN = 12;

function useEscapeAndBack(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);
}

/** Pop-up centré (contenu long). Peut être utilisé seul, contrôlé par le parent. */
export const InfoDialog: React.FC<{ open: boolean; onClose: () => void; title?: string; children: React.ReactNode; testId?: string }> = ({ open, onClose, title, children, testId }) => {
  useEscapeAndBack(open, onClose);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      data-desktop-overlay="true"
      data-testid={testId ? `${testId}-dialog` : 'info-dialog'}
      className="fixed inset-0 z-[10050] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[85vh] flex flex-col rounded-3xl bg-[var(--card)] text-[var(--text-primary)] border border-[var(--gold)]/35 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--card-border)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-[10px] bg-[var(--gold)]/15 border border-[var(--gold)]/35 flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4 text-[var(--gold)]" />
            </div>
            <h3 className="text-base font-serif font-black text-[var(--gold)] truncate">{title || 'Information'}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            data-testid="info-close"
            className="h-8 w-8 rounded-[10px] flex items-center justify-center bg-[var(--card)] border border-[var(--gold)]/35 text-[var(--gold)] hover:border-[var(--gold)] active:scale-95 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto text-xs leading-relaxed text-[var(--text-secondary)] space-y-2">{children}</div>
      </div>
    </div>,
    document.body
  );
};

/** Bulle avec flèche ancrée sur un bouton. */
const Bubble: React.FC<{ anchor: HTMLElement | null; onClose: () => void; title?: string; children: React.ReactNode; testId?: string }> = ({ anchor, onClose, title, children, testId }) => {
  const ref = useRef<HTMLDivElement>(null);
  const placementRef = useRef<'top' | 'bottom' | null>(null);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; arrowLeft: number; placement: 'top' | 'bottom'; maxH: number } | null>(null);
  useEscapeAndBack(true, onClose);

  // La largeur est connue dès le premier rendu : on mesure la hauteur avec la VRAIE largeur (pas de saut ensuite).
  const width = typeof window === 'undefined' ? 300 : Math.min(340, window.innerWidth - MARGIN * 2);

  const compute = useCallback(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const natural = ref.current?.scrollHeight || ref.current?.offsetHeight || 140;
    const spaceBelow = vh - r.bottom - GAP - MARGIN;
    const spaceAbove = r.top - GAP - MARGIN;
    // Reste en bas s'il y a la place ; sinon passe en haut ; sinon prend le côté le plus spacieux.
    // Le côté (haut / bas) est choisi UNE SEULE FOIS à l'ouverture : la bulle ne saute plus d'un côté à l'autre.
    const placement: 'top' | 'bottom' = placementRef.current
      || (spaceBelow >= natural || spaceBelow >= spaceAbove ? 'bottom' : 'top');
    placementRef.current = placement;
    const maxH = Math.max(120, placement === 'bottom' ? spaceBelow : spaceAbove);
    const cx = r.left + r.width / 2;
    const left = Math.min(Math.max(cx - width / 2, MARGIN), vw - width - MARGIN);
    const arrowLeft = Math.min(Math.max(cx - left, 18), width - 18);
    // En haut, on ancre par le BAS de la bulle : sa hauteur n'a aucune importance, elle ne bouge plus.
    setPos(placement === 'bottom'
      ? { top: r.bottom + GAP, left, arrowLeft, placement, maxH }
      : { bottom: vh - r.top + GAP, left, arrowLeft, placement, maxH });
  }, [anchor, width]);

  // Calculée à l'ouverture seulement (plus à chaque rafraîchissement du contenu) : la bulle apparaît directement à sa place.
  useLayoutEffect(() => { compute(); }, [compute]);
  useEffect(() => {
    // Faire défiler le texte DANS la bulle ne doit jamais la repositionner
    const on = (e?: Event) => {
      const tgt = e && (e.target as Node | null);
      if (tgt && ref.current && tgt instanceof Node && ref.current.contains(tgt)) return;
      compute();
    };
    window.addEventListener('resize', on);
    window.addEventListener('scroll', on, true);
    return () => { window.removeEventListener('resize', on); window.removeEventListener('scroll', on, true); };
  }, [compute]);

  useEffect(() => {
    const onDown = (e: Event) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor?.contains(t)) return;
      onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown); };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      data-testid={testId ? `${testId}-bubble` : 'info-bubble'}
      data-placement={pos?.placement}
      style={{
        position: 'fixed',
        top: pos ? pos.top : -9999,
        bottom: pos ? pos.bottom : undefined,
        left: pos?.left ?? -9999,
        width,
        maxHeight: pos?.maxH,
        // Invisible tant que la position n'est pas calculée : elle apparaît directement au bon endroit.
        visibility: pos ? 'visible' : 'hidden'
      }}
      className="z-[10050] rounded-2xl bg-[var(--card)] text-[var(--text-primary)] border border-[var(--gold)]/45 shadow-2xl animate-in fade-in duration-100 flex flex-col"
    >
      {/* flèche vers le bouton */}
      <span
        aria-hidden="true"
        style={{
          left: (pos?.arrowLeft ?? 20) - 7,
          ...(pos?.placement === 'top'
            ? { bottom: -7, borderRight: '1px solid var(--gold-line, rgba(212,175,55,.45))', borderBottom: '1px solid var(--gold-line, rgba(212,175,55,.45))' }
            : { top: -7, borderLeft: '1px solid var(--gold-line, rgba(212,175,55,.45))', borderTop: '1px solid var(--gold-line, rgba(212,175,55,.45))' }),
        } as React.CSSProperties}
        className="absolute w-[14px] h-[14px] rotate-45 bg-[var(--card)]"
      />
      <div className="relative flex items-start justify-between gap-2 px-3 pt-2.5">
        <p className="text-[12px] font-serif font-black text-[var(--gold)] leading-snug">{title || 'Information'}</p>
        <button type="button" onClick={onClose} aria-label="Fermer" className="shrink-0 h-6 w-6 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--gold)] cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="relative px-3 pb-3 pt-1 overflow-y-auto text-[11px] leading-relaxed text-[var(--text-secondary)] space-y-1.5">{children}</div>
    </div>,
    document.body
  );
};

export const InfoBubble: React.FC<InfoBubbleProps> = ({ label, title, long, variant, className = '', children, testId }) => {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const v = variant || (label ? 'pill' : 'icon');

  const base = 'inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all text-[var(--gold)]';
  const cls =
    v === 'icon'
      ? `${base} h-[22px] w-[22px] justify-center rounded-full border border-[var(--gold)]/45 bg-[var(--gold)]/10 hover:bg-[var(--gold)]/20 relative before:absolute before:-inset-[8px] before:content-['']`
      : v === 'row'
        ? `${base} w-full justify-between text-[11px] font-bold py-1`
        : `${base} px-2.5 py-1 rounded-full border border-[var(--gold)]/45 bg-[var(--gold)]/10 hover:bg-[var(--gold)]/20 text-[11px] font-bold`;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        data-testid={testId || 'info-trigger'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label || title || 'Aide'}
        onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
        className={`${cls} ${className}`}
      >
        <HelpCircle className={v === 'icon' ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5 shrink-0'} />
        {label && <span>{label}</span>}
      </button>
      {open && (long
        ? <InfoDialog open onClose={close} title={title || label} testId={testId}>{children}</InfoDialog>
        : typeof document !== 'undefined' && <Bubble anchor={btnRef.current} onClose={close} title={title || label} testId={testId}>{children}</Bubble>)}
    </>
  );
};

/** Zone quelconque cliquable (ex. une mission) : toucher fait sortir une bulle ancrée dessus. */
export const InfoAnchor: React.FC<{ title: string; className?: string; testId?: string; bubble: React.ReactNode; children: React.ReactNode }> = ({ title, className = '', testId, bubble, children }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        ref={ref}
        type="button"
        data-testid={testId || 'info-anchor'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
        className={`text-left cursor-pointer active:opacity-80 ${className}`}
      >
        {children}
      </button>
      {open && typeof document !== 'undefined' && <Bubble anchor={ref.current} onClose={close} title={title} testId={testId}>{bubble}</Bubble>}
    </>
  );
};

/** Ligne de question (FAQ) : toucher la ligne fait sortir la réponse dans une bulle ancrée sur la ligne. */
export const InfoRow: React.FC<{ question: string; className?: string; testId?: string; children: React.ReactNode }> = ({ question, className = '', testId, children }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        ref={ref}
        type="button"
        data-testid={testId || 'info-row'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
        className={`w-full p-3.5 text-left flex items-center justify-between gap-3 rounded-2xl bg-[var(--card)] border border-[var(--card-border)] hover:border-[var(--gold)]/60 active:scale-[0.99] transition-all cursor-pointer ${open ? 'border-[var(--gold)]' : ''} ${className}`}
      >
        <span className="text-xs font-bold text-[var(--text-primary)] leading-snug">{question}</span>
        <HelpCircle className="w-4 h-4 text-[var(--gold)] shrink-0" />
      </button>
      {open && typeof document !== 'undefined' && <Bubble anchor={ref.current} onClose={close} title={question} testId={testId}>{children}</Bubble>}
    </>
  );
};

export default InfoBubble;
