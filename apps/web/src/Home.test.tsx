import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Home } from './Home';

describe('Home', () => {
  it('links to both modules', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Phantom Ledger' })).toHaveAttribute('href', '/ledger');
    expect(screen.getByRole('link', { name: 'Dream Diary 2.0' })).toHaveAttribute('href', '/journal');
  });
});
