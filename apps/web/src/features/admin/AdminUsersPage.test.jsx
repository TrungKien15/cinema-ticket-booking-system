import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminUsersPage } from './AdminUsersPage';

const cinema = { id: '10000000-0000-4000-8000-000000000001', name: 'Cinema HCM' };
const uuid = (n) => `20000000-0000-4000-8000-00000000000${n}`;
const base = {
  phoneNumber: '0912345678', cinemaId: null, cinemaName: null, status: 'active',
  emailVerifiedAt: '2026-12-01T03:00:00.000Z', createdAt: '2026-11-30T18:00:00.000Z',
};
const self = { ...base, id: uuid(1), fullName: 'Quản Trị', email: 'admin@example.test', role: 'admin' };
const customer = { ...base, id: uuid(2), fullName: 'Trần Khách', email: 'khach@example.test', role: 'customer' };
const locked = { ...base, id: uuid(3), fullName: 'Lê Nhân Viên', email: 'staff@example.test', role: 'staff', cinemaId: cinema.id, cinemaName: cinema.name, status: 'locked' };
const api = vi.fn();
const showModal = HTMLDialogElement.prototype.showModal;
let saveReply;

const reply = (status, body) => new Response(JSON.stringify(body), { status });
const lastQuery = () => Object.fromEntries(new URL(api.mock.calls.findLast(([, options]) => !options.method)[0]).searchParams);
const saves = () => api.mock.calls.filter(([, options]) => options.method === 'PATCH')
  .map(([url, options]) => ({ path: new URL(url).pathname, body: JSON.parse(options.body) }));

beforeAll(() => { HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; });
afterAll(() => { HTMLDialogElement.prototype.showModal = showModal; });
beforeEach(() => {
  saveReply = () => reply(200, { success: true, data: customer });
  api.mockReset().mockImplementation(async (url, options) => (options.method ? saveReply() : reply(200, {
    success: true, data: [self, customer, locked], meta: { page: 1, pageSize: 20, total: 3, totalPages: 1 },
  })));
  vi.stubGlobal('fetch', api);
});
afterEach(() => vi.unstubAllGlobals());

function openPage(path = '/admin/users', user = self) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}><Routes>
        <Route element={<Outlet context={{ user, cinemas: [cinema], accessToken: 'test-session' }} />}>
          <Route path="/admin/users" element={<AdminUsersPage />} />
        </Route>
      </Routes></MemoryRouter>
    </QueryClientProvider>
  );
}

async function openDialog(button, title) {
  fireEvent.click(await screen.findByRole('button', { name: button }));
  return within(screen.getByRole('dialog', { name: title }));
}

describe('Admin users page', () => {
  it('lists accounts with their role, cinema, status and Vietnam creation date', async () => {
    openPage();
    const row = within((await screen.findByText('staff@example.test')).closest('tr'));
    for (const text of ['Lê Nhân Viên', '0912345678', 'Nhân viên', 'Cinema HCM', 'Đã khóa', '01/12/2026']) {
      expect(row.getByText(text)).toBeInTheDocument();
    }
    expect(lastQuery()).toEqual({ page: '1', pageSize: '20', role: 'all', status: 'all' });
  });

  it('sends every filter and goes back to the first page', async () => {
    openPage('/admin/users?page=4');
    fireEvent.change(screen.getByLabelText('Vai trò'), { target: { value: 'staff' } });
    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'locked' } });
    fireEvent.change(screen.getByLabelText('Rạp'), { target: { value: cinema.id } });
    fireEvent.change(screen.getByLabelText('Tìm kiếm'), { target: { value: ' 0912 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }));
    await screen.findByText('staff@example.test');
    expect(lastQuery()).toEqual({ page: '1', pageSize: '20', role: 'staff', status: 'locked', cinemaId: cinema.id, q: '0912' });
  });

  it('makes a customer a staff member only with a cinema', async () => {
    openPage();
    const dialog = await openDialog('Phân quyền khach@example.test', 'Phân quyền');
    expect(dialog.queryByLabelText('Rạp làm việc')).not.toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText('Vai trò'), { target: { value: 'staff' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('Vui lòng chọn rạp làm việc.');
    expect(saves()).toHaveLength(0);

    fireEvent.change(dialog.getByLabelText('Rạp làm việc'), { target: { value: cinema.id } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText('Đã cập nhật quyền của khach@example.test.')).toBeInTheDocument();
    expect(saves()).toEqual([{ path: `/api/v1/admin/users/${customer.id}`, body: { role: 'staff', cinemaId: cinema.id } }]);
  });

  it('clears the cinema when staff become customers', async () => {
    openPage();
    const dialog = await openDialog('Phân quyền staff@example.test', 'Phân quyền');
    fireEvent.change(dialog.getByLabelText('Vai trò'), { target: { value: 'customer' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0].body).toEqual({ role: 'customer', cinemaId: null });
  });

  it('locks an account only after confirmation, and unlocks a locked one', async () => {
    openPage();
    let dialog = await openDialog('Khóa khach@example.test', 'Khóa tài khoản');
    expect(saves()).toHaveLength(0);
    fireEvent.click(dialog.getByRole('button', { name: 'Khóa' }));
    expect(await screen.findByText('Đã khóa khach@example.test.')).toBeInTheDocument();

    dialog = await openDialog('Mở khóa staff@example.test', 'Mở khóa tài khoản');
    fireEvent.click(dialog.getByRole('button', { name: 'Mở khóa' }));
    expect(await screen.findByText('Đã mở khóa staff@example.test.')).toBeInTheDocument();
    expect(saves().map(({ body }) => body)).toEqual([{ status: 'locked' }, { status: 'active' }]);
  });

  it('offers no actions on the admin’s own account', async () => {
    openPage();
    const row = within((await screen.findByText('admin@example.test')).closest('tr'));
    expect(row.getByText('Tài khoản của bạn')).toBeInTheDocument();
    expect(row.queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps the dialog open with the reason when the API refuses', async () => {
    saveReply = () => reply(422, { success: false, error: { code: 'INVALID_CINEMA', message: 'Cụm rạp được gán không tồn tại.' } });
    openPage();
    const dialog = await openDialog('Khóa khach@example.test', 'Khóa tài khoản');
    fireEvent.click(dialog.getByRole('button', { name: 'Khóa' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Cụm rạp được gán không tồn tại.');
    expect(dialog.getByRole('button', { name: 'Khóa' })).toBeEnabled();
  });

  it('is closed to managers', () => {
    openPage('/admin/users', { ...self, role: 'manager', cinemaId: cinema.id });
    expect(screen.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeInTheDocument();
    expect(api).not.toHaveBeenCalled();
  });
});
