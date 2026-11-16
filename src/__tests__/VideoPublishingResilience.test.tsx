/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MediaJobQueue } from '../services/MediaJobQueue';
import { compressVideoBeforeUpload } from '../utils/videoCompression';
import { MediaUploadService } from '../services/MediaUploadService';
import { PublicationService } from '../services/PublicationService';
import { ReportView } from '../components/Views/ReportView';
import { MediaJobIndicator } from '../components/shared/MediaJobIndicator';
import { storeOfflineMediaFile } from '../services/OfflineReportQueue';
import { CityPreset } from '../types';

vi.mock('../utils/videoCompression', () => ({
  compressVideoBeforeUpload: vi.fn(),
  trimVideoFile: vi.fn(),
  getVideoDimensions: vi.fn().mockResolvedValue({ width: 1920, height: 1080, duration: 30 })
}));

vi.mock('../services/MediaUploadService', () => ({
  MediaUploadService: {
    uploadFile: vi.fn().mockResolvedValue({ success: true, mediaUrl: 'https://r2.afrisos.org/video.mp4' }),
    compressImage: vi.fn().mockImplementation((f) => Promise.resolve(f)),
    readVideoDuration: vi.fn().mockResolvedValue(0)
  }
}));

vi.mock('../services/PublicationService', () => ({
  PublicationService: {
    createPublication: vi.fn().mockResolvedValue({ success: true, publication: { id: 'pub_123' } }),
    createOfficialReport: vi.fn().mockResolvedValue({ success: true, report: { id: 'rep_123' } })
  }
}));

vi.mock('../services/OfflineReportQueue', () => ({
  storeOfflineMediaFile: vi.fn().mockResolvedValue(undefined),
  getOfflineMediaFile: vi.fn().mockResolvedValue(null),
  deleteOfflineMediaFile: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('../config/firebase', () => ({
  db: { __mockDb: true },
  auth: {
    currentUser: {
      uid: 'user_video_tester',
      email: 'tester@afrisos.org'
    },
    onIdTokenChanged: vi.fn(),
    onAuthStateChanged: vi.fn()
  }
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isGuest: false,
    firebaseUser: { uid: 'user_video_tester', email: 'tester@afrisos.org' },
    user: {
      id: 'user_video_tester',
      name: 'Testeur Vidéo',
      publicPseudo: 'Veilleur-Vidéo',
      role: 'citizen',
      level: 'Sentinelle',
      avatar: '/icons/icon-192.png'
    },
    triggerAuthRequiredModal: vi.fn()
  })
}));

vi.mock('../context/ModuleRegistryContext', () => ({
  useSubFeature: () => ({ active: true }),
  useModuleRegistry: () => ({
    modules: [],
    categories: []
  })
}));

vi.mock('../hooks/useSentinelPass', () => ({
  useSentinelPass: () => ({ active: false })
}));

vi.mock('../data/territories', () => ({
  TERRITORIES: []
}));

vi.mock('../repositories/TerritoryRegistryRepository', () => ({
  TerritoryRegistryRepository: {
    getTerritoryForCoordinates: () => null,
    isTerritoryOpen: () => true
  }
}));

const mockCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  lat: 5.3364,
  lng: -4.0267,
  country: "Côte d'Ivoire",
  flag: '🇨🇮',
  zoom: 12,
  districts: ['Cocody', 'Plateau', 'Yopougon']
};

