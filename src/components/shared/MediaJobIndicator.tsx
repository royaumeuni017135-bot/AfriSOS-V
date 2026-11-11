import React, { useState, useEffect } from 'react';
import { Check, AlertTriangle, RefreshCw, Trash2, X } from 'lucide-react';
import { MediaJobQueue, MediaJob } from '../../services/MediaJobQueue';

export const MediaJobIndicator: React.FC = () => {
  const [jobs, setJobs] = useState<MediaJob[]>([]);
  const [showPopup, setShowPopup] = useState(false);
  const [recentlyPublishedJobId, setRecentlyPublishedJobId] = useState<string | null>(null);
  const [indicatorTop, setIndicatorTop] = useState<number>(105);

  useEffect(() => {
    const updatePosition = () => {
      const topChromeEl = document.getElementById('afrisos-top-chrome') || document.querySelector('header');
      const topTabBarEl = document.querySelector('[data-top-tab-bar="true"]');
      let maxBottom = 0;

      if (topChromeEl) {
        const rect = topChromeEl.getBoundingClientRect();
        if (rect.bottom > maxBottom) {
          maxBottom = rect.bottom;
        }
      }
      if (topTabBarEl) {
        const tabRect = topTabBarEl.getBoundingClientRect();
        if (tabRect.bottom > maxBottom) {
          maxBottom = tabRect.bottom;
        }
      }

      if (maxBottom > 0) {
        setIndicatorTop(Math.round(maxBottom + 8));
      } else {
        setIndicatorTop(16);
      }
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, { passive: true });
    const interval = setInterval(updatePosition, 1000);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = MediaJobQueue.subscribe((updatedJobs) => {
      setJobs(updatedJobs);

      // Détecter un job qui vient de passer à 'publié'
      const justPublished = updatedJobs.find(j => j.state === 'publié' && Date.now() - j.updatedAt < 3500);
      if (justPublished) {
        setRecentlyPublishedJobId(justPublished.id);
        setTimeout(() => {
          setRecentlyPublishedJobId(prev => (prev === justPublished.id ? null : prev));
        }, 3000);
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Déterminer s'il y a des jobs actifs ou récents
  const activeJobs = jobs.filter(j => j.state !== 'publié' || j.id === recentlyPublishedJobId);

  if (activeJobs.length === 0) {
    return null; // Rien s'il n'y a pas de job
  }

  const hasFailed = activeJobs.some(j => j.state === 'échec');
  const failedJob = activeJobs.find(j => j.state === 'échec');
  const inProgressJob = activeJobs.find(j => j.state === 'compression' || j.state === 'envoi' || j.state === 'en_attente');
  const justFinished = !hasFailed && !inProgressJob && recentlyPublishedJobId;

  // Calcul du pourcentage affiché
  const displayProgress = inProgressJob ? inProgressJob.progress : 100;

  // Couleurs adaptées thèmes clair/sombre sans bg-black/xx ni bg-zinc-950
  const bgColor = hasFailed 
    ? '#dc2626' 
    : justFinished 
      ? '#059669' 
      : '#18181b';
      
  const textColor = '#ffffff';
  const borderColor = hasFailed 
    ? '#f87171' 
    : justFinished 
      ? '#34d399' 
      : '#d4af37';

  return (
    <>
      {/* Cercle flottant en haut à gauche de la colonne d'application */}
      <div
        style={{
          position: 'fixed',
          top: `${indicatorTop}px`,
          left: 0,
          right: 0,
          zIndex: 48,
          pointerEvents: 'none',
          display: 'flex',
          justifyContent: 'center',
          userSelect: 'none'
        }}
      >
        <div className="w-full max-w-full md:max-w-2xl px-4 relative flex items-center justify-start pointer-events-none">
          <button
            type="button"
            onClick={() => { if (hasFailed) setShowPopup(true); }}
            style={{
              pointerEvents: 'auto',
              position: 'relative',
              width: '46px',
              height: '46px',
            minWidth: '44px',
            minHeight: '44px',
            borderRadius: '50%',
            backgroundColor: bgColor,
            color: textColor,
            border: `2px solid ${borderColor}`,
            boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: hasFailed ? 'pointer' : 'default',
            padding: 0,
            transition: 'transform 0.15s ease, background-color 0.2s ease',
            outline: 'none'
          }}
          title={
            hasFailed
              ? 'Échec de traitement vidéo'
              : inProgressJob?.state === 'en_attente'
              ? 'Préparation de la vidéo…'
              : 'Traitement vidéo en cours'
          }
        >
          {hasFailed ? (
            <span style={{ fontSize: '20px', fontWeight: '900', color: '#ffffff' }}>!</span>
          ) : justFinished ? (
            <Check style={{ width: '22px', height: '22px', color: '#ffffff' }} />
          ) : (
            <span style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '-0.5px' }}>
              {displayProgress}%
            </span>
          )}

          {/* Badge du nombre de jobs s'il y en a plusieurs */}
          {activeJobs.length > 1 && (
            <div
              style={{
                position: 'absolute',
                top: '-4px',
                right: '-4px',
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                backgroundColor: hasFailed ? '#991b1b' : '#d4af37',
                color: hasFailed ? '#ffffff' : '#000000',
                fontSize: '10px',
                fontWeight: '900',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1.5px solid #ffffff'
              }}
            >
              {activeJobs.length}
            </div>
          )}
        </button>
        </div>
      </div>

      {/* Fenêtre pop-up : uniquement en cas d'échec (Réessayer / Supprimer). Plus de fenêtre pendant l'envoi ni au succès. */}
      {showPopup && hasFailed && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 55,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={() => setShowPopup(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '360px',
              backgroundColor: 'var(--surface)',
              color: 'var(--text-primary)',
              borderRadius: '24px',
              padding: '24px',
              border: '1.5px solid var(--gold)',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.4)',
              position: 'relative'
            }}
          >
            {/* Bouton fermer modal */}
            <button
              type="button"
              onClick={() => setShowPopup(false)}
              style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: 'var(--afrisos-surface-secondary)',
                color: 'var(--text-secondary)',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <X style={{ width: '16px', height: '16px' }} />
            </button>

            {hasFailed && failedJob ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      backgroundColor: '#dc2626',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      fontWeight: '900',
                      fontSize: '20px'
                    }}
                  >
                    !
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800' }}>
                      Échec de l'envoi
                    </h3>
                    <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
                      {failedJob.payload.title || failedJob.payload.caption || 'Publication vidéo'}
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: 'var(--afrisos-surface-secondary)',
                    border: '1px solid var(--afrisos-danger)',
                    padding: '12px',
                    borderRadius: '16px',
                    fontSize: '13px',
                    color: 'var(--afrisos-danger)',
                    opacity: 0.9
                  }}
                >
                  {failedJob.errorMessage || 'Une erreur est survenue lors du traitement vidéo.'}
                </div>

                <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      MediaJobQueue.retry(failedJob.id);
                      setShowPopup(false);
                    }}
                    style={{
                      flex: 1,
                      minHeight: '44px',
                      borderRadius: '16px',
                      backgroundColor: 'var(--gold)',
                      color: '#000000',
                      border: 'none',
                      fontWeight: '800',
                      fontSize: '13px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      cursor: 'pointer'
                    }}
                  >
                    <RefreshCw style={{ width: '14px', height: '14px' }} />
                    Réessayer
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      MediaJobQueue.remove(failedJob.id);
                      setShowPopup(false);
                    }}
                    style={{
                      flex: 1,
                      minHeight: '44px',
                      borderRadius: '16px',
                      backgroundColor: 'var(--afrisos-surface-secondary)',
                      color: 'var(--afrisos-danger)',
                      border: '1px solid var(--afrisos-danger)',
                      fontWeight: '800',
                      fontSize: '13px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      cursor: 'pointer'
                    }}
                  >
                    <Trash2 style={{ width: '14px', height: '14px' }} />
                    Supprimer
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      backgroundColor: justFinished ? '#059669' : 'var(--gold)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#000000',
                      fontWeight: '900',
                      fontSize: '14px'
                    }}
                  >
                    {justFinished ? <Check style={{ width: '20px', height: '20px', color: '#ffffff' }} /> : `${displayProgress}%`}
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800' }}>
                      {justFinished
                        ? 'Signalement publié !'
                        : inProgressJob?.state === 'en_attente'
                        ? 'Préparation de la vidéo…'
                        : inProgressJob?.state === 'compression'
                        ? 'Compression de la vidéo…'
                        : 'Envoi en cours...'}
                    </h3>
                    <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
                      {inProgressJob?.payload.title || inProgressJob?.payload.caption || 'Envoi en arrière-plan'}
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: 'var(--afrisos-surface-secondary)',
                    border: '1px solid var(--afrisos-border)',
                    padding: '16px',
                    borderRadius: '16px',
                    fontSize: '13px',
                    color: 'var(--text-primary)',
                    lineHeight: '1.6'
                  }}
                >
                  {inProgressJob?.errorMessage?.includes('Envoi lent')
                    ? "Envoi lent : ton signalement sera envoyé dès que la connexion le permet."
                    : inProgressJob?.state === 'en_attente'
                    ? "Préparation de la vidéo… Tu peux continuer à naviguer, l'envoi se poursuit en arrière-plan."
                    : "Ton signalement est envoyé en arrière-plan. Tu peux fermer cette fenêtre et continuer à naviguer sans perdre ton envoi."}
                </div>

                <div
                  style={{
                    width: '100%',
                    height: '8px',
                    backgroundColor: 'var(--afrisos-surface-secondary)',
                    borderRadius: '4px',
                    overflow: 'hidden'
                  }}
                >
                  <div
                    style={{
                      width: `${displayProgress}%`,
                      height: '100%',
                      backgroundColor: 'var(--gold)',
                      transition: 'width 0.4s cubic-bezier(0.4, 0, 0.2, 1)'
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
