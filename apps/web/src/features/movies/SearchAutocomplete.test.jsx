import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { SearchAutocomplete } from './SearchAutocomplete';

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location-display">{location.pathname + location.search}</div>;
}

function renderSearch(ui, initialEntry = '/') {
  const testQueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={testQueryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        {ui}
        <Routes>
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('SearchAutocomplete', () => {
  it('does not open suggestions when fewer than 2 characters are typed', () => {
    renderSearch(<SearchAutocomplete />);
    const input = screen.getByRole('combobox');

    fireEvent.change(input, { target: { value: 'a' } });
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows suggestions matching movie title after debounce and navigates on click', async () => {
    const onNavigate = vi.fn();
    renderSearch(<SearchAutocomplete onNavigate={onNavigate} />);

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Thám Tử' } });

    const option = await screen.findByRole('option');
    expect(option).toHaveTextContent(/Thám Tử Kiên/i);

    fireEvent.click(option.querySelector('button'));
    expect(screen.getByTestId('location-display')).toHaveTextContent('/movies/mov-002');
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('shows actor match hint when searching by cast member', async () => {
    renderSearch(<SearchAutocomplete />);
    const input = screen.getByRole('combobox');

    fireEvent.change(input, { target: { value: 'Thái Hòa' } });

    const listbox = await screen.findByRole('listbox');
    expect(listbox).toHaveTextContent(/Địa Đạo/i);
    expect(listbox).toHaveTextContent(/Diễn viên:\s*Thái Hòa/i);
  });

  it('supports keyboard navigation (ArrowDown, Enter, Escape)', async () => {
    renderSearch(<SearchAutocomplete />);
    const input = screen.getByRole('combobox');

    fireEvent.change(input, { target: { value: 'Dune' } });
    await screen.findByRole('option');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getByRole('option')).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.focus(input);
    await screen.findByRole('option');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.submit(input.closest('form'));

    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/movies/mov-004');
    });
  });

  it('navigates to /movies?q=... when submitting without choosing a suggestion', async () => {
    renderSearch(<SearchAutocomplete />);
    const input = screen.getByRole('combobox');

    fireEvent.change(input, { target: { value: 'Avatar' } });
    await screen.findByRole('option');

    fireEvent.submit(input.closest('form'));
    expect(screen.getByTestId('location-display')).toHaveTextContent('/movies?q=Avatar');
  });

  it('shows empty state when no results match and clears input with clear button', async () => {
    renderSearch(<SearchAutocomplete />);
    const input = screen.getByRole('combobox');

    fireEvent.change(input, { target: { value: 'KhongTonTaiXYZ' } });

    await waitFor(() => {
      expect(
        screen.getByText(/Không tìm thấy phim hoặc diễn viên phù hợp/i)
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Xóa từ khóa tìm kiếm' }));
    expect(input).toHaveValue('');
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });
});
