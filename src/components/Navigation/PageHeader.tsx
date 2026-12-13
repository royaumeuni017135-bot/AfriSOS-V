import React from 'react';
import { AndroidBackButton } from './AndroidBackButton';
import { useEmbeddedPage } from './EmbeddedPageContext';

export interface PageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  onBack?: () => void;
  backLabel?: string;
  /** Mode PC : garder la flèche quand elle revient à l'intérieur de la page (sinon elle est cachée). */
  keepBackOnDesktop?: boolean;
  rightAction?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  icon: Icon,
  onBack,
  backLabel = "Retour",
  keepBackOnDesktop = false,
  rightAction,
  className = ""
}) => {
  const embedded = useEmbeddedPage();
  // Page ouverte depuis la barre du bas : l'en-tête de l'accueil est déjà là, on ne garde que les boutons utiles
  if (embedded) {
    return rightAction ? (
      <div
        className="flex items-center justify-end gap-[8px] px-[12px] pt-[2px]"
        style={{ marginTop: 'calc(-1 * var(--page-pad, 0px))' }}
        data-testid="page-header-embedded"
      >
        {rightAction}
      </div>
    ) : null;
  }
  const isFlush = className.includes('mx-0') || className.includes('!m-0');
  const spacingClasses = isFlush
    ? 'afrisos-safe-header px-[12px] py-[10px] top-0'
    : 'afrisos-safe-header afrisos-page-header-bleed -mx-[16px] -mt-[16px] px-[12px] py-[10px] mb-[24px] rounded-none -top-[16px]';

  // Le décalage « pleine largeur » suit la marge réelle de l'écran (variable posée par ViewScrollContainer) :
  // même largeur d'en-tête partout, que l'écran ait une marge ou non.
  const bleedStyle: React.CSSProperties | undefined = isFlush ? undefined : {
    marginLeft: 'calc(-1 * var(--page-pad, 0px))',
    marginRight: 'calc(-1 * var(--page-pad, 0px))',
    marginTop: 'calc(-1 * var(--page-pad, 0px))',
    top: 'calc(-1 * var(--page-pad, 0px))',
  };

  return (
    <header 
      style={bleedStyle}
      className={`sticky z-40 ${spacingClasses} bg-[var(--card)] border-b-2 border-[var(--gold)]/30 light:border-[var(--card-border)] shadow-lg shadow-black/5 dark:shadow-black/40 transition-colors before:content-[''] before:absolute before:inset-x-0 before:-top-[32px] before:h-[32px] before:bg-[var(--card)] before:pointer-events-none ${className}`}
    >
      <div className="flex items-center justify-between gap-[8px] min-h-[44px]">
        <div className="flex items-center gap-[8px] flex-1 min-w-0">
          {onBack && <AndroidBackButton onClick={onBack} label={backLabel} keepOnDesktop={keepBackOnDesktop} />}
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-[8px] min-w-0">
              {Icon && (
                <div className="w-[28px] h-[28px] rounded-[10px] bg-[var(--gold)]/15 border border-[var(--gold)]/35 flex items-center justify-center shrink-0 shadow-xs text-[var(--gold)]">
                  <Icon className="w-[14px] h-[14px] text-[var(--gold)]" />
                </div>
              )}
              <h1 className="text-[18px] leading-[22px] font-serif font-black tracking-tight text-[var(--gold)] truncate pr-[6px]">
                {title}
              </h1>
            </div>
            {subtitle && (
              <div className="text-[10px] leading-[14px] line-clamp-1 text-[var(--text-secondary)] font-mono tracking-wide mt-[2px]">
                {subtitle}
              </div>
            )}
          </div>
        </div>

        {rightAction && (
          <div className="shrink-0 flex items-center whitespace-nowrap">
            {rightAction}
          </div>
        )}
      </div>
    </header>
  );
};