describe('Résilience Publication Vidéo & Préparation MediaJobQueue', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    MediaJobQueue.resetCompressingForTests();
    // Vider les jobs
    (MediaJobQueue as any).jobs = [];
    (MediaJobQueue as any).memoryFiles = new Map();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('1. enqueue qui échoue → le formulaire reste ouvert, les médias sont conservés et le message clair est affiché', async () => {
    const enqueueSpy = vi.spyOn(MediaJobQueue, 'enqueue').mockRejectedValueOnce(
      new Error('QuotaExceededError in IndexedDB')
    );

    const onReportSuccess = vi.fn();
    const onClose = vi.fn();

    const videoFile = new File(['fake-video-content'], 'accident.mp4', { type: 'video/mp4' });

    render(
      <ReportView
        selectedCity={mockCity}
        onReportSuccess={onReportSuccess}
        onClose={onClose}
        initialDescription="Accident grave constaté sur le boulevard avec ralentissement"
        initialMediaFiles={[videoFile]}
        initialDraft={{
          type: 'accident',
          severity: 'eleve',
          district: 'Cocody',
          addressName: 'Boulevard Mitterrand',
          description: 'Accident grave constaté sur le boulevard avec ralentissement',
          latitude: 5.3364,
          longitude: -4.0267
        } as any}
      />
    );

    // Vérifier que la vignette vidéo est affichée (balise video présente avec fond)
    await waitFor(() => {
      const videoEl = document.querySelector('video');
      expect(videoEl).toBeTruthy();
      expect(videoEl?.getAttribute('src')).toBeTruthy();
      expect(videoEl?.getAttribute('preload')).toBe('metadata');
    });

    // Cliquer sur le bouton Publier
    const publishBtn = screen.getByRole('button', { name: /Publier/i });
    expect((publishBtn as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(publishBtn);

    // La modale de confirmation s'ouvre
    await waitFor(() => {
      expect(screen.getByText(/Confirmer l'envoi du signalement/i)).toBeTruthy();
    });

    // Confirmer l'envoi
    const confirmBtn = screen.getByRole('button', { name: /Confirmer & Envoyer/i });
    await act(async () => {
      fireEvent.click(confirmBtn);
    });

    // Enqueue a été appelé et a échoué
    expect(enqueueSpy).toHaveBeenCalledTimes(1);

    // Le formulaire NE DOIT PAS être fermé
    expect(onClose).not.toHaveBeenCalled();
    expect(onReportSuccess).not.toHaveBeenCalled();

    // Le message clair en français est affiché dans le formulaire
    await waitFor(() => {
      const errorMsg = screen.getByTestId('report-submission-error');
      expect(errorMsg).toBeTruthy();
      expect(errorMsg.textContent).toContain(
        "La vidéo n'a pas pu être préparée pour l'envoi. Essaie une vidéo plus courte ou réessaie."
      );
    });

    // La vidéo est toujours présente dans le formulaire
    expect(document.querySelector('video')).toBeTruthy();

    enqueueSpy.mockRestore();
  });

  it('2. vidéo de 20 Mo en mp4 → FFmpeg n\'est pas appelé et l\'original est envoyé directement', async () => {
    const size20Mb = 20 * 1024 * 1024;
    const buffer = new Uint8Array(100); // contenu symbolique
    const video20Mb = new File([buffer], 'temoignage_inondation.mp4', { type: 'video/mp4' });
    Object.defineProperty(video20Mb, 'size', { value: size20Mb });

    const storageKey = 'vid_20mb_test';
    const filesMap = new Map<string, File>();
    filesMap.set(storageKey, video20Mb);

    await MediaJobQueue.enqueue({
      sourceForm: 'REPORT',
      title: 'Inondation rue 12',
      caption: 'Inondation rue 12',
      videos: [{
        id: 'v_20',
        storageKey,
        name: 'temoignage_inondation.mp4',
        size: size20Mb
      }]
    }, filesMap);

    // Attendre que la file traite le job
    await waitFor(() => {
      expect(MediaUploadService.uploadFile).toHaveBeenCalled();
    });

    // FFmpeg compressVideoBeforeUpload ne doit PAS avoir été appelé
    expect(compressVideoBeforeUpload).not.toHaveBeenCalled();

    // L'upload a été appelé avec le fichier original
    expect(MediaUploadService.uploadFile).toHaveBeenCalledWith(
      video20Mb,
      'reports/videos',
      expect.any(Function)
    );

    // Le mutex isCompressing est false
    expect(MediaJobQueue.getIsCompressing()).toBe(false);
  });

  it('3. compression qui dépasse 60 s → l\'original est envoyé (si <= 150 Mo) et le mutex isCompressing est libéré', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    const size50Mb = 50 * 1024 * 1024;
    const video50Mb = new File(['data'], 'grosse_video.mp4', { type: 'video/mp4' });
    Object.defineProperty(video50Mb, 'size', { value: size50Mb });

    // Mock compressVideoBeforeUpload qui ne se termine jamais (bloqué sur FFmpeg)
    (compressVideoBeforeUpload as any).mockImplementation(() => {
      return new Promise<File>(() => {
        // Promesse qui ne se résout jamais pour simuler un blocage
      });
    });

    const storageKey = 'vid_50mb_test';
    const filesMap = new Map<string, File>();
    filesMap.set(storageKey, video50Mb);

    const enqueuePromise = MediaJobQueue.enqueue({
      sourceForm: 'REPORT',
      title: 'Grosses vagues bord de mer',
      caption: 'Grosses vagues bord de mer',
      videos: [{
        id: 'v_50',
        storageKey,
        name: 'grosse_video.mp4',
        size: size50Mb
      }]
    }, filesMap);

    await enqueuePromise;

    // Au départ, le mutex est pris
    expect(MediaJobQueue.getIsCompressing()).toBe(true);

    // Avancer le temps de 61 secondes pour déclencher le timeout de 60s
    await act(async () => {
      vi.advanceTimersByTime(61000);
    });

    // Vérifier que le mutex de compression a bien été libéré
    expect(MediaJobQueue.getIsCompressing()).toBe(false);

    // Vérifier que l'upload a été appelé avec le fichier original
    await waitFor(() => {
      expect(MediaUploadService.uploadFile).toHaveBeenCalledWith(
        video50Mb,
        'reports/videos',
        expect.any(Function)
      );
    });
  });

  it('4. indicateur : affiche « Préparation de la vidéo… » dès l\'état en_attente', () => {
    const jobEnAttente: any = {
      id: 'job_attente_1',
      state: 'en_attente',
      progress: 0,
      attempts: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      payload: {
        sourceForm: 'REPORT',
        title: 'Vidéo en cours',
        videos: [{ id: 'v1', storageKey: 'k1', name: 'video.mp4', size: 1024 }]
      }
    };

    // Forcer l'état du repository MediaJobQueue
    (MediaJobQueue as any).jobs = [jobEnAttente];

    render(<MediaJobIndicator />);

    // Le bouton indicateur est présent
    const btn = document.querySelector('button[title="Préparation de la vidéo…"]');
    expect(btn).toBeTruthy();

    // Cliquer sur le bouton pour ouvrir la popup
    fireEvent.click(btn!);

    // Vérifier la présence du texte « Préparation de la vidéo… »
    expect(screen.getByText('Préparation de la vidéo…')).toBeTruthy();
  });

  it('5. IndexedDB qui annule sans erreur (tx.onabort) → enqueue réussit quand même avec le fichier en mémoire', async () => {
    (storeOfflineMediaFile as any).mockRejectedValueOnce(
      new Error('Transaction IndexedDB interrompue (onabort)')
    );

    const videoFile = new File(['fake-video-content'], 'accident.mp4', { type: 'video/mp4' });
    const filesMap = new Map<string, File>();
    const storageKey = 'vid_abort_test';
    filesMap.set(storageKey, videoFile);

    const jobId = await MediaJobQueue.enqueue({
      sourceForm: 'REPORT',
      title: 'Témoignage vidéo',
      caption: 'Témoignage vidéo',
      videos: [{
        id: 'v_abort',
        storageKey,
        name: 'accident.mp4',
        size: videoFile.size
      }]
    }, filesMap);

    // Enqueue a réussi et a renvoyé un identifiant
    expect(jobId).toBeTruthy();
    expect(jobId.startsWith('job_')).toBe(true);

    // Le fichier est bien conservé dans memoryFiles
    expect((MediaJobQueue as any).memoryFiles.get(storageKey)).toBe(videoFile);
  });

  it('6. enqueue qui ne répond jamais → après 15 s, le message d\'erreur s\'affiche et le bouton redevient actif', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    // Mock enqueue pour ne jamais répondre (promesse en suspens infini)
    vi.spyOn(MediaJobQueue, 'enqueue').mockImplementation(() => {
      return new Promise<string>(() => {});
    });

    const onReportSuccess = vi.fn();
    const onClose = vi.fn();
    const videoFile = new File(['fake-video-content'], 'accident.mp4', { type: 'video/mp4' });

    render(
      <ReportView
        selectedCity={mockCity}
        onReportSuccess={onReportSuccess}
        onClose={onClose}
        initialDescription="Accident grave constaté sur le boulevard avec ralentissement"
        initialMediaFiles={[videoFile]}
        initialDraft={{
          type: 'accident',
          severity: 'eleve',
          district: 'Cocody',
          addressName: 'Boulevard Mitterrand',
          description: 'Accident grave constaté sur le boulevard avec ralentissement',
          latitude: 5.3364,
          longitude: -4.0267
        } as any}
      />
    );

    // Ouvrir la modale de confirmation
    const publishBtn = screen.getByRole('button', { name: /Publier/i });
    fireEvent.click(publishBtn);

    const confirmBtn = await screen.findByRole('button', { name: /Confirmer & Envoyer/i });
    fireEvent.click(confirmBtn);

    // Avancer le temps au-delà de 15 secondes
    await act(async () => {
      vi.advanceTimersByTime(16000);
    });

    // Le message d'erreur clair s'affiche
    await waitFor(() => {
      const errorMsg = screen.getByTestId('report-submission-error');
      expect(errorMsg).toBeTruthy();
      expect(errorMsg.textContent).toContain(
        "La vidéo n'a pas pu être préparée pour l'envoi. Essaie une vidéo plus courte ou réessaie."
      );
    });

    // Le formulaire est ouvert et le bouton Publier redevient actif (isSubmitting = false)
    expect((screen.getByRole('button', { name: /Publier/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('7. pendant l\'envoi le bouton est désactivé et affiche « Envoi en cours… »', async () => {
    let resolveEnqueue: any;
    vi.spyOn(MediaJobQueue, 'enqueue').mockImplementation(() => {
      return new Promise<string>((resolve) => {
        resolveEnqueue = resolve;
      });
    });

    const onReportSuccess = vi.fn();
    const onClose = vi.fn();
    const videoFile = new File(['fake-video-content'], 'accident.mp4', { type: 'video/mp4' });

    render(
      <ReportView
        selectedCity={mockCity}
        onReportSuccess={onReportSuccess}
        onClose={onClose}
        initialDescription="Accident grave constaté sur le boulevard avec ralentissement"
        initialMediaFiles={[videoFile]}
        initialDraft={{
          type: 'accident',
          severity: 'eleve',
          district: 'Cocody',
          addressName: 'Boulevard Mitterrand',
          description: 'Accident grave constaté sur le boulevard avec ralentissement',
          latitude: 5.3364,
          longitude: -4.0267
        } as any}
      />
    );

    // Ouvrir la modale de confirmation
    const publishBtn = screen.getByRole('button', { name: /Publier/i });
    fireEvent.click(publishBtn);

    const confirmBtn = await screen.findByRole('button', { name: /Confirmer & Envoyer/i });
    fireEvent.click(confirmBtn);

    // Pendant l'envoi, le bouton affiche « Envoi en cours… » et est désactivé
    await waitFor(() => {
      const sendingBtn = screen.getByRole('button', { name: /Envoi en cours…/i });
      expect(sendingBtn).toBeTruthy();
      expect((sendingBtn as HTMLButtonElement).disabled).toBe(true);
      // Le bouton Annuler est aussi désactivé
      const cancelBtn = screen.getByRole('button', { name: /Annuler/i });
      expect((cancelBtn as HTMLButtonElement).disabled).toBe(true);
    });

    // Résoudre l'envoi
    await act(async () => {
      resolveEnqueue('job_done');
    });

    // La modale se ferme
    await waitFor(() => {
      expect(screen.queryByText(/Confirmer l'envoi du signalement/i)).toBeNull();
    });
  });
});

