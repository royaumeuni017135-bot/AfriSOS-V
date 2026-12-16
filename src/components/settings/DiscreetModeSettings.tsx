import React from 'react';
import { EyeOff } from 'lucide-react';
import { SettingsPopupModule } from './SettingsPopupModule';
import { isDiscreetArmed, isShakeSosOn, setShakeSos } from '../../services/DiscreetSosService';

/** Réglages du MODE DISCRET (SOS silencieux). Contenu dans une fenêtre pour garder la page courte. */
export const DiscreetModeSettings: React.FC = () => {
  const [shake, setShake] = React.useState<boolean>(() => isShakeSosOn());
  const armed = isDiscreetArmed();
  return (
    <SettingsPopupModule
      testId="settings-discreet-mode"
      icon={<EyeOff className="w-4 h-4" />}
      title="Mode discret (SOS silencieux)"
      summary={armed ? 'Préparé' : 'À préparer'}
    >
      <p className="text-xs text-gray-300 light:text-[#171513] leading-relaxed">
        Un écran noir, sans texte. <b>3 appuis rapides</b> ou <b>un appui long de 3 secondes</b> envoient ton SOS
        <b> sans son, sans vibration, sans message</b>. C'est la même alerte que le SOS normal (tes proches sont prévenus).
      </p>

      <div className="rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5] p-3 space-y-1.5">
        <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Mettre l'icône discrète sur ton écran d'accueil</p>
        <ol className="list-decimal pl-4 text-xs text-gray-400 light:text-[#57524D] space-y-1">
          <li>Touche « Préparer et essayer » ci-dessous, puis « Activer le mode discret ».</li>
          <li>Ouvre <b>Chrome</b> (pas l'application) avec l'adresse affichée sur cette page, menu (3 points), <b>« Ajouter à l'écran d'accueil »</b>, nom <b>Notes</b>.</li>
          <li>Ou : appui long sur l'icône AfriSOS, raccourci <b>« Notes »</b>, glisse-le sur l'écran d'accueil.</li>
        </ol>
        <p className="text-[11px] text-gray-500 light:text-[#6B6661]">
          Ça dépend de ton téléphone et de la version d'Android : si « Notes » n'apparaît pas, réinstalle l'application.
        </p>
      </div>

      <a
        href="/?discreet=1&setup=1"
        data-testid="discreet-open-setup"
        className="flex items-center justify-center min-h-[44px] rounded-xl bg-[#D4AF37] text-[#171513] text-sm font-bold"
      >
        Préparer et essayer le mode discret
      </a>

      <button
        type="button"
        role="switch"
        aria-checked={shake}
        data-testid="shake-sos-toggle"
        onClick={() => { const n = !shake; setShake(n); setShakeSos(n); }}
        className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5] px-3"
      >
        <span className="min-w-0">
          <span className="block text-xs font-bold text-gray-200 light:text-[#171513]">SOS par secousse (option)</span>
          <span className="block text-[11px] text-gray-400 light:text-[#57524D]">
            Application ouverte : 4 grosses secousses en 3 secondes. Attention : une alerte réelle part. Désactivé par défaut.
          </span>
        </span>
        <span className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${shake ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-gray-300'}`} aria-hidden="true">
          <span className={`inline-block h-5 w-5 mt-0.5 rounded-full bg-white shadow transition-transform ${shake ? 'translate-x-5' : 'translate-x-0.5'}`} />
        </span>
      </button>
    </SettingsPopupModule>
  );
};
