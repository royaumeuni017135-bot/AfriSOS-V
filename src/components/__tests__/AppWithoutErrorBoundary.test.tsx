import React from 'react';
import { render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Mock Firebase & Storage to prevent network calls during testing
vi.mock('../config/firebase', () => ({
  auth: { currentUser: null, onAuthStateChanged: vi.fn(() => () => {}) },
  db: {}
}));

vi.mock('../repositories/IncidentRepository', () => ({
  IncidentRepository: {
    initFirestoreSync: vi.fn(),
    getActive: vi.fn(() => []),
    subscribeActive: vi.fn(() => () => {})
  }
}));

vi.mock('../repositories/PublicationRepository', () => ({
  PublicationRepository: {
    initFirestoreSync: vi.fn(),
    getAll: vi.fn(() => []),
    subscribeAll: vi.fn(() => () => {})
  }
}));

import App from '../../App';

describe('App Component Mounting Test', () => {
  it('should render App component without throwing an error when mounted without ErrorBoundary', () => {
    expect(() => {
      render(<App />);
    }).not.toThrow();
  });
});
