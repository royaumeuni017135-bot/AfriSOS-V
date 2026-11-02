import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  mockDoc,
  mockCollection,
  mockSetDoc,
  mockUpdateDoc,
  mockGetDoc,
  mockGetDocs
} = vi.hoisted(() => ({
  mockDoc: vi.fn((_db: any, ...segments: string[]) => ({ path: segments.join('/') })),
  mockCollection: vi.fn((_db: any, ...segments: string[]) => ({ path: segments.join('/') })),
  mockSetDoc: vi.fn(),
  mockUpdateDoc: vi.fn(),
  mockGetDoc: vi.fn(),
  mockGetDocs: vi.fn()
}));

vi.mock('firebase/auth', () => ({
  onIdTokenChanged: vi.fn()
}));

vi.mock('../../config/firebase', () => ({
  db: { __mockDb: true },
  auth: {
    currentUser: {
      uid: 'citizen-uid-1'
    }
  }
}));

vi.mock('firebase/firestore', () => ({
  doc: mockDoc,
  collection: mockCollection,
  setDoc: mockSetDoc,
  updateDoc: mockUpdateDoc,
  getDoc: mockGetDoc,
  getDocs: mockGetDocs,
  deleteDoc: vi.fn(),
  onSnapshot: vi.fn(),
  arrayUnion: vi.fn(),
  arrayRemove: vi.fn(),
  runTransaction: vi.fn(),
  increment: vi.fn()
}));

import { PublicationRepository } from '../../repositories/PublicationRepository';
import { CitizenPublicationComment } from '../../types';

describe('PublicationRepository.addComment — Protection du document parent publications/{id}', () => {
  const sampleComment: CitizenPublicationComment = {
    id: 'comment-1',
    authorId: 'citizen-uid-1',
    authorName: 'Sentinelle_Alpha',
    authorPseudo: 'Sentinelle_Alpha',
    authorAvatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=alpha',
    content: 'Commentaire de test',
    createdAt: '2026-11-02T12:00:00.000Z'
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockSetDoc.mockResolvedValue(undefined);
    mockUpdateDoc.mockResolvedValue(undefined);
    mockGetDocs.mockResolvedValue({ size: 3 });
  });

  it('sans document parent publications/{id} => aucun setDoc ni updateDoc sur publications/{id}', async () => {
    mockGetDoc.mockResolvedValueOnce({
      exists: () => false
    });

    await PublicationRepository.addComment('inc_signalement_sans_parent', sampleComment);

    // setDoc appelé uniquement pour le commentaire dans la sous-collection
    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    expect(mockSetDoc.mock.calls[0][0]).toEqual({
      path: 'publications/inc_signalement_sans_parent/comments/comment-1'
    });

    // Aucun setDoc ni updateDoc sur publications/inc_signalement_sans_parent
    const setDocOnParent = mockSetDoc.mock.calls.some(
      (call) => call[0]?.path === 'publications/inc_signalement_sans_parent'
    );
    expect(setDocOnParent).toBe(false);
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  it('avec document parent publications/{id} existant => updateDoc appelé sur publications/{id} (et aucun setDoc sur le parent)', async () => {
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true
    });

    await PublicationRepository.addComment('pub_existante_123', sampleComment);

    // setDoc appelé uniquement sur la sous-collection comments
    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    expect(mockSetDoc.mock.calls[0][0]).toEqual({
      path: 'publications/pub_existante_123/comments/comment-1'
    });

    // updateDoc appelé sur publications/pub_existante_123
    expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
    expect(mockUpdateDoc).toHaveBeenCalledWith(
      { path: 'publications/pub_existante_123' },
      {
        commentsCount: 3,
        updatedAt: expect.any(String)
      }
    );
  });
});
