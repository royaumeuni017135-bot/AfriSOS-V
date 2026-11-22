import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertOctagon, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  copied?: boolean;
}

const LAST_ERROR_KEY = 'afrisos_last_error_v1';

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("❌ [ErrorBoundary] Une erreur critique a été interceptée:", error, errorInfo);
    // On garde la dernière erreur sur l'appareil pour pouvoir la relire même après un rechargement
    try {
      localStorage.setItem(LAST_ERROR_KEY, JSON.stringify({
        time: new Date().toISOString(),
        message: String(error?.message || error),
        stack: String(error?.stack || '').slice(0, 1500),
        componentStack: String(errorInfo?.componentStack || '').slice(0, 1500),
        page: typeof window !== 'undefined' ? `${window.location.pathname}${window.location.hash}` : ''
      }));
    } catch {}
  }

  private buildReport = (): string => {
    const e = this.state.error;
    let saved = '';
    try { saved = localStorage.getItem(LAST_ERROR_KEY) || ''; } catch {}
    return saved || String(e?.stack || e?.message || e || 'Erreur inconnue');
  };

  private handleCopy = async () => {
    const report = this.buildReport();
    try {
      await navigator.clipboard.writeText(report);
      this.setState({ copied: true });
    } catch {
      this.setState({ copied: false });
    }
  };

  private handleReset = () => {
    try {
      localStorage.removeItem('afrisos_active_sos_v1'); // Clean up potentially corrupt SOS state
    } catch {}
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
      
      return (
        <div 
          className="fixed inset-0 z-[10000] flex flex-col items-center justify-center p-4 text-center select-none"
          style={{
            backgroundColor: isDark ? '#060504' : '#FAF6EE',
            color: isDark ? '#FFFFFF' : '#171513'
          }}
        >
          <div 
            className="w-full max-w-md p-6 rounded-2xl border backdrop-blur-md space-y-4 shadow-xl"
            style={{
              backgroundColor: isDark ? 'rgba(10, 10, 10, 0.95)' : 'rgba(255, 253, 248, 0.95)',
              borderColor: 'rgba(212, 175, 55, 0.4)'
            }}
          >
            <div className="flex justify-center">
              <div className="p-3 rounded-full bg-red-500/10 border border-red-500/30">
                <AlertOctagon className="w-10 h-10 text-red-500 animate-pulse" />
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-black tracking-tight uppercase text-red-500">
                Une erreur est survenue
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                L'application a rencontré un dysfonctionnement inattendu lors de l'exécution. Vos données locales sont en sécurité.
              </p>
            </div>

            {this.state.error && (
              <div className="p-3 rounded-xl bg-black/5 dark:bg-black/30 border border-gray-800/10 dark:border-gray-800/50 text-left">
                <p className="text-[10px] font-mono font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Détails techniques :
                </p>
                <p className="text-[11px] font-mono text-red-600 dark:text-red-400 mt-1 break-all line-clamp-6">
                  {this.state.error.toString()}
                </p>
              </div>
            )}

            <button
              onClick={this.handleCopy}
              className="w-full py-2 px-4 rounded-xl font-bold text-[11px] uppercase tracking-wider cursor-pointer border"
              style={{ borderColor: 'rgba(212, 175, 55, 0.5)', color: isDark ? '#F5D061' : '#8A6A12', background: 'transparent' }}
            >
              {this.state.copied ? '✔ Erreur copiée' : "Copier l'erreur (pour l'envoyer à Claude)"}
            </button>

            <button
              onClick={this.handleReset}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-xs uppercase tracking-wider cursor-pointer transition-transform hover:scale-[1.01] active:scale-[0.99]"
              style={{
                background: 'linear-gradient(90deg, #8A6A12 0%, #D4AF37 50%, #F5D061 100%)',
                color: '#171513',
                boxShadow: '0 4px 14px rgba(212, 175, 55, 0.3)'
              }}
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recharger l'application</span>
            </button>
          </div>
          <p className="text-[9px] font-mono text-gray-400 dark:text-gray-500 mt-4 tracking-wider uppercase">
            AfriSOS Assistance • Système de diagnostic actif
          </p>
        </div>
      );
    }

    return this.props.children;
  }
}
