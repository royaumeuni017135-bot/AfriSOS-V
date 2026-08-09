import React, { useState, useEffect } from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2, RefreshCw, Copy, ExternalLink, ArrowLeft, Smartphone, Check, X, Terminal } from 'lucide-react';

interface PwaDiagnosticViewProps {
  onBack?: () => void;
}

interface DiagnosticResult {
  title: string;
  status: 'success' | 'warning' | 'error' | 'loading';
  details: string;
  raw?: any;
}

export const PwaDiagnosticView: React.FC<PwaDiagnosticViewProps> = ({ onBack }) => {
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<Record<string, DiagnosticResult>>({});
  const [copied, setCopied] = useState(false);
  const [deferredPromptState, setDeferredPromptState] = useState<any>(null);
  const [promptResult, setPromptResult] = useState<string | null>(null);

  useEffect(() => {
    // Listen for beforeinstallprompt globally
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPromptState(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    runDiagnostics();

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const runDiagnostics = async () => {
    setLoading(true);
    const newResults: Record<string, DiagnosticResult> = {};

    // 1. Secure Context & Protocol
    newResults['secure'] = {
      title: 'Contexte Sécurisé & Protocole',
      status: window.isSecureContext && location.protocol === 'https:' ? 'success' : (location.hostname === 'localhost' ? 'success' : 'warning'),
      details: `Protocol: ${location.protocol} | isSecureContext: ${window.isSecureContext ? 'OUI' : 'NON'} | Hostname: ${location.hostname}`
    };

    // 2. Current URL
    newResults['url'] = {
      title: 'URL Actuelle',
      status: 'success',
      details: window.location.href
    };

    // 3. Display Mode
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
    const isFullscreen = window.matchMedia('(display-mode: fullscreen)').matches;
    newResults['display'] = {
      title: "Mode d'affichage PWA",
      status: isStandalone ? 'success' : 'warning',
      details: `Standalone (installé): ${isStandalone ? 'OUI' : 'NON'} | Fullscreen: ${isFullscreen ? 'OUI' : 'NON'}`
    };

    // 4. Manifest Link in DOM
    const manifestLink = document.querySelector('link[rel="manifest"]') as HTMLLinkElement;
    if (manifestLink) {
      newResults['dom_manifest'] = {
        title: 'Balise <link rel="manifest"> dans le DOM',
        status: 'success',
        details: `href: ${manifestLink.getAttribute('href')} | Absolute URL: ${manifestLink.href}`
      };
    } else {
      newResults['dom_manifest'] = {
        title: 'Balise <link rel="manifest"> dans le DOM',
        status: 'error',
        details: 'Aucune balise link[rel="manifest"] trouvée dans le HTML document.'
      };
    }

    // 5. Fetch Manifest.json
    try {
      const res = await fetch('/manifest.json');
      const contentType = res.headers.get('content-type') || '';
      const text = await res.text();
      let isValidJson = false;
      let manifestData: any = null;
      try {
        manifestData = JSON.parse(text);
        isValidJson = true;
      } catch (e) {
        isValidJson = false;
      }

      const isHtml = text.trim().toLowerCase().startsWith('<!doctype') || text.trim().toLowerCase().startsWith('<html');

      if (res.ok && isValidJson && !isHtml) {
        newResults['fetch_manifest'] = {
          title: 'Test Fetch /manifest.json',
          status: 'success',
          details: `Status: ${res.status} | Content-Type: ${contentType} | Size: ${text.length} octets | Valid JSON: OUI\nName: ${manifestData.name} | Short: ${manifestData.short_name} | Start_url: ${manifestData.start_url} | Scope: ${manifestData.scope} | Display: ${manifestData.display} | Icons count: ${manifestData.icons?.length || 0}`,
          raw: manifestData
        };
      } else if (isHtml) {
        newResults['fetch_manifest'] = {
          title: 'Test Fetch /manifest.json',
          status: 'error',
          details: `❌ MANIFEST RÉELLEMENT SERVI COMME HTML (SPA fallback intercepté). Status: ${res.status} | Content-Type: ${contentType}`
        };
      } else {
        newResults['fetch_manifest'] = {
          title: 'Test Fetch /manifest.json',
          status: 'error',
          details: `Erreur HTTP ${res.status} ou JSON invalide. Content-Type: ${contentType}`
        };
      }
    } catch (err: any) {
      newResults['fetch_manifest'] = {
        title: 'Test Fetch /manifest.json',
        status: 'error',
        details: `Exception réseau: ${err.message}`
      };
    }

    // 6. Fetch sw.js
    try {
      const res = await fetch('/sw.js');
      const contentType = res.headers.get('content-type') || '';
      const text = await res.text();
      const isHtml = text.trim().toLowerCase().startsWith('<!doctype') || text.trim().toLowerCase().startsWith('<html');

      if (res.ok && !isHtml && (contentType.includes('javascript') || text.includes('addEventListener') || text.includes('install'))) {
        newResults['fetch_sw'] = {
          title: 'Test Fetch /sw.js',
          status: 'success',
          details: `Status: ${res.status} | Content-Type: ${contentType} | Size: ${text.length} octets | Contient du JS valide: OUI`
        };
      } else if (isHtml) {
        newResults['fetch_sw'] = {
          title: 'Test Fetch /sw.js',
          status: 'error',
          details: `❌ SW.JS RENVOIE DU HTML (SPA fallback intercepté). Status: ${res.status} | Content-Type: ${contentType}`
        };
      } else {
        newResults['fetch_sw'] = {
          title: 'Test Fetch /sw.js',
          status: 'warning',
          details: `Status: ${res.status} | Content-Type: ${contentType} | Size: ${text.length} octets`
        };
      }
    } catch (err: any) {
      newResults['fetch_sw'] = {
        title: 'Test Fetch /sw.js',
        status: 'error',
        details: `Exception réseau: ${err.message}`
      };
    }

    // 7. Service Worker Registration & Controller Status
    if ('serviceWorker' in navigator) {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        const controller = navigator.serviceWorker.controller;
        
        let regDetails = `Enregistrements actifs: ${registrations.length}\n`;
        registrations.forEach((reg, i) => {
          regDetails += `[#${i+1}] scope: ${reg.scope} | active: ${!!reg.active} | waiting: ${!!reg.waiting} | installing: ${!!reg.installing}\n`;
        });

        regDetails += `Controller actuel: ${controller ? controller.scriptURL : 'AUCUN (La page actuelle n\'est pas contrôlée par le SW)'}`;

        newResults['sw_reg'] = {
          title: 'Service Worker & Controller (navigator.serviceWorker)',
          status: registrations.length > 0 && controller ? 'success' : 'warning',
          details: regDetails
        };
      } catch (err: any) {
        newResults['sw_reg'] = {
          title: 'Service Worker & Controller',
          status: 'error',
          details: `Erreur d'inspection: ${err.message}`
        };
      }
    } else {
      newResults['sw_reg'] = {
        title: 'Service Worker & Controller',
        status: 'error',
        details: 'navigator.serviceWorker non supporté par ce navigateur.'
      };
    }

    // 8. Test Icons Fetch
    const iconPaths = [
      '/icons/icon-192.png',
      '/icons/icon-512.png',
      '/icons/icon-maskable-192.png',
      '/icons/icon-maskable-512.png'
    ];

    let iconReport = '';
    let allIconsOk = true;
    for (const path of iconPaths) {
      try {
        const res = await fetch(path);
        const ctype = res.headers.get('content-type') || '';
        const len = res.headers.get('content-length') || 'inconnu';
        const isHtml = ctype.includes('html');
        if (res.ok && !isHtml) {
          iconReport += `✅ ${path} -> Status ${res.status}, Type: ${ctype}, Size: ${len}\n`;
        } else {
          allIconsOk = false;
          iconReport += `❌ ${path} -> Status ${res.status}, Type: ${ctype} ${isHtml ? '(EST DU HTML!)' : ''}\n`;
        }
      } catch (e: any) {
        allIconsOk = false;
        iconReport += `❌ ${path} -> Erreur: ${e.message}\n`;
      }
    }

    newResults['icons'] = {
      title: 'Vérification des Icônes PWA',
      status: allIconsOk ? 'success' : 'error',
      details: iconReport.trim()
    };

    // 9. beforeinstallprompt status
    newResults['prompt_event'] = {
      title: 'Événement beforeinstallprompt',
      status: deferredPromptState ? 'success' : 'warning',
      details: deferredPromptState 
        ? '✅ BEFOREINSTALLPROMPT REÇU (Chrome propose l\'installation !)' 
        : '⚠️ BEFOREINSTALLPROMPT NON REÇU (Chrome n\'a pas encore émis l\'événement dans cette session ou l\'app est déjà installée).'
    };

    setLoading(false);
  };

  const triggerInstallPrompt = async () => {
    if (deferredPromptState) {
      try {
        deferredPromptState.prompt();
        const choiceResult = await deferredPromptState.userChoice;
        setPromptResult(`Résultat du choix utilisateur : ${choiceResult.outcome}`);
        if (choiceResult.outcome === 'accepted') {
          setDeferredPromptState(null);
        }
      } catch (e: any) {
        setPromptResult(`Erreur lors du prompt() : ${e.message}`);
      }
    } else {
      setPromptResult('Aucun événement beforeinstallprompt en mémoire pour déclencher prompt().');
    }
  };

  const copyFullReport = () => {
    let reportText = `========== AFRISOS PWA DIAGNOSTIC REPORT ==========\n`;
    reportText += `Timestamp: ${new Date().toISOString()}\n`;
    reportText += `URL: ${window.location.href}\n\n`;

    Object.entries(results).forEach(([key, val]) => {
      const res = val as DiagnosticResult;
      reportText += `[${res.title}] - Statut: ${res.status.toUpperCase()}\n`;
      reportText += `${res.details}\n\n`;
    });

    reportText += `beforeinstallprompt disponible: ${deferredPromptState ? 'OUI' : 'NON'}\n`;
    reportText += `===================================================\n`;

    navigator.clipboard.writeText(reportText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#04060B] text-white flex flex-col overflow-hidden font-sans">
      
      {/* Header */}
      <header className="bg-[#0C0F17] border-b border-[#D4AF37]/40 px-4 py-3 flex items-center justify-between shrink-0 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#F5D061] text-black flex items-center justify-center font-bold">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-black font-serif text-white uppercase tracking-wider">
              Diagnostic PWA AfriSOS
            </h1>
            <p className="text-[10px] text-[#D4AF37] font-mono">
              Analyse d'installabilité Chrome Android & Vercel
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={runDiagnostics}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#D4AF37] ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>

          {onBack && (
            <button
              onClick={onBack}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center gap-1.5 shadow"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Retour App</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Diagnostic Body */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 max-w-4xl mx-auto w-full">
        
        {/* Action Bar */}
        <div className="p-4 rounded-2xl bg-[#0B0F18] border border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg">
          <div className="space-y-1 text-center sm:text-left">
            <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2 justify-center sm:justify-start">
              <Terminal className="w-4 h-4 text-[#D4AF37]" />
              <span>Outils de Test Interactifs</span>
            </h3>
            <p className="text-[11px] text-gray-400">
              Testez directement le déclencheur d'installation natif si Chrome a émis l'événement.
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={triggerInstallPrompt}
              disabled={!deferredPromptState}
              className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl font-mono font-bold text-xs flex items-center justify-center gap-1.5 shadow transition-all ${
                deferredPromptState 
                  ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black hover:brightness-110' 
                  : 'bg-gray-800 text-gray-500 cursor-not-allowed'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{deferredPromptState ? 'Tester prompt() Installation' : 'Prompt indisponible'}</span>
            </button>

            <button
              onClick={copyFullReport}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white border border-gray-700 font-mono font-bold text-xs flex items-center justify-center gap-1.5 shadow transition-all"
            >
              <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{copied ? 'Rapport Copié !' : 'Copier Rapport'}</span>
            </button>
          </div>
        </div>

        {promptResult && (
          <div className="p-3 rounded-xl bg-[#1c160b] border border-[#D4AF37] text-xs font-mono text-[#D4AF37]">
            {promptResult}
          </div>
        )}

        {/* Results Grid */}
        {loading ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-10 h-10 border-4 border-[#D4AF37] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-gray-400 font-mono">Exécution des tests de diagnostic PWA...</p>
          </div>
        ) : (
          <div className="space-y-3">
            {Object.entries(results).map(([key, val]) => {
              const res = val as DiagnosticResult;
              return (
              <div 
                key={key}
                className={`p-4 rounded-2xl bg-[#0B0F18] border transition-all space-y-2 ${
                  res.status === 'success' ? 'border-emerald-500/40 bg-emerald-950/10' :
                  res.status === 'error' ? 'border-red-500/60 bg-red-950/20 shadow-[0_0_15px_rgba(239,68,68,0.2)]' :
                  'border-amber-500/40 bg-amber-950/10'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-xs text-white uppercase font-serif tracking-wide flex items-center gap-2">
                    {res.status === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                    {res.status === 'error' && <X className="w-4 h-4 text-red-400 shrink-0" />}
                    {res.status === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
                    <span>{res.title}</span>
                  </span>

                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase ${
                    res.status === 'success' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                    res.status === 'error' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
                    'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  }`}>
                    {res.status.toUpperCase()}
                  </span>
                </div>

                <pre className="text-[11px] font-mono text-gray-300 bg-black/60 p-3 rounded-xl border border-gray-800 overflow-x-auto whitespace-pre-wrap leading-relaxed">
                  {res.details}
                </pre>
              </div>
            );})}
          </div>
        )}

        <div className="text-center pt-4 pb-8 text-[11px] text-gray-500 font-mono">
          AfriSOS Diagnostic PWA • Conforme aux exigences d'installabilité W3C & Chromium
        </div>

      </main>

    </div>
  );
};
