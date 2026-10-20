import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { SharedPositionView } from '../Views/SharedPositionView';

describe('SharedPositionView - Rendu autonome hors ModuleRegistryProvider', () => {
  it('doit se rendre en mode autonome hors de tout Provider sans lever d\'erreur', () => {
    expect(() => {
      render(<SharedPositionView onBackToApp={() => {}} />);
    }).not.toThrow();
  });
});
