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
      const headerEl = document.querySelector('header');
      if (headerEl) {
        const rect = headerEl.getBoundingClientRect();
        if (rect.bottom > 0) {
          setIndicatorTop(Math.round(rect.bottom + 8));
        } else {
          setIndicatorTop(16);
        }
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
      {/* Cercle flottant en haut à gauche, sous le header, z-index supérieur au header mais sous le bouton SOS */}
      <div
        style={{
          position: 'fixed',
          top: `${indicatorTop}px`,
          left: '16px',
          zIndex: 48,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          userSelect: 'none'
        }}
      >
        <button
          type="button"
          onClick={() => setShowPopup(true)}
          style={{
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
            cursor: 'pointer',
            padding: 0,
            transition: 'transform 0.15s ease, background-color 0.2s ease',
            outline: 'none'
          }}
          title={hasFailed ? 'Échec de traitement vidéo' : 'Traitement vidéo en cours'}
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

      {/* Fenêtre pop-up au toucher */}
      {showPopup && (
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
              backgroundColor: '#1c1917',
              color: '#ffffff',
              borderRadius: '20px',
              padding: '20px',
              border: '1.5px solid #d4af37',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
              position: 'relative'
            }}
          >
            {/* Bouton fermer modal */}
            <button
              type="button"
              onClick={() => setShowPopup(false)}
              style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: '#292524',
                color: '#a8a29e',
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      backgroundColor: '#dc2626',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      fontWeight: '900',
                      fontSize: '18px'
                    }}
                  >
                    !
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800' }}>
                      Échec de l'envoi
                    </h3>
                    <p style={{ margin: 0, fontSize: '11px', color: '#a8a29e' }}>
                      {failedJob.payload.title || failedJob.payload.caption || 'Publication vidéo'}
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#292524',
                    border: '1px solid #7f1d1d',
                    padding: '12px',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#fca5a5'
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
                      borderRadius: '12px',
                      backgroundColor: '#d4af37',
                      color: '#000000',
                      border: 'none',
                      fontWeight: '800',
                      fontSize: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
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
                      borderRadius: '12px',
                      backgroundColor: '#44403c',
                      color: '#f87171',
                      border: '1px solid #7f1d1d',
                      fontWeight: '800',
                      fontSize: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      cursor: 'pointer'
                    }}
                  >
                    <Trash2 style={{ width: '14px', height: '14px' }} />
                    Supprimer
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      backgroundColor: justFinished ? '#059669' : '#d4af37',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#000000',
                      fontWeight: '900',
                      fontSize: '14px'
                    }}
                  >
                    {justFinished ? <Check style={{ width: '18px', height: '18px', color: '#ffffff' }} /> : `${displayProgress}%`}
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800' }}>
                      {justFinished ? 'Vidéo publiée !' : 'Optimisation en cours'}
                    </h3>
                    <p style={{ margin: 0, fontSize: '11px', color: '#a8a29e' }}>
                      {inProgressJob?.payload.title || inProgressJob?.payload.caption || 'Envoi en arrière-plan'}
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#292524',
                    border: '1px solid #44403c',
                    padding: '12px',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#e7e5e4',
                    lineHeight: '1.5'
                  }}
                >
                  Ta vidéo est optimisée pour charger plus vite. Tu peux continuer à naviguer.
                </div>

                <div
                  style={{
                    width: '100%',
                    height: '6px',
                    backgroundColor: '#292524',
                    borderRadius: '3px',
                    overflow: 'hidden'
                  }}
                >
                  <div
                    style={{
                      width: `${displayProgress}%`,
                      height: '100%',
                      backgroundColor: '#d4af37',
                      transition: 'width 0.3s ease'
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
