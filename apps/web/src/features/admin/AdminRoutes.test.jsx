import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
    expect(screen.getByRole('link', { name: 'Cụm rạp' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching('/admin/context$'), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer session-token' }), cache: 'no-store',
    }));
  });

  it('shows only the manager cinema and manager navigation', async () => {
    fetchMock.mockResolvedValue(reply(200, { user: { ...user, role: 'manager', cinemaId: cinema.id }, cinemas: [cinema] }));
    openPortal('/admin/cinemas');
    expect(await screen.findByRole('link', { name: 'Rạp của tôi' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Cụm rạp' })).not.toBeInTheDocument();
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
