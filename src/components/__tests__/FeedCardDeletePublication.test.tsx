/**
 * @vitest-environment jsdom
 */
import React, { useState, useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { FeedCard } from '../shared/FeedCard';
import { PublicationService } from '../../services/PublicationService';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { CitizenPublication, SentinelleUser } from '../../types';

const mockDeleteDoc = vi.fn();
const mockDoc = vi.fn((_db: any, col: string, id: string) => ({ path: `${col}/${id}` }));

vi.mock('../../config/firebase', () => ({
  db: { __mockDb: true },
  auth: {
    currentUser: {
      uid: 'author-uid-123',
      email: 'author@afrisos.org'
    },
    onIdTokenChanged: vi.fn()
  }
}));

vi.mock('firebase/auth', () => ({
  onIdTokenChanged: vi.fn(() => () => {}),
  onAuthStateChanged: vi.fn(() => () => {}),
  getAuth: vi.fn()
}));

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<typeof import('firebase/firestore')>('firebase/firestore');
  return {
    ...actual,
    doc: (...args: any[]) => mockDoc(...(args as [any, string, string])),
    deleteDoc: (...args: any[]) => mockDeleteDoc(...args),
    onSnapshot: vi.fn(() => () => {})
  };
});

vi.mock('../../hooks/useLiveAvatar', () => ({
  useLiveAvatar: (_userId?: string, fallback?: string) => ({
    avatar: fallback || '',
    frameId: undefined,
    auraId: undefined,
    accessoryId: undefined
  })
}));

const authorUser: SentinelleUser = {
  id: 'author-uid-123',
  name: 'Auteur Citoyen',
  pseudo: 'Veilleur-123',
  email: 'author@afrisos.org',
  role: 'citizen',
  points: 120,
  reliabilityScore: 95,
  reportsCount: 4,
  confirmedReportsCount: 4,
  joinedAt: '2026-01-01T00:00:00.000Z'
} as any;

const firebaseUser = {
  uid: 'author-uid-123',
  email: 'author@afrisos.org'
};

const initialPublication: CitizenPublication = {
  id: 'pub-delete-test-1',
  authorId: 'author-uid-123',
  authorName: 'Veilleur-123',
  authorPseudo: 'Veilleur-123',
  caption: 'Publication citoyenne à supprimer dans le fil.',
  mediaType: 'PHOTO',
  mediaUrl: 'https://cdn.afrisos.org/photo-test.jpg',
  createdAt: new Date().toISOString(),
  status: 'PUBLISHED',
  deliveryStatus: 'sent',
  visibility: 'PUBLIC',
  reportCount: 0,
  reportedBy: [],
  likesCount: 3,
  likedBy: [],
  dislikesCount: 0,
  dislikedBy: [],
  commentsCount: 0,
  comments: [],
  location: {
    city: 'Abidjan',
    district: 'Cocody',
    addressName: 'Riviera 2',
    lat: 5.35,
    lng: -3.99
  }
};

/**
 * Harnais reproduisant le flux exact des 4 vues (PublicationsView, App, HomeView, MyPublicationsView) :
 * abonnement à PublicationRepository + handler asynchrone appelant PublicationService.deletePublication
 * et affichant le toast « Publication supprimée » ou le message d'erreur.
 */
const FeedDeleteTestHarness: React.FC<{ user?: SentinelleUser; fbUser?: any }> = ({
  user = authorUser,
  fbUser = firebaseUser
}) => {
  const [pubs, setPubs] = useState<CitizenPublication[]>(() => PublicationRepository.getAll());
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    return PublicationRepository.subscribe((list) => {
      setPubs([...list]);
    });
  }, []);

  const handleDelete = async (pubId: string) => {
    const res = await PublicationService.deletePublication(pubId, user.id, user.email);
    if (res.success) {
      setToast('Publication supprimée');
      setPubs(PublicationRepository.getAll());
    } else {
      setToast(res.error || 'Suppression refusée');
    }
  };

  return (
    <div>
      {toast && <div data-testid="delete-toast">{toast}</div>}
      {pubs.map((p) => (
        <FeedCard
          key={p.id}
          publication={p}
          currentUser={user}
          firebaseUser={fbUser}
          isSaved={false}
          onOpenComments={vi.fn()}
          onShare={vi.fn()}
          onToggleSave={vi.fn()}
          onDelete={handleDelete}
        />
      ))}
    </div>
  );
};

