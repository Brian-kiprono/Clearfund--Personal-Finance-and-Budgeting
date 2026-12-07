import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '@/src/App';

describe('Application startup & empty-state integrity', () => {
  it('renders Clearfund workspace shell and honest zero-data empty state on first launch', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Clearfund')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(
        screen.getByText(/Welcome to your personal finance workspace/i)
      ).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /Create First Account/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Load Example Dataset/i })).toBeInTheDocument();
  });
});
