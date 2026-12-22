import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminCatalogPage } from './AdminCatalogPage';

const fetchMock = vi.fn();
const id = '10000000-0000-4000-8000-000000000001';
const movie = { id, title: 'Mai', durationMinutes: 120, releaseDate: '2026-12-01', ageRating: 'P', status: 'now_showing' };
const cinema = { id, name: 'Cinema HCM' };
const showModal = HTMLDialogElement.prototype.showModal;

beforeAll(() => { HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; });
afterAll(() => { HTMLDialogElement.prototype.showModal = showModal; });
beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async (_url, options) => {
    const payload = options.method ? { success: true, data: { id } } : {
      success: true, data: [movie], meta: { page: 1, pageSize: 10, total: 11, totalPages: 2 },
    };
    return new Response(JSON.stringify(payload), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

function openPage(path = '/admin/catalog/movies', role = 'admin') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <MemoryRouter initialEntries={[path]}><Routes>
        <Route element={<Outlet context={{ user: { role }, cinemas: [cinema], accessToken: 'test-session' }} />}>
          <Route path="/admin/catalog/:resource" element={<AdminCatalogPage />} />
        </Route>
      </Routes></MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Admin catalog screens', () => {
  it('renders movie data loaded from the server', async () => {
    openPage();
    expect(await screen.findByRole('cell', { name: 'Mai' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Đang chiếu' })).toBeInTheDocument();
  });

  it('requests the next page from the API', async () => {
    openPage();
    await screen.findByText('Mai');
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(new URL(fetchMock.mock.lastCall[0]).searchParams.get('page')).toBe('2'));
  });

  it('resets the page when searching', async () => {
    openPage('/admin/catalog/movies?page=2');
    await screen.findByText('Mai');
    fireEvent.change(screen.getByLabelText('Tìm kiếm'), { target: { value: 'Dune' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }));
    await waitFor(() => {
      const params = new URL(fetchMock.mock.lastCall[0]).searchParams;
      expect(params.get('q')).toBe('Dune');
      expect(params.get('page')).toBe('1');
    });
  });

  it('sends the selected status to the API', async () => {
    openPage();
    await screen.findByText('Mai');
    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'ended' } });
    await waitFor(() => expect(new URL(fetchMock.mock.lastCall[0]).searchParams.get('status')).toBe('ended'));
  });

  it('labels the form fields that share a name with the page filters', async () => {
    openPage();
    await screen.findByText('Mai');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm phim' }));
    const dialog = screen.getByRole('dialog', { name: 'Thêm phim' });
    expect(within(dialog).getByLabelText('Trạng thái')).toHaveValue('coming_soon');
    expect(screen.getAllByLabelText('Trạng thái')).toHaveLength(2);
  });

  it('keeps global movie editing unavailable to a manager', async () => {
    openPage('/admin/catalog/movies', 'manager');
    await screen.findByText('Mai');
    expect(screen.queryByRole('button', { name: 'Thêm phim' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sửa Mai' })).not.toBeInTheDocument();
  });

  it('saves an edited movie without sending its hidden metadata', async () => {
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa Mai' }));
    fireEvent.change(screen.getByLabelText('Tên phim'), { target: { value: 'Mai cập nhật' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText('Đã lưu thay đổi.')).toBeInTheDocument();
    const mutation = fetchMock.mock.calls.find(([, options]) => options.method === 'PATCH');
    expect(mutation[0]).toMatch(new RegExp(`/admin/movies/${id}$`));
    expect(JSON.parse(mutation[1].body)).toEqual({ ...movie, id: undefined, title: 'Mai cập nhật' });
  });
});