describe('Suppression de publication depuis le menu ⋮ de FeedCard', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
    PublicationRepository.saveAll([initialPublication]);
  });

  it('1) Suppression par l\'auteur : ouvre la modale de confirmation (sans window.confirm), attend deleteDoc, retire la publication et affiche « Publication supprimée »', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    mockDeleteDoc.mockResolvedValueOnce(undefined);

    render(<FeedDeleteTestHarness />);

    expect(screen.getByText('Publication citoyenne à supprimer dans le fil.')).toBeTruthy();

    // Ouvrir le menu ⋮
    const moreBtn = document.getElementById(`feed-more-btn-${initialPublication.id}`)!;
    expect(moreBtn).toBeTruthy();
    fireEvent.click(moreBtn);

    // Cliquer sur « Supprimer » dans le menu ⋮
    const menuDeleteBtn = screen.getByTestId(`menu-delete-pub-${initialPublication.id}`);
    fireEvent.click(menuDeleteBtn);

    // window.confirm ne doit JAMAIS être appelé
    expect(confirmSpy).not.toHaveBeenCalled();

    // La fenêtre de confirmation en portail est affichée avec « Annuler » et « Supprimer »
    const modal = screen.getByTestId(`delete-confirm-modal-${initialPublication.id}`);
    expect(modal).toBeTruthy();
    expect(screen.getByTestId(`cancel-delete-pub-${initialPublication.id}`).textContent).toContain('Annuler');
    const confirmDeleteBtn = screen.getByTestId(`confirm-delete-pub-${initialPublication.id}`);
    expect(confirmDeleteBtn.textContent).toContain('Supprimer');

    // Confirmer la suppression
    await act(async () => {
      fireEvent.click(confirmDeleteBtn);
    });

    // deleteDoc a été appelé sur publications/pub-delete-test-1
    expect(mockDeleteDoc).toHaveBeenCalledTimes(1);
    expect(mockDoc).toHaveBeenCalledWith(expect.anything(), 'publications', initialPublication.id);

    // La publication a disparu du DOM et de la liste locale, et le toast « Publication supprimée » est affiché
    await waitFor(() => {
      expect(screen.queryByText('Publication citoyenne à supprimer dans le fil.')).toBeNull();
    });
    expect(PublicationRepository.getAll()).toHaveLength(0);
    expect(screen.getByTestId('delete-toast').textContent).toContain('Publication supprimée');

    confirmSpy.mockRestore();
  });

  it('2) Refus Firestore (permission-denied) : la publication reste dans la liste et un message d\'erreur clair « Suppression refusée » est affiché', async () => {
    const permissionError = Object.assign(new Error('Missing or insufficient permissions.'), {
      code: 'permission-denied'
    });
    mockDeleteDoc.mockRejectedValueOnce(permissionError);

    render(<FeedDeleteTestHarness />);

    // Ouvrir le menu ⋮ puis la modale
    fireEvent.click(document.getElementById(`feed-more-btn-${initialPublication.id}`)!);
    fireEvent.click(screen.getByTestId(`menu-delete-pub-${initialPublication.id}`));

    // Confirmer la suppression
    const confirmDeleteBtn = screen.getByTestId(`confirm-delete-pub-${initialPublication.id}`);
    await act(async () => {
      fireEvent.click(confirmDeleteBtn);
    });

    expect(mockDeleteDoc).toHaveBeenCalledTimes(1);

    // La publication reste présente en local et à l'écran
    expect(PublicationRepository.getAll()).toHaveLength(1);
    expect(screen.getByText('Publication citoyenne à supprimer dans le fil.')).toBeTruthy();

    // Le message d'erreur clair est affiché
    await waitFor(() => {
      expect(screen.getByTestId('delete-toast').textContent).toContain('Suppression refusée');
    });
  });

  it('3) Annulation de la confirmation : aucun appel à deleteDoc et rien ne change', async () => {
    render(<FeedDeleteTestHarness />);

    // Ouvrir le menu ⋮ puis la modale
    fireEvent.click(document.getElementById(`feed-more-btn-${initialPublication.id}`)!);
    fireEvent.click(screen.getByTestId(`menu-delete-pub-${initialPublication.id}`));

    const modal = screen.getByTestId(`delete-confirm-modal-${initialPublication.id}`);
    expect(modal).toBeTruthy();

    // Cliquer sur « Annuler »
    const cancelBtn = screen.getByTestId(`cancel-delete-pub-${initialPublication.id}`);
    fireEvent.click(cancelBtn);

    // La modale est fermée, deleteDoc n'a pas été appelé, et la publication est toujours présente
    expect(screen.queryByTestId(`delete-confirm-modal-${initialPublication.id}`)).toBeNull();
    expect(mockDeleteDoc).not.toHaveBeenCalled();
    expect(PublicationRepository.getAll()).toHaveLength(1);
    expect(screen.getByText('Publication citoyenne à supprimer dans le fil.')).toBeTruthy();
    expect(screen.queryByTestId('delete-toast')).toBeNull();
  });

  it('4) Timeout de 10 s quand deleteDoc ne se résout jamais : ferme la fenêtre, affiche « Réseau indisponible, réessayez » et conserve la publication', async () => {
    vi.useFakeTimers();
    try {
      // deleteDoc renvoie une promesse qui ne se résout jamais
      mockDeleteDoc.mockImplementationOnce(() => new Promise(() => {}));

      render(<FeedDeleteTestHarness />);

      // Ouvrir le menu ⋮ puis la modale
      fireEvent.click(document.getElementById(`feed-more-btn-${initialPublication.id}`)!);
      fireEvent.click(screen.getByTestId(`menu-delete-pub-${initialPublication.id}`));

      const confirmDeleteBtn = screen.getByTestId(`confirm-delete-pub-${initialPublication.id}`);
      await act(async () => {
        fireEvent.click(confirmDeleteBtn);
      });

      // Avant 10 s, la modale est en état « Suppression… »
      expect(screen.getByTestId(`delete-confirm-modal-${initialPublication.id}`)).toBeTruthy();
      expect(confirmDeleteBtn.textContent).toContain('Suppression…');

      // Avancer le temps de 10 secondes
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10000);
      });

      // La fenêtre modale se ferme, la publication reste affichée et le toast affiche « Réseau indisponible, réessayez »
      expect(screen.queryByTestId(`delete-confirm-modal-${initialPublication.id}`)).toBeNull();
      expect(PublicationRepository.getAll()).toHaveLength(1);
      expect(screen.getByText('Publication citoyenne à supprimer dans le fil.')).toBeTruthy();
      expect(screen.getByTestId('delete-toast').textContent).toBe('Réseau indisponible, réessayez');
    } finally {
      vi.useRealTimers();
    }
  });
});
