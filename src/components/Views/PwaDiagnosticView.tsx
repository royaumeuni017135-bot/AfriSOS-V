import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2, RefreshCw, Copy, ExternalLink, ArrowLeft, Smartphone, Check, X, Terminal, Globe, FileText, Cpu, Image, Lock } from 'lucide-react';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { PageHeader } from '../Navigation/PageHeader';
import { PwaLiveChecks } from './PwaLiveChecks';

interface PwaDiagnosticViewProps {
  onBack?: () => void;
}

export const PwaDiagnosticView: React.FC<PwaDiagnosticViewProps> = ({ onBack }) => {
  const swSub = useSubFeature('pwa_sw_status');
  const cacheSub = useSubFeature('pwa_cache_storage');

  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [deferredPromptState, setDeferredPromptState] = useState<any>(null);
  const [promptResult, setPromptResult] = useState<string | null>(null);

  // Diagnostic states
  const [httpsOk, setHttpsOk] = useState(false);
  const [secureContext, setSecureContext] = useState(false);
  const [currentUrl, setCurrentUrl] = useState('');
  
  // Manifest
  const [manifestStatus, setManifestStatus] = useState<number | null>(null);
  const [manifestMime, setManifestMime] = useState('');
  const [manifestText, setManifestText] = useState('');
  const [manifestJson, setManifestJson] = useState<any>(null);
  const [manifestUrlFinal, setManifestUrlFinal] = useState('');
  const [manifestDomHref, setManifestDomHref] = useState('');

  // Service Worker
  const [swStatus, setSwStatus] = useState<number | null>(null);
  const [swMime, setSwMime] = useState('');
  const [swUrlFinal, setSwUrlFinal] = useState('');
  const [swRegistrationsCount, setSwRegistrationsCount] = useState(0);
  const [swScope, setSwScope] = useState('');
  const [swActive, setSwActive] = useState(false);
  const [swControllerUrl, setSwControllerUrl] = useState<string | null>(null);

  // Icons
  const [icon192, setIcon192] = useState<{ ok: boolean; status: number; mime: string; size: string; decodable: boolean }>({ ok: false, status: 0, mime: '', size: '', decodable: false });
  const [icon512, setIcon512] = useState<{ ok: boolean; status: number; mime: string; size: string; decodable: boolean }>({ ok: false, status: 0, mime: '', size: '', decodable: false });
  const [iconMask192, setIconMask192] = useState<{ ok: boolean; status: number; mime: string; size: string; decodable: boolean }>({ ok: false, status: 0, mime: '', size: '', decodable: false });
  const [iconMask512, setIconMask512] = useState<{ ok: boolean; status: number; mime: string; size: string; decodable: boolean }>({ ok: false, status: 0, mime: '', size: '', decodable: false });

  // TWA Digital Asset Links
  const [assetLinksStatus, setAssetLinksStatus] = useState<number | null>(null);
  const [assetLinksMime, setAssetLinksMime] = useState('');
  const [assetLinksJson, setAssetLinksJson] = useState<any>(null);

  // PWA states
  const [beforeInstallPromptReceived, setBeforeInstallPromptReceived] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [liveProblems, setLiveProblems] = useState<string[]>([]);
  const handleLiveProblems = useCallback((p: string[]) => {
    setLiveProblems((prev) => (prev.length === p.length && prev.every((x, i) => x === p[i]) ? prev : p));
  }, []);

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPromptState(e);
      setBeforeInstallPromptReceived(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    runAllDiagnostics();

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const runAllDiagnostics = async () => {
    setLoading(true);

    // 1. URL & Secure Context
    setCurrentUrl(window.location.href);
    const isSecure = window.isSecureContext && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1');
    setSecureContext(window.isSecureContext);
    setHttpsOk(isSecure);

    // 2. Display mode
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
    setIsStandalone(standalone);

    // 3. DOM Manifest link
    const linkEl = document.querySelector('link[rel="manifest"]') as HTMLLinkElement;
    setManifestDomHref(linkEl ? linkEl.href : 'AUCUNE BALISE MANIFEST DANS LE DOM');

    // 4. Fetch /manifest.json
    try {
      const res = await fetch('/manifest.json');
      setManifestStatus(res.status);
      setManifestMime(res.headers.get('content-type') || '');
      setManifestUrlFinal(res.url);
      const text = await res.text();
      setManifestText(text);

      const isHtml = text.trim().toLowerCase().startsWith('<!doctype') || text.trim().toLowerCase().startsWith('<html');
      if (res.ok && !isHtml) {
        try {
          const parsed = JSON.parse(text);
          setManifestJson(parsed);
        } catch (e) {
          setManifestJson({ error: 'JSON parse error' });
        }
      } else {
        setManifestJson({ error: isHtml ? 'SERVI COMME HTML (SPA FALLBACK)' : `HTTP ${res.status}` });
      }
    } catch (err: any) {
      setManifestStatus(0);
      setManifestMime('Erreur réseau');
      setManifestJson({ error: err.message });
    }

    // 5. Fetch /sw.js
    try {
      const res = await fetch('/sw.js');
      setSwStatus(res.status);
      setSwMime(res.headers.get('content-type') || '');
      setSwUrlFinal(res.url);
    } catch (err: any) {
      setSwStatus(0);
      setSwMime('Erreur réseau');
    }

    // 6. Service Worker status & controller
    if ('serviceWorker' in navigator) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        setSwRegistrationsCount(regs.length);
        if (regs.length > 0) {
          setSwScope(regs[0].scope);
          setSwActive(!!regs[0].active);
        }
        if (navigator.serviceWorker.controller) {
          setSwControllerUrl(navigator.serviceWorker.controller.scriptURL);
        } else {
          setSwControllerUrl(null);
        }
      } catch (e) {
        setSwRegistrationsCount(0);
      }
    }

    // 7. Icons fetch, decode & dimension validation test
    const testIcon = async (path: string, expectedWidth?: number, expectedHeight?: number) => {
      try {
        const res = await fetch(path);
        const ctype = res.headers.get('content-type') || '';
        const isHtml = ctype.includes('html');
        if (!res.ok || isHtml || !ctype.includes('image')) {
          return { ok: false, status: res.status, mime: ctype, size: 'Non image / HTML', decodable: false };
        }
        const blob = await res.blob();
        if (blob.size === 0) {
          return { ok: false, status: res.status, mime: ctype, size: '0 KB (Fichier vide)', decodable: false };
        }

        // Test real decoding with Image bitmap
        const decoded = await new Promise<{ ok: boolean; width: number; height: number }>((resolve) => {
          const img = new window.Image();
          const url = URL.createObjectURL(blob);
          img.onload = () => {
            URL.revokeObjectURL(url);
            resolve({ ok: true, width: img.width, height: img.height });
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve({ ok: false, width: 0, height: 0 });
          };
          img.src = url;
        });

        const dimOk = expectedWidth && expectedHeight ? (decoded.width === expectedWidth && decoded.height === expectedHeight) : true;
        const finalOk = res.ok && decoded.ok && dimOk;

        return {
          ok: finalOk,
          status: res.status,
          mime: ctype,
          size: `${Math.round(blob.size / 1024)} KB (${decoded.width}x${decoded.height})`,
          decodable: decoded.ok
        };
      } catch (e) {
        return { ok: false, status: 0, mime: 'Erreur', size: '0 KB', decodable: false };
      }
    };

    setIcon192(await testIcon('/icons/icon-192.png', 192, 192));
    setIcon512(await testIcon('/icons/icon-512.png', 512, 512));
    setIconMask192(await testIcon('/icons/icon-maskable-192.png', 192, 192));
    setIconMask512(await testIcon('/icons/icon-maskable-512.png', 512, 512));

    // 8. TWA Digital Asset Links test
    try {
      const res = await fetch('/.well-known/assetlinks.json');
      setAssetLinksStatus(res.status);
      setAssetLinksMime(res.headers.get('content-type') || '');
      if (res.ok) {
        const data = await res.json();
        setAssetLinksJson(data);
      } else {
        setAssetLinksJson(null);
      }
    } catch (e: any) {
      setAssetLinksStatus(0);
      setAssetLinksMime('Erreur réseau');
      setAssetLinksJson(null);
    }

    setLoading(false);
  };

  const triggerInstallPrompt = async () => {
    if (deferredPromptState) {
      try {
        deferredPromptState.prompt();
        const choice = await deferredPromptState.userChoice;
        setPromptResult(`Choix utilisateur : ${choice.outcome}`);
        if (choice.outcome === 'accepted') {
          setDeferredPromptState(null);
        }
      } catch (e: any) {
        setPromptResult(`Erreur prompt() : ${e.message}`);
      }
    } else {
      setPromptResult('Aucun événement beforeinstallprompt en mémoire.');
    }
  };

  const copyFullReport = () => {
    const report = `========== AFRISOS PWA DIAGNOSTIC REPORT ==========
URL : ${currentUrl}
HTTPS : ${httpsOk ? 'OUI' : 'NON'} (SecureContext: ${secureContext})
Manifest DOM : ${manifestDomHref}
Manifest Status : ${manifestStatus}
Manifest MIME : ${manifestMime}
Manifest URL : ${manifestUrlFinal}
Manifest Name : ${manifestJson?.name || 'N/A'}
Manifest Short Name : ${manifestJson?.short_name || 'N/A'}
Manifest Start URL : ${manifestJson?.start_url || 'N/A'}
Manifest Scope : ${manifestJson?.scope || 'N/A'}
Manifest Display : ${manifestJson?.display || 'N/A'}

SW Status : ${swStatus}
SW MIME : ${swMime}
SW URL : ${swUrlFinal}
SW Enregistrements : ${swRegistrationsCount}
SW Scope : ${swScope || 'Aucun'}
SW Actif : ${swActive ? 'OUI' : 'NON'}
SW Controller : ${swControllerUrl || 'AUCUN'}

Icon 192 : ${icon192.ok ? 'OK' : 'ERREUR'} (Status ${icon192.status}, ${icon192.mime})
Icon 512 : ${icon512.ok ? 'OK' : 'ERREUR'} (Status ${icon512.status}, ${icon512.mime})
Maskable 192 : ${iconMask192.ok ? 'OK' : 'ERREUR'} (Status ${iconMask192.status}, ${iconMask192.mime})
Maskable 512 : ${iconMask512.ok ? 'OK' : 'ERREUR'} (Status ${iconMask512.status}, ${iconMask512.mime})

beforeinstallprompt reçu : ${beforeInstallPromptReceived ? 'OUI' : 'NON'}
Standalone (installé) : ${isStandalone ? 'OUI' : 'NON'}
Points à regarder (temps réel) : ${liveProblems.length ? liveProblems.join(' | ') : 'aucun'}
===================================================`;

    navigator.clipboard.writeText(report).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    });
  };

  const isManifestValid = manifestStatus === 200 && manifestMime.includes('json') && manifestJson && !manifestJson.error;
  const isSwValid = swStatus === 200 && (swMime.includes('javascript') || (swMime.includes('text') && !swMime.includes('html')));

  return (
    <div className="fixed inset-0 z-50 bg-[#04060B] light:bg-[#FAF7F0] text-[#171513] dark:text-white flex flex-col overflow-hidden font-sans">
      
      {/* Header */}
      <PageHeader
        title="Diagnostic PWA"
        subtitle="Contrôle réel de l'installation, du réseau et du serveur"
        icon={Smartphone}
        onBack={onBack}
        className="!rounded-none !m-0 !mb-0 shrink-0"
        rightAction={
          <button
            onClick={runAllDiagnostics}
            disabled={loading}
            className="relative before:absolute before:-inset-[7px] before:content-[''] h-[30px] px-[10px] py-[4px] rounded-[10px] bg-[var(--card)] hover:bg-[var(--card-hover)] text-[var(--text-primary)] border border-[var(--gold)]/30 text-[11px] leading-[14px] font-bold flex items-center gap-[4px] shrink-0 whitespace-nowrap transition-all cursor-pointer"
          >
            <RefreshCw className={`w-[14px] h-[14px] text-[var(--gold)] shrink-0 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        }
      />

      {/* Content */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 max-w-xl mx-auto w-full pb-28">
        
        {/* Top Control Action Card */}
        <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/30 light:border-[#E5E0D5] space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase font-serif text-[#D4AF37] flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#D4AF37]" />
              <span>Console d'Installation Native</span>
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase ${
              isStandalone ? 'bg-emerald-500/20 text-emerald-400 light:text-emerald-700 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 light:text-amber-700 border border-amber-500/30'
            }`}>
              {isStandalone ? 'Mode Standalone (Installé)' : 'Mode Navigateur Web'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={triggerInstallPrompt}
              disabled={!deferredPromptState}
              className={`py-3 px-3 rounded-xl font-mono font-extrabold text-xs flex items-center justify-center gap-1.5 shadow transition-all ${
                deferredPromptState 
                  ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black hover:brightness-110 active:scale-95' 
                  : 'bg-gray-800 light:bg-gray-200 text-gray-500 light:text-gray-400 cursor-not-allowed'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>{deferredPromptState ? 'INSTALLER AFRISOS' : 'Prompt Indisponible'}</span>
            </button>

            <button
              onClick={copyFullReport}
              className="py-3 px-3 rounded-xl bg-gray-900 light:bg-[#FAF7F0] hover:bg-gray-800 light:hover:bg-[#E5E0D5] text-[#171513] dark:text-white border border-gray-700 light:border-[#E5E0D5] font-mono font-bold text-xs flex items-center justify-center gap-1.5 shadow transition-all active:scale-95"
            >
              <Copy className="w-4 h-4 text-[#D4AF37]" />
              <span>{copied ? 'Rapport Copié !' : 'Copier Rapport'}</span>
            </button>
          </div>

          {promptResult && (
            <div className="p-2.5 rounded-xl bg-black/60 light:bg-black/5 border border-[#D4AF37]/40 text-xs font-mono text-[#D4AF37]">
              {promptResult}
            </div>
          )}
        </div>

        {/* NOTE FINALE EN MOTS SIMPLES (mise à jour en direct) */}
        {!loading && (() => {
          const fixedProblems: string[] = [];
          if (!httpsOk) fixedProblems.push('La connexion n’est pas sécurisée (HTTPS).');
          if (!(manifestStatus === 200 && manifestMime.includes('json') && manifestJson && !manifestJson.error)) fixedProblems.push('Le fichier d’installation (manifeste) est absent ou illisible.');
          if (!(swStatus === 200 && (swMime.includes('javascript') || swMime.includes('text')))) fixedProblems.push('Le service worker (fonctionnement hors-ligne et notifications) est absent.');
          if (!(icon192.ok && icon512.ok && iconMask192.ok && iconMask512.ok)) fixedProblems.push('Une ou plusieurs icônes de l’application sont absentes ou mauvaises.');
          const all = [...fixedProblems, ...liveProblems];
          return (
            <div className={`p-4 rounded-2xl border space-y-1.5 ${all.length === 0 ? 'border-emerald-500/50 bg-emerald-950/20' : 'border-amber-500/50 bg-amber-950/20'}`}>
              <p className="text-sm font-black font-serif text-[#171513] dark:text-white">
                {all.length === 0 ? '✅ Tout est bon sur cet appareil' : `⚠️ ${all.length} point${all.length > 1 ? 's' : ''} à regarder`}
              </p>
              {all.map((x, i) => (<p key={i} className="text-[11px] text-gray-300 light:text-[#57524D]">• {x}</p>))}
              <p className="text-[10px] text-gray-500 italic">Mise à jour automatique. Les détails techniques sont plus bas.</p>
            </div>
          );
        })()}

        {loading ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-10 h-10 border-4 border-[#D4AF37] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-gray-400 light:text-[#57524D] font-mono">Chargement du diagnostic PWA...</p>
          </div>
        ) : (
          <div className="space-y-3 text-xs font-mono">
            
            {/* 1. SECURE CONTEXT & HTTPS */}
            <div className={`p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border space-y-2 ${httpsOk ? 'border-emerald-500/40 bg-emerald-950/10 light:bg-emerald-50' : 'border-red-500/60 bg-red-950/20 light:bg-red-50'}`}>
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-2 text-[#171513] dark:text-white font-serif uppercase tracking-wider text-xs">
                  <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                  <span>HTTPS & Contexte Sécurisé</span>
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] ${httpsOk ? 'bg-emerald-500/20 text-emerald-400 light:text-emerald-700' : 'bg-red-500/20 text-red-400 light:text-red-700'}`}>
                  {httpsOk ? '🟢 OK' : '🔴 ERREUR'}
                </span>
              </div>
              <div className="text-[11px] text-gray-300 light:text-[#57524D] space-y-1 bg-black/50 light:bg-[#FAF7F0] p-2 rounded-xl">
                <p>• URL Actuelle : <strong className="text-[#171513] dark:text-white">{currentUrl}</strong></p>
                <p>• isSecureContext : <strong className={secureContext ? 'text-emerald-400 light:text-emerald-700' : 'text-red-400 light:text-red-700'}>{secureContext ? 'OUI' : 'NON'}</strong></p>
              </div>
            </div>

            {/* 2. MANIFEST DIAGNOSTIC */}
            <div className={`p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border space-y-2 ${isManifestValid ? 'border-emerald-500/40 bg-emerald-950/10 light:bg-emerald-50' : 'border-red-500/60 bg-red-950/20 light:bg-red-50'}`}>
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-2 text-[#171513] dark:text-white font-serif uppercase tracking-wider text-xs">
                  <FileText className="w-4 h-4 text-[#D4AF37]" />
                  <span>Manifest.json (/manifest.json)</span>
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] ${isManifestValid ? 'bg-emerald-500/20 text-emerald-400 light:text-emerald-700' : 'bg-red-500/20 text-red-400 light:text-red-700'}`}>
                  {isManifestValid ? '🟢 OK' : '🔴 ERREUR'}
                </span>
              </div>
              <div className="text-[11px] text-gray-300 light:text-[#57524D] space-y-1 bg-black/50 light:bg-[#FAF7F0] p-2 rounded-xl">
                <p>• HTTP Status : <strong className={manifestStatus === 200 ? 'text-emerald-400 light:text-emerald-700' : 'text-red-400 light:text-red-700'}>{manifestStatus || 'N/A'}</strong></p>
                <p>• Content-Type (MIME) : <strong className={manifestMime.includes('json') ? 'text-emerald-400 light:text-emerald-700' : 'text-red-400 light:text-red-700'}>{manifestMime || 'N/A'}</strong></p>
                <p>• URL Finale : <strong className="text-gray-200 light:text-[#171513]">{manifestUrlFinal}</strong></p>
                {manifestJson && !manifestJson.error ? (
                  <div className="mt-2 pt-2 border-t border-gray-800 light:border-[#E5E0D5] space-y-0.5 text-[10px]">
                    <p>• name : <span className="text-[#D4AF37] font-bold">{manifestJson.name}</span></p>
                    <p>• short_name : <span className="text-[#D4AF37] font-bold">{manifestJson.short_name}</span></p>
                    <p>• start_url : <span className="text-[#171513] dark:text-white">{manifestJson.start_url}</span></p>
                    <p>• scope : <span className="text-[#171513] dark:text-white">{manifestJson.scope}</span></p>
                    <p>• display : <span className="text-[#171513] dark:text-white">{manifestJson.display}</span></p>
                    <p>• background_color : <span className="text-[#171513] dark:text-white">{manifestJson.background_color}</span></p>
                    <p>• theme_color : <span className="text-[#171513] dark:text-white">{manifestJson.theme_color}</span></p>
                    <p>• Nombre d'icônes : <span className="text-emerald-400 light:text-emerald-700 font-bold">{manifestJson.icons?.length || 0}</span></p>
                  </div>
                ) : (
                  <p className="text-red-400 font-bold mt-1">⚠️ Erreur manifest JSON : {manifestJson?.error || manifestText.substring(0, 80)}</p>
                )}
              </div>
            </div>

            {/* 3. SERVICE WORKER DIAGNOSTIC */}
            {swSub.visible && (
              <div className={`p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border space-y-2 ${isSwValid ? 'border-emerald-500/40 bg-emerald-950/10 light:bg-emerald-50' : 'border-red-500/60 bg-red-950/20 light:bg-red-50'} ${!swSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
                {!swSub.active && (
                  <div className="p-2 mb-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0 text-amber-500" />
                    <span>Le diagnostic Service Worker est suspendu.</span>
                  </div>
                )}
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-2 text-[#171513] dark:text-white font-serif uppercase tracking-wider text-xs">
                  <Cpu className="w-4 h-4 text-[#D4AF37]" />
                  <span>Service Worker (/sw.js)</span>
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] ${isSwValid ? 'bg-emerald-500/20 text-emerald-400 light:text-emerald-700' : 'bg-red-500/20 text-red-400 light:text-red-700'}`}>
                  {isSwValid ? '🟢 OK' : '🔴 ERREUR'}
                </span>
              </div>
              <div className="text-[11px] text-gray-300 light:text-[#57524D] space-y-1 bg-black/50 light:bg-[#FAF7F0] p-2 rounded-xl">
                <p>• HTTP Status : <strong className={swStatus === 200 ? 'text-emerald-400 light:text-emerald-700' : 'text-red-400 light:text-red-700'}>{swStatus || 'N/A'}</strong></p>
                <p>• Content-Type (MIME) : <strong className={swMime.includes('javascript') ? 'text-emerald-400 light:text-emerald-700' : 'text-red-400 light:text-red-700'}>{swMime || 'N/A'}</strong></p>
                <p>• URL Finale : <strong className="text-gray-200 light:text-[#171513]">{swUrlFinal}</strong></p>
                <p>• Enregistré : <strong className={swRegistrationsCount > 0 ? 'text-emerald-400 light:text-emerald-700' : 'text-red-400 light:text-red-700'}>{swRegistrationsCount > 0 ? `OUI (${swRegistrationsCount})` : 'NON'}</strong></p>
                <p>• Scope : <strong className="text-[#171513] dark:text-white">{swScope || 'Aucun'}</strong></p>
                <p>• Actif : <strong className={swActive ? 'text-emerald-400 light:text-emerald-700' : 'text-amber-400 light:text-amber-700'}>{swActive ? 'OUI' : 'NON'}</strong></p>
                <p>• Controller : <strong className={swControllerUrl ? 'text-emerald-400 light:text-emerald-700' : 'text-red-400 light:text-red-700'}>{swControllerUrl ? swControllerUrl : '🔴 AUCUN (Page non contrôlée)'}</strong></p>
              </div>
            </div>
            )}

            {/* 4. ICONS DIAGNOSTIC */}
            {cacheSub.visible && (
              <div className={`p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border space-y-2 ${(icon192.ok && icon512.ok && iconMask192.ok && iconMask512.ok) ? 'border-emerald-500/40 bg-emerald-950/10 light:bg-emerald-50' : 'border-red-500/60 bg-red-950/20 light:bg-red-50'} ${!cacheSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
                {!cacheSub.active && (
                  <div className="p-2 mb-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0 text-amber-500" />
                    <span>Le diagnostic de cache et icônes est suspendu.</span>
                  </div>
                )}
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-2 text-[#171513] dark:text-white font-serif uppercase tracking-wider text-xs">
                  <Image className="w-4 h-4 text-[#D4AF37]" />
                  <span>Icônes PWA (Fetch Réel)</span>
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] ${(icon192.ok && icon512.ok && iconMask192.ok && iconMask512.ok) ? 'bg-emerald-500/20 text-emerald-400 light:text-emerald-700' : 'bg-red-500/20 text-red-400 light:text-red-700'}`}>
                  {(icon192.ok && icon512.ok && iconMask192.ok && iconMask512.ok) ? '🟢 OK' : '🔴 ERREUR'}
                </span>
              </div>
              <div className="text-[11px] text-gray-300 light:text-[#57524D] space-y-1.5 bg-black/50 light:bg-[#FAF7F0] p-2 rounded-xl">
                <div className="flex items-center justify-between py-1 border-b border-gray-800 light:border-[#E5E0D5]">
                  <span>/icons/icon-192.png</span>
                  <span className={icon192.ok ? 'text-emerald-400 light:text-emerald-700 font-bold' : 'text-red-400 light:text-red-700 font-bold'}>{icon192.ok ? `OK (${icon192.size})` : `Erreur (${icon192.status})`}</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-gray-800 light:border-[#E5E0D5]">
                  <span>/icons/icon-512.png</span>
                  <span className={icon512.ok ? 'text-emerald-400 light:text-emerald-700 font-bold' : 'text-red-400 light:text-red-700 font-bold'}>{icon512.ok ? `OK (${icon512.size})` : `Erreur (${icon512.status})`}</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-gray-800 light:border-[#E5E0D5]">
                  <span>/icons/icon-maskable-192.png</span>
                  <span className={iconMask192.ok ? 'text-emerald-400 light:text-emerald-700 font-bold' : 'text-red-400 light:text-red-700 font-bold'}>{iconMask192.ok ? `OK (${iconMask192.size})` : `Erreur (${iconMask192.status})`}</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span>/icons/icon-maskable-512.png</span>
                  <span className={iconMask512.ok ? 'text-emerald-400 light:text-emerald-700 font-bold' : 'text-red-400 light:text-red-700 font-bold'}>{iconMask512.ok ? `OK (${iconMask512.size})` : `Erreur (${iconMask512.status})`}</span>
                </div>
              </div>
            </div>
            )}

            {/* 5. TWA DIGITAL ASSET LINKS DIAGNOSTIC */}
            <div className={`p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border space-y-2 ${assetLinksStatus === 200 ? 'border-emerald-500/40 bg-emerald-950/10 light:bg-emerald-50' : 'border-amber-500/40 bg-amber-950/10 light:bg-amber-50'}`}>
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-2 text-[#171513] dark:text-white font-serif uppercase tracking-wider text-xs">
                  <Globe className="w-4 h-4 text-[#D4AF37]" />
                  <span>Digital Asset Links TWA (/.well-known/assetlinks.json)</span>
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] ${assetLinksStatus === 200 ? 'bg-emerald-500/20 text-emerald-400 light:text-emerald-700' : 'bg-amber-500/20 text-amber-400 light:text-amber-700'}`}>
                  {assetLinksStatus === 200 ? '🟢 ACCESSIBLE' : '🟠 NON TROUVÉ'}
                </span>
              </div>
              <div className="text-[11px] text-gray-300 light:text-[#57524D] space-y-1 bg-black/50 light:bg-[#FAF7F0] p-2 rounded-xl">
                <p>• HTTP Status : <strong className={assetLinksStatus === 200 ? 'text-emerald-400 light:text-emerald-700' : 'text-amber-400 light:text-amber-700'}>{assetLinksStatus || 'N/A'}</strong></p>
                <p>• Content-Type : <strong className={assetLinksMime.includes('json') ? 'text-emerald-400 light:text-emerald-700' : 'text-amber-400 light:text-amber-700'}>{assetLinksMime || 'N/A'}</strong></p>
                {assetLinksJson && Array.isArray(assetLinksJson) && assetLinksJson.length > 0 ? (
                  <div className="mt-1 pt-1 border-t border-gray-800 light:border-[#E5E0D5] space-y-0.5 text-[10px]">
                    <p>• Target Package : <span className="text-[#D4AF37] font-bold">{assetLinksJson[0]?.target?.package_name}</span></p>
                    <p>• Relation : <span className="text-[#171513] dark:text-white">{assetLinksJson[0]?.relation?.join(', ')}</span></p>
                    <p>• SHA-256 Fingerprint : <span className="text-amber-400 font-bold truncate block">{assetLinksJson[0]?.target?.sha256_cert_fingerprints?.[0]}</span></p>
                    <p className="text-[9px] text-gray-400 light:text-[#6B6661] italic">Structure TWA prête pour intégration du certificat Android réel.</p>
                  </div>
                ) : (
                  <p className="text-amber-400 text-[10px]">Structure assetlinks.json absente ou mal formatée.</p>
                )}
              </div>
            </div>

            {/* 6. CHROME PROMPT & STANDALONE */}
            <div className={`p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border space-y-2 ${beforeInstallPromptReceived ? 'border-emerald-500/40 bg-emerald-950/10 light:bg-emerald-50' : 'border-amber-500/40 bg-amber-950/10 light:bg-amber-50'}`}>
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-2 text-[#171513] dark:text-white font-serif uppercase tracking-wider text-xs">
                  <Smartphone className="w-4 h-4 text-[#D4AF37]" />
                  <span>Événement Chrome beforeinstallprompt</span>
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] ${beforeInstallPromptReceived ? 'bg-emerald-500/20 text-emerald-400 light:text-emerald-700' : 'bg-amber-500/20 text-amber-400 light:text-amber-700'}`}>
                  {beforeInstallPromptReceived ? '🟢 REÇU' : '🟠 NON REÇU'}
                </span>
              </div>
              <div className="text-[11px] text-gray-300 light:text-[#57524D] space-y-1 bg-black/50 light:bg-[#FAF7F0] p-2 rounded-xl">
                <p>• État beforeinstallprompt : <strong className={beforeInstallPromptReceived ? 'text-emerald-400 light:text-emerald-700' : 'text-amber-400 light:text-amber-700'}>{beforeInstallPromptReceived ? 'REÇU (Chrome autorise l\'installation)' : 'NON REÇU (Chrome n\'a pas émis l\'événement)'}</strong></p>
                <p className="text-[10px] text-gray-400 light:text-[#6B6661] mt-1">Note : Si l'application est déjà installée ou ouverte dans certains conteneurs tiers, Chrome ne déclenche pas cet événement.</p>
              </div>
            </div>

            <PwaLiveChecks onProblems={handleLiveProblems} />

          </div>
        )}

        <div className="text-center pt-4 pb-8 text-[11px] text-gray-500 light:text-[#8C867E] font-mono">
          AfriSOS Diagnostic PWA • Mobile-First Diagnostic Suite
        </div>

      </main>

    </div>
  );
};
