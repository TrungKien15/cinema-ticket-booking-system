import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminCatalogPage } from './AdminCatalogPage';

const fetchMock = vi.fn();
const id = '10000000-0000-4000-8000-000000000001';
const genres = [
  { id: '40000000-0000-4000-8000-000000000001', name: 'Tâm lý' },
  { id: '40000000-0000-4000-8000-000000000002', name: 'Hành động' },
];
const movie = {
  id, title: 'Mai', durationMinutes: 120, releaseDate: '2026-12-01', ageRating: 'T18', status: 'now_showing',
  description: 'Chuyện của Mai', director: 'Trấn Thành', cast: 'Phương Anh Đào, Tuấn Trần',
  posterUrl: '/posters/mai.svg', trailerUrl: null, genres: ['Tâm lý'],
};
const room = { id, name: 'Phòng 01', cinemaId: id, cinemaName: 'Cinema HCM', format: '2D', totalRows: 5, totalCols: 8, isActive: true };
const combo = { id, name: 'Combo Solo', description: null, priceVnd: 79000, imageUrl: null, isActive: true };
const cinema = { id, name: 'Cinema HCM' };
const showModal = HTMLDialogElement.prototype.showModal;

beforeAll(() => { HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; });
afterAll(() => { HTMLDialogElement.prototype.showModal = showModal; });
beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async (url, options) => {
    if (url.endsWith('/genres')) return new Response(JSON.stringify({ success: true, data: genres }), { status: 200 });
    const payload = options.method ? { success: true, data: { id } } : {
      success: true, data: [url.includes('/admin/combos') ? combo : url.includes('/admin/rooms') ? room : movie], meta: { page: 1, pageSize: 10, total: 11, totalPages: 2 },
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
    const dialog = await screen.findByRole('dialog', { name: 'Thêm phim' });
    expect(within(dialog).getByLabelText('Trạng thái')).toHaveValue('coming_soon');
    expect(screen.getAllByLabelText('Trạng thái')).toHaveLength(2);
  });

  it('keeps global movie editing unavailable to a manager', async () => {
    openPage('/admin/catalog/movies', 'manager');
    await screen.findByText('Mai');
    expect(screen.queryByRole('button', { name: 'Thêm phim' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sửa Mai' })).not.toBeInTheDocument();
  });

  const lastSave = () => {
    const [url, options] = fetchMock.mock.calls.find(([, request]) => request.method);
    return { path: new URL(url).pathname, method: options.method, body: JSON.parse(options.body) };
  };
  const setField = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('sends every field with its genres when a movie is edited, except unchanged links', async () => {
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa Mai' }));
    expect(await screen.findByRole('checkbox', { name: 'Tâm lý' })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hành động' }));
    setField('Tên phim', 'Mai cập nhật');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText('Đã lưu thay đổi.')).toBeInTheDocument();

    const { path, method, body } = lastSave();
    expect(method).toBe('PATCH');
    expect(path).toMatch(new RegExp(`/api/v1/movies/${id}$`));
    // The API resets missing fields to defaults, and rejects the seeded site-relative poster path.
    expect(body).toEqual({
      title: 'Mai cập nhật', durationMinutes: 120, releaseDate: '2026-12-01', ageRating: 'T18', status: 'now_showing',
      description: 'Chuyện của Mai', director: 'Trấn Thành', cast: 'Phương Anh Đào, Tuấn Trần',
      genreIds: genres.map((genre) => genre.id),
    });
  });

  it('checks changed movie links and previews the poster', async () => {
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa Mai' }));
    await screen.findByRole('dialog', { name: 'Sửa phim' });
    setField('URL trailer', 'khong-phai-url');
    setField('URL ảnh poster', '');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText('Liên kết phải là URL đầy đủ, bắt đầu bằng https://.')).toBeInTheDocument();
    expect(screen.getByText('Chưa thể xóa liên kết đã lưu. Hãy nhập liên kết khác.')).toBeInTheDocument();

    setField('URL trailer', 'https://example.test/trailer');
    setField('URL ảnh poster', 'https://example.test/mai.jpg');
    expect(screen.getByRole('img', { name: 'Xem trước ảnh' })).toHaveAttribute('src', 'https://example.test/mai.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText('Đã lưu thay đổi.')).toBeInTheDocument();
    expect(lastSave().body).toMatchObject({ posterUrl: 'https://example.test/mai.jpg', trailerUrl: 'https://example.test/trailer' });
  });

  it('keeps the movie form closed until the genres are loaded', async () => {
    const respond = fetchMock.getMockImplementation();
    let genresDown = true;
    fetchMock.mockImplementation(async (url, options) => (url.endsWith('/genres') && genresDown
      ? new Response('{}', { status: 500 }) : respond(url, options)));
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa Mai' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa thể tải danh sách thể loại.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    genresDown = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại thể loại' }));
    expect(await screen.findByRole('dialog', { name: 'Sửa phim' })).toBeInTheDocument();
  });

  it('adds a concession combo', async () => {
    openPage('/admin/catalog/combos');
    await screen.findByRole('cell', { name: 'Combo Solo' });
    fireEvent.click(screen.getByRole('button', { name: 'Thêm combo' }));
    setField('Tên combo', 'Combo Gia Đình');
    setField('Giá bán (đ)', '199000');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText('Đã lưu thay đổi.')).toBeInTheDocument();
    expect(lastSave()).toMatchObject({
      method: 'POST', path: expect.stringMatching('/admin/combos$'),
      body: { name: 'Combo Gia Đình', priceVnd: 199000, isActive: true },
    });
  });

  it('lets a manager view rooms and seat maps but not change rooms', async () => {
    openPage('/admin/catalog/rooms', 'manager');
    expect(await screen.findByRole('link', { name: 'Sơ đồ ghế Phòng 01' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thêm phòng chiếu' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sửa Phòng 01' })).not.toBeInTheDocument();
  });

  it('keeps combos out of reach of a manager', () => {
    openPage('/admin/catalog/combos', 'manager');
    expect(screen.getByRole('heading', { name: 'Không tìm thấy danh mục' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('takes a combo off sale', async () => {
    openPage('/admin/catalog/combos');
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa Combo Solo' }));
    setField('Hoạt động', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText('Đã lưu thay đổi.')).toBeInTheDocument();
    expect(lastSave()).toMatchObject({ method: 'PATCH', body: { name: 'Combo Solo', isActive: false } });
  });
});
