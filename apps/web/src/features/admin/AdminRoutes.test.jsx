import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/features/auth/AuthContext';
import { AdminLayout } from './AdminLayout';
import { AdminOverview, AdminCinemas, AdminCinema } from './AdminPages';

const cinema = { id: '10000000-0000-4000-8000-000000000001', name: 'Cinema Quận 1', city: 'Hồ Chí Minh', address: '123 Nguyễn Huệ', isActive: true };
const user = { id: '20000000-0000-4000-8000-000000000001', role: 'admin', fullName: 'Hoàng Trọng Nghĩa', email: 'nghia@example.test', phoneNumber: null, cinemaId: null, status: 'active', emailVerifiedAt: null };
const fetchMock = vi.fn();

function reply(status, data) {
  return new Response(JSON.stringify({ success: status === 200, data }), { status });
}

function openPortal(path = '/admin', auth = { status: 'authenticated', accessToken: 'session-token' }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={client}><AuthContext.Provider value={auth}>
    <MemoryRouter initialEntries={[path]}><Routes>
      <Route path="/login" element={<h1>Đăng nhập</h1>} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminOverview />} />
        <Route path="cinemas" element={<AdminCinemas />} />
        <Route path="cinemas/:cinemaId" element={<AdminCinema />} />
      </Route>
    </Routes></MemoryRouter>
  </AuthContext.Provider></QueryClientProvider>);
}

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(reply(200, { user, cinemas: [cinema] }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('Admin portal routes', () => {
  it('waits for restoration before contacting the API', () => {
    openPortal('/admin', { status: 'loading', accessToken: null });
    expect(screen.getByRole('status')).toHaveTextContent('Đang khôi phục phiên');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('redirects guests to login', async () => {
    openPortal('/admin', { status: 'anonymous', accessToken: null });
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loads the admin scope with a bearer token and shows system navigation', async () => {
    openPortal();
    expect(await screen.findByText('Toàn hệ thống')).toBeInTheDocument();
    for (const name of ['Cụm rạp', 'Thể loại', 'Người dùng']) expect(screen.getByRole('link', { name })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching('/admin/context$'), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer session-token' }), cache: 'no-store',
    }));
  });

  it('shows only the manager cinema and manager navigation', async () => {
    fetchMock.mockResolvedValue(reply(200, { user: { ...user, role: 'manager', cinemaId: cinema.id }, cinemas: [cinema] }));
    openPortal('/admin/cinemas');
    expect(await screen.findByRole('link', { name: 'Rạp của tôi' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Cụm rạp' })).not.toBeInTheDocument();
    for (const name of ['Combo bắp nước', 'Thể loại', 'Người dùng']) expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: cinema.name })).toBeInTheDocument();
  });

  it('hides protected UI after a server rejection', async () => {
    fetchMock.mockResolvedValue(reply(403));
    openPortal();
    expect(await screen.findByRole('heading', { name: 'Không có quyền truy cập' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Quản trị' })).not.toBeInTheDocument();
  });

  it('redirects an expired session rejected by the server', async () => {
    fetchMock.mockResolvedValue(reply(401));
    openPortal();
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
  });

  it('offers a retry after a connection failure', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('network failed'));
    fetchMock.mockResolvedValueOnce(reply(200, { user, cinemas: [cinema] }));
    openPortal();
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Toàn hệ thống')).toBeInTheDocument();
  });

  it('hides another cinema when a manager enters its URL', async () => {
    fetchMock.mockResolvedValue(reply(200, { user: { ...user, role: 'manager', cinemaId: cinema.id }, cinemas: [cinema] }));
    openPortal('/admin/cinemas/10000000-0000-4000-8000-000000000002');
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy rạp' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('Creating a cinema', () => {
  const showModal = HTMLDialogElement.prototype.showModal;
  const created = { id: '10000000-0000-4000-8000-000000000009', name: 'Cinema Thủ Đức', address: '1 Võ Văn Ngân', city: 'Hồ Chí Minh', phone: null, isActive: true };

  beforeAll(() => { HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; });
  afterAll(() => { HTMLDialogElement.prototype.showModal = showModal; });

  function fill(dialog, values) {
    for (const [label, value] of Object.entries(values)) {
      fireEvent.change(dialog.getByLabelText(label), { target: { value } });
    }
  }

  it('lets an admin add a cinema and shows it without reloading the portal', async () => {
    fetchMock.mockImplementation(async (url, options) => (options.method === 'POST'
      ? new Response(JSON.stringify({ success: true, data: created }), { status: 201 })
      : reply(200, { user, cinemas: [cinema] })));
    openPortal('/admin/cinemas');

    fireEvent.click(await screen.findByRole('button', { name: 'Thêm cụm rạp' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Thêm cụm rạp' }));
    fill(dialog, { 'Tên cụm rạp': created.name, 'Địa chỉ': created.address, 'Thành phố': created.city });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Đã thêm cụm rạp Cinema Thủ Đức.');
    expect(screen.getByRole('heading', { name: 'Cinema Thủ Đức' })).toBeInTheDocument();
    const [, request] = fetchMock.mock.calls.find(([, options]) => options.method === 'POST');
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching('/cinemas$'), expect.objectContaining({
      method: 'POST', headers: expect.objectContaining({ Authorization: 'Bearer session-token' }),
    }));
    // An empty optional phone is left out instead of failing the API's length check.
    expect(JSON.parse(request.body)).toEqual({ name: created.name, address: created.address, city: created.city, isActive: true });
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/admin/context'))).toHaveLength(1);
  });

  it('validates required fields before calling the API', async () => {
    openPortal('/admin/cinemas');
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm cụm rạp' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Thêm cụm rạp' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu' }));

    expect(await dialog.findByText(/kiểm tra tên cụm rạp/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, options]) => options.method === 'POST')).toBe(false);
  });

  it('explains a duplicate cinema name', async () => {
    fetchMock.mockImplementation(async (url, options) => (options.method === 'POST'
      ? new Response(JSON.stringify({ success: false, error: { code: 'CINEMA_EXISTS', message: 'Slug cụm rạp đã tồn tại' } }), { status: 409 })
      : reply(200, { user, cinemas: [cinema] })));
    openPortal('/admin/cinemas');

    fireEvent.click(await screen.findByRole('button', { name: 'Thêm cụm rạp' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Thêm cụm rạp' }));
    fill(dialog, { 'Tên cụm rạp': cinema.name, 'Địa chỉ': cinema.address, 'Thành phố': cinema.city });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent('Đã có cụm rạp trùng tên');
  });

  it('does not offer cinema creation to managers', async () => {
    fetchMock.mockResolvedValue(reply(200, { user: { ...user, role: 'manager', cinemaId: cinema.id }, cinemas: [cinema] }));
    openPortal('/admin/cinemas');
    expect(await screen.findByRole('heading', { name: 'Rạp của tôi' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thêm cụm rạp' })).not.toBeInTheDocument();
  });
});

describe('Editing a cinema', () => {
  const showModal = HTMLDialogElement.prototype.showModal;
  beforeAll(() => { HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; });
  afterAll(() => { HTMLDialogElement.prototype.showModal = showModal; });

  const updated = { ...cinema, name: 'Cinema Bến Thành' };
  function serve(role = 'admin') {
    fetchMock.mockImplementation(async (url, options) => {
      if (options.method === 'PATCH') return reply(200, updated);
      if (url.endsWith('/admin/context')) return reply(200, { user: { ...user, role, cinemaId: role === 'manager' ? cinema.id : null }, cinemas: [cinema] });
      return reply(200, { ...cinema, phone: '02838220000', rooms: [] });
    });
  }

  it('prefills the saved phone and shows the new name everywhere', async () => {
    serve();
    openPortal(`/admin/cinemas/${cinema.id}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa cụm rạp' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Sửa cụm rạp' }));
    expect(dialog.getByLabelText('Số điện thoại (không bắt buộc)')).toHaveValue('02838220000');
    fireEvent.change(dialog.getByLabelText('Tên cụm rạp'), { target: { value: updated.name } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Đã lưu thay đổi.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: updated.name })).toBeInTheDocument();
    const [url, request] = fetchMock.mock.calls.find(([, options]) => options.method === 'PATCH');
    expect(url).toMatch(new RegExp(`/api/v1/cinemas/${cinema.id}$`));
    expect(JSON.parse(request.body)).toEqual({
      name: updated.name, address: cinema.address, city: cinema.city, phone: '02838220000', isActive: true,
    });
    fireEvent.click(screen.getByRole('link', { name: '← Danh sách rạp' }));
    expect(await screen.findByRole('heading', { name: updated.name })).toBeInTheDocument();
  });

  it('is not offered to a manager', async () => {
    serve('manager');
    openPortal(`/admin/cinemas/${cinema.id}`);
    expect(await screen.findByRole('heading', { name: cinema.name })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sửa cụm rạp' })).not.toBeInTheDocument();
  });
});
