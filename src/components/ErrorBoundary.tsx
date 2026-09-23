import React, { Component, ErrorInfo, ReactNode } from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary] Error caught by boundary:', error, errorInfo);
  }

  public handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 rounded-3xl bg-red-500/10 dark:bg-red-950/20 border border-red-500/30 text-center space-y-4 my-4 max-w-lg mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-red-500/20 text-red-500 shrink-0 mx-auto flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-black text-gray-900 dark:text-[#D4AF37] uppercase tracking-wider">
              {this.props.fallbackTitle || 'Incident de rendu détecté'}
            </h3>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
              Un élément visuel a rencontré une anomalie temporaire. Votre session AfriSOS reste sécurisée.
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-bold text-xs inline-flex items-center gap-2 active:scale-95 transition-all shadow-md min-h-[44px]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Réinitialiser la vue</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
