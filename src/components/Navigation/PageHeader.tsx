import React from 'react';
import { AndroidBackButton } from './AndroidBackButton';

export interface PageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  onBack?: () => void;
  backLabel?: string;
  rightAction?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  icon: Icon,
  onBack,
  backLabel = "Retour",
  rightAction,
  className = ""
}) => {
  const isFlush = className.includes('mx-0') || className.includes('!m-0');
  const spacingClasses = isFlush
    ? 'afrisos-safe-header px-4 pt-[calc(1rem+var(--safe-top,0px))] pl-[calc(1rem+var(--safe-left,0px))] pr-[calc(1rem+var(--safe-right,0px))] pb-4'
    : 'afrisos-safe-header -mx-3 -mt-3 px-4 pt-[calc(1rem+var(--safe-top,0px))] pl-[calc(1rem+var(--safe-left,0px))] pr-[calc(1rem+var(--safe-right,0px))] pb-4 mb-6 rounded-b-3xl';

  return (
    <header 
      className={`${spacingClasses} bg-[var(--card)] border-b-2 border-[var(--gold)]/30 light:border-[var(--card-border)] shadow-lg shadow-black/5 dark:shadow-black/40 transition-colors ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && <AndroidBackButton onClick={onBack} label={backLabel} />}
          
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {Icon && (
                <div className="w-8 h-8 rounded-xl bg-[var(--gold)]/15 border border-[var(--gold)]/35 flex items-center justify-center shrink-0 shadow-xs text-[var(--gold)]">
                  <Icon className="w-4 h-4 text-[var(--gold)]" />
                </div>
              )}
              <h1 className="text-xl sm:text-2xl font-serif font-black tracking-tight text-[var(--gold)] truncate">
                {title}
              </h1>
            </div>
            {subtitle && (
              <div className="text-[10px] sm:text-xs text-[var(--text-secondary)] font-mono tracking-wide mt-0.5">
                {subtitle}
              </div>
            )}
          </div>
        </div>

        {rightAction && (
          <div className="shrink-0 flex items-center">
            {rightAction}
          </div>
        )}
      </div>
    </header>
  );
};
