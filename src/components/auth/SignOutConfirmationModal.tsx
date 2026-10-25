import React, { useState } from 'react';
import { LogOut, X, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const SignOutConfirmationModal: React.FC = () => {
  const { showSignOutModal, confirmSignOut, cancelSignOut, user } = useAuth();
  const [isProcessing, setIsProcessing] = useState(false);

  if (!showSignOutModal) return null;

  const handleConfirm = async () => {
    setIsProcessing(true);
    try {
      await confirmSignOut();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div 
      data-desktop-overlay="true"
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={cancelSignOut}
      role="dialog"
      aria-modal="true"
      aria-labelledby="signout-modal-title"
    >
      <div 
        className="w-full max-w-sm bg-white dark:bg-[#0E0E0E] text-gray-900 dark:text-white border border-gray-200 dark:border-red-500/30 rounded-3xl p-5 sm:p-6 shadow-2xl relative space-y-4 text-center animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Bouton de fermeture en haut à droite */}
        <button
          type="button"
          onClick={cancelSignOut}
          disabled={isProcessing}
          className="absolute top-4 right-4 p-2 rounded-full bg-gray-100 dark:bg-white/10 text-gray-500 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white border border-gray-200 dark:border-white/10 min-w-[36px] min-h-[36px] flex items-center justify-center active:scale-95 transition-all cursor-pointer disabled:opacity-50"
          aria-label="Annuler la déconnexion"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Icône d'alerte / Déconnexion au centre */}
        <div className="flex justify-center pt-2">
          <div className="w-14 h-14 rounded-2xl bg-red-500/10 dark:bg-red-950/30 border border-red-500/30 text-red-600 dark:text-red-400 shadow-md flex items-center justify-center">
            <LogOut className="w-7 h-7 text-red-500" />
          </div>
        </div>

        {/* Titre et description */}
        <div className="space-y-1.5">
          <h2 id="signout-modal-title" className="text-base sm:text-lg font-black font-serif text-gray-950 dark:text-white">
            Confirmer la déconnexion ?
          </h2>
          <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
            Voulez-vous vraiment vous déconnecter de votre compte <strong className="text-gray-900 dark:text-white font-bold">{user?.name || 'AfriSOS'}</strong> ?
          </p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-normal pt-1">
            Vous passerez en mode invité. Vos alertes locales d'urgence restent accessibles et vous pourrez vous reconnecter à tout moment.
          </p>
        </div>

        {/* Boutons d'action : Annuler ou Valider (OK) */}
        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            onClick={cancelSignOut}
            disabled={isProcessing}
            className="flex-1 py-3 px-4 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold text-xs transition-all active:scale-98 min-h-[44px] cursor-pointer disabled:opacity-50"
          >
            Annuler
          </button>
          
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isProcessing}
            className="flex-1 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-red-600/30 transition-all active:scale-98 min-h-[44px] cursor-pointer disabled:opacity-50"
          >
            {isProcessing ? (
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Déconnexion...</span>
              </div>
            ) : (
              <>
                <LogOut className="w-3.5 h-3.5 text-white" />
                <span>OK, Se déconnecter</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
