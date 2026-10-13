import React, { useEffect, useState, useRef } from 'react';

export interface SplashScreenProps {
  progress?: number;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ progress: externalProgress }) => {
  const [internalProgress, setInternalProgress] = useState(0);

  useEffect(() => {
    if (externalProgress !== undefined) return;
    const interval = setInterval(() => {
      setInternalProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          return 100;
        }
        return prev + 0.6; // Vitesse de conduite fluide, naturelle et non pressée (~8 secondes)
      });
    }, 50);
    return () => clearInterval(interval);
  }, [externalProgress]);

  const progress = externalProgress !== undefined ? externalProgress : internalProgress;

  // Progression de la position de la voiture le long de la route en perspective (0% -> 100%)
  const carDriveProgress = Math.min(100, Math.max(0, progress));

  // --- ÉTAT ET SYNTHÈSE AUDIO DE LA SIRÈNE D'URGENCES "WIO WIO WIO" (WEB AUDIO API) ---
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isAudioActive, setIsAudioActive] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const subOscillatorRef = useRef<OscillatorNode | null>(null);
  const thirdOscillatorRef = useRef<OscillatorNode | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const pannerNodeRef = useRef<StereoPannerNode | null>(null);
  const sirenTimerRef = useRef<number | null>(null);

  // Initialisation et modulation "WIO WIO WIO WIO -> PI PAN PI PAN -> WIOHH" de la sirène d'ambulance
  useEffect(() => {
    if (progress >= 100 || isAudioMuted) {
      if (gainNodeRef.current && audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        try {
          gainNodeRef.current.gain.setTargetAtTime(0, audioCtxRef.current.currentTime, 0.15);
        } catch (_) {}
      }
      return;
    }

    const startSiren = async () => {
      try {
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          audioCtxRef.current = new AudioContextClass();
        }

        if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
          await audioCtxRef.current.resume().catch(() => {});
        }

        if (!oscillatorRef.current && audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
          const ctx = audioCtxRef.current;
          const now = ctx.currentTime;
          
          // Nœud de Gain Principal avec fondu d'entrée naturel et progressif (effet d'approche)
          const gain = ctx.createGain();
          const normPos = Math.min(1, Math.max(0, progress / 100));
          const targetVol = Math.max(0.005, 0.024 + 0.046 * Math.sin(normPos * Math.PI));
          
          // Entrée très douce (0.0001 -> targetVol en 0.75 seconde) pour éviter le clic numérique
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(Math.max(0.001, targetVol), now + 0.75);
          gainNodeRef.current = gain;

          // Filtre acoustique passe-bas résonant dynamique (simulation de propagation atmosphérique)
          // Le son débute plus chaud et assourdi à l'entrée puis s'éclaircit en se rapprochant
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          const initFilterFreq = 850 + normPos * 800; // 850 Hz au départ -> 1650 Hz au centre
          filter.frequency.setValueAtTime(initFilterFreq, now);
          filter.Q.setValueAtTime(1.8, now);
          filterNodeRef.current = filter;

          // Panoramique Stéréo (Effet Doppler de déplacement)
          let panner: StereoPannerNode | null = null;
          if (ctx.createStereoPanner) {
            panner = ctx.createStereoPanner();
            pannerNodeRef.current = panner;
            const initPan = -0.85 + normPos * 1.7;
            panner.pan.setValueAtTime(initPan, now);
          }

          // Oscillateur Principal (Sawtooth - Timbre fondamental du pavillon de sirène)
          const osc1 = ctx.createOscillator();
          osc1.type = 'sawtooth';
          osc1.frequency.setValueAtTime(420, now);
          oscillatorRef.current = osc1;

          // Oscillateur Secondaire (Triangle - Harmonique grave & corps acoustique)
          const osc2 = ctx.createOscillator();
          osc2.type = 'triangle';
          osc2.frequency.setValueAtTime(210, now);
          subOscillatorRef.current = osc2;

          // Oscillateur Tertiaire (Sine - Harmonique supérieure douce pour enrichir le timbre naturel)
          const osc3 = ctx.createOscillator();
          osc3.type = 'sine';
          osc3.frequency.setValueAtTime(840, now);
          thirdOscillatorRef.current = osc3;

          const subGain = ctx.createGain();
          subGain.gain.setValueAtTime(0.28, now);

          const thirdGain = ctx.createGain();
          thirdGain.gain.setValueAtTime(0.12, now);

          // Connexion de la chaîne audio acoustique
          osc1.connect(filter);
          osc2.connect(subGain);
          subGain.connect(filter);
          osc3.connect(thirdGain);
          thirdGain.connect(filter);

          if (panner) {
            filter.connect(panner);
            panner.connect(gain);
          } else {
            filter.connect(gain);
          }
          gain.connect(ctx.destination);

          osc1.start(now);
          osc2.start(now);
          osc3.start(now);
          setIsAudioActive(true);
        }

        // SÉQUENCE SIRÈNE NATURELLE SYNCHRONISÉE :
        // 1. "Wio Wio Wio Wio" (4 sweeps fluides)
        // 2. "Pi Pan Pi Pan" (Double ton d'urgence avec micro-glide réaliste)
        // 3. "Wiohh" (Glissando traînant d'extinction)
        const playSirenSequence = () => {
          if (!oscillatorRef.current || !audioCtxRef.current || audioCtxRef.current.state === 'closed') return;
          const ctx = audioCtxRef.current;
          const now = ctx.currentTime;
          
          const osc1 = oscillatorRef.current;
          const osc2 = subOscillatorRef.current;
          const osc3 = thirdOscillatorRef.current;

          try {
            osc1.frequency.cancelScheduledValues(now);
            if (osc2) osc2.frequency.cancelScheduledValues(now);
            if (osc3) osc3.frequency.cancelScheduledValues(now);

            const applyFreq = (f: number, t: number, mode: 'set' | 'exp' | 'lin' = 'exp') => {
              try {
                const targetF = Math.max(20, f);
                if (mode === 'exp') {
                  osc1.frequency.exponentialRampToValueAtTime(targetF, t);
                  if (osc2) osc2.frequency.exponentialRampToValueAtTime(targetF / 2, t);
                  if (osc3) osc3.frequency.exponentialRampToValueAtTime(targetF * 2, t);
                } else if (mode === 'lin') {
                  osc1.frequency.linearRampToValueAtTime(targetF, t);
                  if (osc2) osc2.frequency.linearRampToValueAtTime(targetF / 2, t);
                  if (osc3) osc3.frequency.linearRampToValueAtTime(targetF * 2, t);
                } else {
                  // Ramp court de 20ms pour éviter tout 'clic' lors des sauts de note
                  osc1.frequency.setTargetAtTime(targetF, t, 0.015);
                  if (osc2) osc2.frequency.setTargetAtTime(targetF / 2, t, 0.015);
                  if (osc3) osc3.frequency.setTargetAtTime(targetF * 2, t, 0.015);
                }
              } catch (_) {}
            };

            // Phase 1 : "Wio Wio Wio Wio" (4 balayages souples 420 Hz -> 670 Hz -> 420 Hz)
            const wioStarts = [0, 0.34, 0.68, 1.02];
            wioStarts.forEach(start => {
              applyFreq(420, now + start, 'set');
              applyFreq(670, now + start + 0.16, 'exp');
              applyFreq(420, now + start + 0.32, 'exp');
            });

            // Phase 2 : "Pi Pan Pi Pan" (Micro-transitions souples : Pi=784Hz, Pan=587Hz)
            applyFreq(784, now + 1.45, 'set'); // Pi 1
            applyFreq(587, now + 1.73, 'set'); // Pan 1
            applyFreq(784, now + 2.01, 'set'); // Pi 2
            applyFreq(587, now + 2.29, 'set'); // Pan 2

            // Phase 3 : "Wiohh" (Glissando traînant descendant d'ambiance)
            applyFreq(740, now + 2.68, 'set');
            applyFreq(820, now + 2.82, 'exp');
            applyFreq(310, now + 3.80, 'exp');
          } catch (_) {}
        };

        playSirenSequence();

        if (sirenTimerRef.current) clearInterval(sirenTimerRef.current);
        sirenTimerRef.current = window.setInterval(playSirenSequence, 3850);

      } catch (err) {
        console.warn("Autoplay policy statement:", err);
      }
    };

    startSiren();

    return () => {
      if (sirenTimerRef.current) {
        clearInterval(sirenTimerRef.current);
        sirenTimerRef.current = null;
      }
    };
  }, [isAudioMuted, progress >= 100]);

  // Synchronisation continue du volume, du filtre atmosphérique et du panoramique
  useEffect(() => {
    if (!audioCtxRef.current || !gainNodeRef.current || isAudioMuted || audioCtxRef.current.state === 'closed') return;

    const ctx = audioCtxRef.current;
    const now = ctx.currentTime;
    
    // Position normalisée (0 à 1)
    const normPos = Math.min(1, Math.max(0, progress / 100));
    
    // Panning Stéréo de -0.85 (gauche) à +0.85 (droite)
    if (pannerNodeRef.current) {
      const panVal = -0.85 + normPos * 1.7;
      pannerNodeRef.current.pan.setTargetAtTime(panVal, now, 0.05);
    }

    // Filtre acoustique passe-bas réactif (effet d'éloignement / rapprochement atmosphérique)
    if (filterNodeRef.current) {
      const freqVal = 850 + 800 * Math.sin(normPos * Math.PI); // Plus assourdi au loin (850Hz), clair au centre (1650Hz)
      filterNodeRef.current.frequency.setTargetAtTime(freqVal, now, 0.08);
    }

    // Volume continu très naturel (base 0.024, max 0.070 au centre)
    const volumeGain = 0.024 + 0.046 * Math.sin(normPos * Math.PI);
    gainNodeRef.current.gain.setTargetAtTime(volumeGain, now, 0.08);
  }, [progress, isAudioMuted]);

  // Nettoyage au démontage
  useEffect(() => {
    return () => {
      if (sirenTimerRef.current) {
        clearInterval(sirenTimerRef.current);
        sirenTimerRef.current = null;
      }
      if (oscillatorRef.current) {
        try {
          oscillatorRef.current.stop();
          oscillatorRef.current.disconnect();
        } catch (_) {}
        oscillatorRef.current = null;
      }
      if (subOscillatorRef.current) {
        try {
          subOscillatorRef.current.stop();
          subOscillatorRef.current.disconnect();
        } catch (_) {}
        subOscillatorRef.current = null;
      }
      if (thirdOscillatorRef.current) {
        try {
          thirdOscillatorRef.current.stop();
          thirdOscillatorRef.current.disconnect();
        } catch (_) {}
        thirdOscillatorRef.current = null;
      }
      if (gainNodeRef.current) {
        try { gainNodeRef.current.disconnect(); } catch (_) {}
        gainNodeRef.current = null;
      }
      if (filterNodeRef.current) {
        try { filterNodeRef.current.disconnect(); } catch (_) {}
        filterNodeRef.current = null;
      }
      if (pannerNodeRef.current) {
        try { pannerNodeRef.current.disconnect(); } catch (_) {}
        pannerNodeRef.current = null;
      }
      if (audioCtxRef.current) {
        const ctx = audioCtxRef.current;
        audioCtxRef.current = null;
        if (ctx.state !== 'closed') {
          ctx.close().catch(() => {});
        }
      }
    };
  }, []);

  // Déverrouillage de l'AudioContext sur geste utilisateur
  const handleUserGesture = () => {
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
      setIsAudioActive(true);
    }
  };

  return (
    <div 
      onClick={handleUserGesture}
      className="relative w-full h-screen overflow-hidden bg-slate-950 text-white font-sans select-none perspective-1000 cursor-pointer"
    >
      
      {/* --- STYLES 3D HAUTE DÉFINITION & KEYFRAMES DE CONDUITE --- */}
      <style>{`
        /* Défilement hyper-fluide des lignes discontinues de la route */
        @keyframes roadDashedLinesMove {
          0% { background-position: 0px 0px; }
          100% { background-position: 0px 160px; }
        }

        /* Effet de vitesse Asphalte 3D en perspective */
        @keyframes perspectiveRoadScroll {
          0% { transform: translateY(0px) rotateX(72deg); }
          100% { transform: translateY(120px) rotateX(72deg); }
        }

        /* Micro-suspension réaliste du véhicule d'urgence 3D */
        @keyframes vehicle3DSuspension {
          0%, 100% { transform: translateY(0px) rotateZ(0deg) scale(1); }
          25% { transform: translateY(-1.8px) rotateZ(-0.4deg) scale(1.002); }
          50% { transform: translateY(0.8px) rotateZ(0.3deg) scale(0.999); }
          75% { transform: translateY(-1.2px) rotateZ(-0.2deg) scale(1.001); }
        }

        /* Rotation rapide 3D des jantes métalliques */
        @keyframes alloy3DWheelSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        /* Stroboscope Gyrophare Rouge Secours */
        @keyframes sirenRedStrobe {
          0%, 100% { opacity: 0.15; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1.25); }
        }

        /* Stroboscope Gyrophare Bleu Police/SAMU */
        @keyframes sirenBlueStrobe {
          0%, 100% { opacity: 0.95; transform: scale(1.2); }
          50% { opacity: 0.1; transform: scale(0.8); }
        }

        /* Faisceau volumétrique Phares Xenon Avant */
        @keyframes xenonHeadlightBeam {
          0%, 100% { opacity: 0.92; filter: drop-shadow(0 0 15px rgba(254, 240, 138, 0.8)); }
          50% { opacity: 0.82; filter: drop-shadow(0 0 10px rgba(254, 240, 138, 0.5)); }
        }

        /* Particules de fumée d'échappement */
        @keyframes exhaustSmokeDrift {
          0% { opacity: 0.7; transform: translate(0, 0) scale(0.5); }
          100% { opacity: 0; transform: translate(-35px, -20px) scale(2.2); }
        }
      `}</style>

      {/* 1. FOND DÉCOR RÉALISTE (splash-bg.jpg en haute définition) */}
      <div 
        className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat transition-transform duration-700 scale-105"
        style={{ backgroundImage: "url('/splash-bg.jpg')" }}
      >
        {/* Dégradé atmosphérique crépusculaire pour la profondeur de champ */}
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-transparent to-slate-950/90"></div>
      </div>

      {/* 2. CHAUSSÉE EN PERSPECTIVE 3D AVEC ROUTE VIDE EN FACE ET TRAITS ENTRECOUPÉS */}
      <div className="absolute bottom-0 inset-x-0 h-[45%] z-10 overflow-hidden pointer-events-none flex justify-center items-end">
        
        {/* Plan de la route inclinée en 3D (Perspective d'asphalte) */}
        <div 
          className="relative w-[180%] h-[200%] origin-bottom bg-[#121620] border-x-4 border-amber-500/40 shadow-[0_-20px_50px_rgba(0,0,0,0.9)]"
          style={{
            transform: 'perspective(600px) rotateX(72deg) translateY(20%)',
            backgroundImage: `
              linear-gradient(to bottom, transparent 90%, rgba(0,0,0,0.8) 100%),
              radial-gradient(circle, rgba(255,255,255,0.03) 1px, transparent 1px)
            `,
            backgroundSize: '100% 100%, 20px 20px',
          }}
        >
          {/* LIGNES DISCONTINUES DE MARQUAGE AU SOL (TRAITS ENTRECOUPÉS EN DÉFILEMENT CONTINU) */}
          <div 
            className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-4 opacity-90"
            style={{
              backgroundImage: 'linear-gradient(to bottom, #fbbf24 0%, #fbbf24 45%, transparent 45%, transparent 100%)',
              backgroundSize: '100% 90px',
              animation: 'roadDashedLinesMove 0.35s linear infinite',
              boxShadow: '0 0 15px rgba(251,191,36,0.6)',
            }}
          ></div>

          {/* Lignes latérales continues de sécurité */}
          <div className="absolute top-0 bottom-0 left-[15%] w-2 bg-slate-200/40"></div>
          <div className="absolute top-0 bottom-0 right-[15%] w-2 bg-slate-200/40"></div>

          {/* Reflexion lumineuse de la route mouillée */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-transparent to-transparent"></div>
        </div>

        {/* Halo de perspective montrant LA ROUTE VIDE EN FACE vers l'horizon */}
        <div className="absolute top-2 inset-x-0 h-16 bg-gradient-to-b from-slate-950 via-slate-950/80 to-transparent z-20 text-center">
          <span className="text-[10px] font-mono tracking-widest text-amber-300/60 uppercase">
            — Voie Prioritaire Dégagée —
          </span>
        </div>
      </div>

      {/* --- L'AMBULANCE 3D PHOTORÉALISTE ROULANT SUR LA 2ÈMÈ VOIE --- */}
      {/* Positionnée parfaitement sur l'asphalte de la voie centrale (bottom: 22%) */}
      <div 
        className="absolute z-20 flex items-end transition-all duration-[100ms] ease-linear pointer-events-none"
        style={{ 
          bottom: '22%', // <-- Poussée sur la deuxième voie d'asphalte (pas sur le bord/gazon)
          left: `${-22 + (progress * 1.18)}%`, // Glissement fluide le long de l'écran
          filter: 'drop-shadow(0 20px 25px rgba(0,0,0,0.85))',
        }}
      >
        {/* OMBRE PORTÉE SUR L'ASPHALTE AU SOUS LE CHÂSSIS ET LES ROUES */}
        <div className="absolute -bottom-3 left-6 right-8 h-8 bg-black/90 blur-lg rounded-full transform scale-y-50 origin-bottom z-0 pointer-events-none"></div>

        {/* FAISCEAU VOLUMÉTRIQUE DES PHARES XENON AVANT SUR LA CHAUSSÉE */}
        <div className="absolute right-[-280px] sm:right-[-340px] bottom-[12px] w-[300px] sm:w-[380px] h-[55px] sm:h-[65px] bg-gradient-to-r from-yellow-100/95 via-yellow-200/40 to-transparent blur-md origin-left z-0 pointer-events-none transform -rotate-1 animate-[xenonHeadlightBeam_2s_infinite]">
          {/* Halos lumineux intérieurs */}
          <div className="absolute top-1/4 left-0 w-1/2 h-1/2 bg-white/80 blur-sm rounded-full"></div>
        </div>

        {/* FUMÉE D'ÉCHAPPEMENT DYNAMIQUE À L'ARRIÈRE */}
        <div className="absolute left-2 bottom-4 z-0 pointer-events-none">
          <div className="w-4 h-4 rounded-full bg-slate-400/40 blur-sm animate-[exhaustSmokeDrift_1.2s_infinite_0s]"></div>
          <div className="w-5 h-5 rounded-full bg-slate-400/30 blur-sm animate-[exhaustSmokeDrift_1.2s_infinite_0.4s]"></div>
        </div>

        {/* CONTENEUR DU VÉHICULE EN SUSPENSION DYNAMIQUE */}
        <div className="relative w-[300px] sm:w-[380px] md:w-[440px] h-[135px] sm:h-[170px] md:h-[195px] z-10 animate-[vehicle3DSuspension_2.5s_easeInOut_infinite]">
          
          {/* GYROPHARES & STROBOSCOPES AVEC PROJECTION LUMINEUSE */}
          <div className="absolute top-[2px] sm:top-[4px] left-[32%] w-16 sm:w-20 h-4 z-30 flex items-center justify-between">
            {/* Flash Bleu Police / SAMU */}
            <div className="relative w-7 h-3 rounded-t-md bg-blue-500 shadow-[0_0_20px_#3b82f6] animate-[sirenBlueStrobe_0.25s_infinite]">
              <div className="absolute inset-0 rounded-t-md bg-blue-400 blur-[2px]"></div>
            </div>
            {/* Flash Rouge Secours */}
            <div className="relative w-7 h-3 rounded-t-md bg-red-600 shadow-[0_0_20px_#ef4444] animate-[sirenRedStrobe_0.3s_infinite]">
              <div className="absolute inset-0 rounded-t-md bg-red-500 blur-[2px]"></div>
            </div>
          </div>

          {/* RENDU VECTORIEL 3D PHOTORÉALISTE DU VÉHICULE D'INTERVENTION */}
          <svg viewBox="0 0 500 220" className="w-full h-full filter drop-shadow-[0_12px_20px_rgba(0,0,0,0.7)]">
            <defs>
              {/* Dégradé Métallique Carrosserie Blanc/Argent */}
              <linearGradient id="bodyMetalGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="35%" stopColor="#f1f5f9" />
                <stop offset="70%" stopColor="#e2e8f0" />
                <stop offset="100%" stopColor="#94a3b8" />
              </linearGradient>

              {/* Dégradé Réfléchissant Vitres Teintées */}
              <linearGradient id="glassReflection" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#0f172a" />
                <stop offset="40%" stopColor="#1e293b" />
                <stop offset="60%" stopColor="#334155" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>

              {/* Dégradé Métallique Bas de Caisse / Bumper */}
              <linearGradient id="bumperMetal" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#475569" />
                <stop offset="50%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>

              {/* Dégradé Rouge Réfléchissant URGENCES */}
              <linearGradient id="emergencyRed" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#b91c1c" />
                <stop offset="50%" stopColor="#ef4444" />
                <stop offset="100%" stopColor="#dc2626" />
              </linearGradient>

              {/* Motif Chevrons Jaune/Rouge de Haute Visibilité */}
              <pattern id="chevronsPattern" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M0 20 L10 0 L20 20 L10 20 Z" fill="#facc15" />
                <path d="M10 0 L20 0 L10 20 L0 20 Z" fill="#dc2626" />
              </pattern>
            </defs>

            {/* CHÂSSIS PRINCIPAL & CELLULE SANITAIRE RECTANGULAIRE */}
            {/* Box Médical Arrière */}
            <rect x="25" y="42" width="280" height="138" rx="8" fill="url(#bodyMetalGrad)" stroke="#cbd5e1" strokeWidth="1.5" />
            <path d="M25 42 L305 42 L305 52 L25 52 Z" fill="#e2e8f0" />

            {/* Cabine Avant Profilé (Ligne Aérodynamique) */}
            <path d="M305,52 L365,52 C385,52 405,65 425,100 L475,108 C488,108 495,118 495,135 L495,180 L305,180 Z" fill="url(#bodyMetalGrad)" stroke="#cbd5e1" strokeWidth="1.5" />

            {/* Toit & Capot Réflexions de Lumière */}
            <path d="M365,54 L420,100 L470,108" fill="none" stroke="#ffffff" strokeWidth="3" opacity="0.8" />

            {/* BANDE ROUGE RÉFLÉCHISSANTE SAMU DE CÔTÉ */}
            <path d="M25,115 L492,115 L490,135 L25,135 Z" fill="url(#emergencyRed)" />

            {/* CHEVRONS DE SÉCURITÉ ARRIÈRE ET AVANT */}
            <rect x="25" y="145" width="40" height="30" fill="url(#chevronsPattern)" opacity="0.9" />
            <path d="M460,135 L490,135 L488,160 L458,160 Z" fill="url(#chevronsPattern)" opacity="0.9" />

            {/* PARABRISE ET VITRES SIDERATION CABINE */}
            {/* Pare-brise avant incliné */}
            <path d="M422,65 L375,65 L415,102 L455,102 Z" fill="url(#glassReflection)" stroke="#475569" strokeWidth="1.5" />
            {/* Reflet diagonal sur le pare-brise */}
            <path d="M410,68 L385,68 L420,100 L435,100 Z" fill="#ffffff" opacity="0.25" />

            {/* Vitre latérale passager */}
            <path d="M325,65 L368,65 L368,102 L325,102 Z" fill="url(#glassReflection)" stroke="#475569" strokeWidth="1.5" />
            <path d="M330,68 L345,68 L345,98 L330,98 Z" fill="#ffffff" opacity="0.2" />

            {/* MARQUAGES DE SECOURISME RÉALISTES */}
            {/* Étoile de la Vie / Croix Médicale sur le Box */}
            <g transform="translate(100, 68) scale(0.75)">
              <rect x="18" y="0" width="14" height="50" fill="#2563eb" rx="2" />
              <rect x="0" y="18" width="50" height="14" fill="#2563eb" rx="2" />
              <circle cx="25" cy="25" r="7" fill="#ffffff" />
              <path d="M23 15 L27 15 L27 35 L23 35 Z" fill="#2563eb" />
            </g>

            {/* Typographie Professionnelle SAMU 15 / URGENCES */}
            <text x="145" y="90" fontFamily="sans-serif" fontWeight="900" fontSize="22" fill="#1e293b" letterSpacing="1">SAMU 15</text>
            <text x="145" y="108" fontFamily="sans-serif" fontWeight="700" fontSize="11" fill="#dc2626" letterSpacing="2">URGENCES MEDICALES</text>
            <text x="325" y="129" fontFamily="sans-serif" fontWeight="900" fontSize="13" fill="#ffffff" letterSpacing="1">AMBULANCE</text>

            {/* PANNEAUX DE PORTES, POIGNÉES ET DÉTAILS DE CARROSSERIE */}
            {/* Ligne de séparation de porte médicale arrière */}
            <line x1="165" y1="42" x2="165" y2="175" stroke="#94a3b8" strokeWidth="1.5" />
            <line x1="280" y1="42" x2="280" y2="175" stroke="#94a3b8" strokeWidth="1.5" />
            {/* Poignées de porte chromées */}
            <rect x="155" y="105" width="6" height="14" rx="2" fill="#475569" stroke="#94a3b8" />
            <rect x="285" y="105" width="6" height="14" rx="2" fill="#475569" stroke="#94a3b8" />

            {/* RÉTROVISEUR EXTÉRIEUR AERODYNAMIQUE */}
            <path d="M428,95 L445,92 L442,108 L428,105 Z" fill="#1e293b" stroke="#64748b" strokeWidth="1" />

            {/* BAS DE CAISSE EN MÉTAL & MARCHEPED */}
            <rect x="20" y="175" width="475" height="12" fill="url(#bumperMetal)" rx="3" />

            {/* OPTIQUES DE PHARES AVANT XENON ET CLIGNOTANTS */}
            <path d="M475,115 L495,118 L495,132 L475,130 Z" fill="#fef08a" stroke="#eab308" strokeWidth="1.5" className="animate-pulse" />
            <rect x="490" y="133" width="5" height="10" fill="#f97316" rx="1" />

            {/* PASSAGES DE ROUES OMBRÉS */}
            <path d="M80,180 A 32,32 0 0,1 144,180 Z" fill="#0f172a" />
            <path d="M370,180 A 32,32 0 0,1 434,180 Z" fill="#0f172a" />
          </svg>

          {/* ROUES METALLIQUES 3D EN ROTATION AVEC PNEUS EN CAOUTCHOUC */}
          {/* Roue Arrière */}
          <div className="absolute bottom-[-10px] sm:bottom-[-14px] left-[68px] sm:left-[88px] md:left-[102px] w-14 sm:w-18 md:w-20 h-14 sm:h-18 md:h-20 bg-[#090d16] border-[4px] sm:border-[5px] border-[#1e293b] rounded-full flex items-center justify-center shadow-2xl z-20">
            {/* Jante Alu 3D Chromée */}
            <div className="w-10 sm:w-12 md:w-14 h-10 sm:h-12 md:h-14 rounded-full bg-gradient-to-tr from-slate-800 via-slate-300 to-slate-900 border-2 border-slate-400 flex items-center justify-center animate-[alloy3DWheelSpin_0.22s_linear_infinite]">
              {/* Bâtons de jante */}
              <div className="w-full h-1 bg-slate-900 absolute"></div>
              <div className="w-1 h-full bg-slate-900 absolute"></div>
              <div className="w-full h-1 bg-slate-900 absolute transform rotate-45"></div>
              <div className="w-1 h-full bg-slate-900 absolute transform rotate-45"></div>
              {/* Moyeu central */}
              <div className="w-3.5 sm:w-4 h-3.5 sm:h-4 rounded-full bg-slate-100 border border-slate-600 z-10 shadow-inner"></div>
            </div>
          </div>

          {/* Roue Avant */}
          <div className="absolute bottom-[-10px] sm:bottom-[-14px] right-[40px] sm:right-[52px] md:right-[62px] w-14 sm:w-18 md:w-20 h-14 sm:h-18 md:h-20 bg-[#090d16] border-[4px] sm:border-[5px] border-[#1e293b] rounded-full flex items-center justify-center shadow-2xl z-20">
            {/* Jante Alu 3D Chromée */}
            <div className="w-10 sm:w-12 md:w-14 h-10 sm:h-12 md:h-14 rounded-full bg-gradient-to-tr from-slate-800 via-slate-300 to-slate-900 border-2 border-slate-400 flex items-center justify-center animate-[alloy3DWheelSpin_0.22s_linear_infinite]">
              {/* Bâtons de jante */}
              <div className="w-full h-1 bg-slate-900 absolute"></div>
              <div className="w-1 h-full bg-slate-900 absolute"></div>
              <div className="w-full h-1 bg-slate-900 absolute transform rotate-45"></div>
              <div className="w-1 h-full bg-slate-900 absolute transform rotate-45"></div>
              {/* Moyeu central */}
              <div className="w-3.5 sm:w-4 h-3.5 sm:h-4 rounded-full bg-slate-100 border border-slate-600 z-10 shadow-inner"></div>
            </div>
          </div>

        </div>
      </div>

      {/* BOUTON DE CONTRÔLE DE LA SIRÈNE SONORE (HAUT DROITE) */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          handleUserGesture();
          setIsAudioMuted(!isAudioMuted);
        }}
        className="absolute top-5 right-5 z-40 flex items-center gap-2 bg-slate-950/85 backdrop-blur-md border border-amber-500/40 hover:border-amber-400 text-amber-200 px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-[0_0_20px_rgba(245,158,11,0.25)] transition-all active:scale-95"
        title="Activer / Désactiver la sirène d'urgence"
      >
        {isAudioMuted ? (
          <>
            <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
            </svg>
            <span className="text-slate-400 font-mono">Sirène Off</span>
          </>
        ) : (
          <>
            <svg className="w-4 h-4 text-amber-400 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            </svg>
            <span className="text-amber-300 font-mono tracking-wider">Sirène Wio-Wio</span>
          </>
        )}
      </button>

      {/* 4. HUD TACTIQUE EN VERRE TRANSLUCIDE (En-tête supérieur) */}
      <div className="absolute top-6 sm:top-10 w-full z-30 flex flex-col items-center px-4">
        
        {/* Badge Corridor de secours */}
        <div className="flex items-center gap-2.5 bg-slate-950/85 backdrop-blur-md border border-amber-500/40 rounded-full px-6 py-2 shadow-[0_0_25px_rgba(245,158,11,0.25)] mb-5">
          <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse"></div>
          <span className="text-[11px] sm:text-xs font-bold tracking-wider text-amber-200 uppercase italic">
            Corridor de secours & mobilité active
          </span>
        </div>

        {/* Console Supérieure Bilatérale */}
        <div className="flex justify-between items-center w-full max-w-[92%] sm:max-w-md px-2">
          
          {/* Bloc Gauche - Corridor Prioritaire */}
          <div className="text-left border-l-2 border-amber-500 pl-3 py-1 bg-slate-950/60 backdrop-blur-md rounded-r-lg pr-3">
            <p className="text-[10px] sm:text-[11px] font-black text-white uppercase tracking-wider">Corridor Prioritaire</p>
            <p className="text-[9px] sm:text-[10px] text-amber-300 font-medium uppercase">Réseau routier sécurisé</p>
          </div>

          {/* Élément Central - Radar Tactique 360° */}
          <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-amber-400/50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md shadow-[0_0_25px_rgba(245,158,11,0.3)]">
            <div className="absolute w-full h-full rounded-full border border-amber-400/20 animate-[ping_3s_infinite]"></div>
            <div className="absolute w-full h-full rounded-full border-t-2 border-amber-400 animate-spin"></div>
            
            <svg className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.9)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </div>

          {/* Bloc Droit - Priorité */}
          <div className="text-right border-r-2 border-amber-500 pr-3 py-1 bg-slate-950/60 backdrop-blur-md rounded-l-lg pl-3">
            <p className="text-[10px] sm:text-[11px] font-black text-white uppercase tracking-wider">Priorité Urgence</p>
            <p className="text-[9px] sm:text-[10px] text-amber-300 font-medium uppercase">Véhicules de secours</p>
          </div>

        </div>
      </div>

      {/* 5. HUD BAS (Interface de Chargement en Verre Givré & Jauge Incandescente) */}
      <div className="absolute bottom-6 sm:bottom-10 left-1/2 transform -translate-x-1/2 w-[92%] max-w-md z-30">
        <div className="bg-slate-950/85 backdrop-blur-xl border border-white/20 rounded-2xl p-5 shadow-[0_20px_50px_rgba(0,0,0,0.9)] text-center">
          
          {/* Label de Statut */}
          <div className="flex justify-between items-center mb-2.5 px-1">
            <span className="text-xs font-bold text-slate-200 uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
              Initialisation du réseau
            </span>
            <span className="text-xs font-black text-amber-400 font-mono tracking-wider">
              {Math.min(100, Math.round(progress))}%
            </span>
          </div>

          {/* Barre de Progression Incandescente */}
          <div className="w-full h-3 bg-slate-900 rounded-full overflow-hidden border border-white/10 p-0.5 shadow-inner">
            <div 
              className="h-full bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-200 rounded-full transition-all duration-300 ease-out shadow-[0_0_18px_rgba(251,191,36,0.95)] relative"
              style={{ width: `${progress}%` }}
            >
              <div className="absolute right-0 top-0 bottom-0 w-3 bg-white rounded-full blur-[1px] shadow-[0_0_12px_#ffffff]"></div>
            </div>
          </div>

          {/* Pied de page du HUD */}
          <div className="mt-3 flex items-center justify-center gap-2 text-[10px] font-semibold text-slate-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.9)]"></span>
            <span>Connexion au réseau d'intervention AfriSOS établie</span>
          </div>

        </div>
        
        {/* Mention légale */}
        <p className="text-center text-[9px] text-slate-400 uppercase tracking-widest mt-3.5 font-bold drop-shadow">
          Système d'assistance d'urgence AfriSOS • Veille Active
        </p>
      </div>

    </div>
  );
};

export default SplashScreen;
