import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { router } from '@/routes';

const fetchMock = vi.fn();
const refreshMock = vi.fn();
const credentials = { email: 'nghia@example.com', password: 'Cinema2026' };

function reply(status, payload) {
  return new Response(JSON.stringify(payload), { status });
}

async function openPage(path) {
  await act(() => router.navigate(path));
  render(<App />);
  return within(screen.getByRole('main'));
}

function fillLogin(form) {
  fireEvent.change(form.getByLabelText('Email'), { target: { value: credentials.email } });
  fireEvent.change(form.getByLabelText('Mật khẩu'), { target: { value: credentials.password } });
}

function expectRequest(path, data) {
  expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(`/auth/${path}$`), expect.objectContaining({
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify(data),
  }));
}

describe('Authentication routes', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    refreshMock.mockReset().mockImplementation(async () => reply(401, { success: false }));
    vi.stubGlobal('fetch', (url, options) => url.endsWith('/auth/refresh')
      ? refreshMock(url, options)
      : fetchMock(url, options));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('links from login to registration', async () => {
    const form = await openPage('/login');
    fireEvent.click(form.getByRole('link', { name: 'Tạo tài khoản' }));
    expect(await form.findByRole('heading', { name: 'Đăng ký' })).toBeInTheDocument();
  });

  it('restores the signed-in indicator when a returning user opens the app', async () => {
    refreshMock.mockResolvedValueOnce(reply(200, { success: true, data: { accessToken: 'returning-session' } }));
    await openPage('/');

    expect(await screen.findByRole('button', { name: 'Đăng xuất' })).toBeInTheDocument();
    expect(refreshMock).toHaveBeenCalledExactlyOnceWith(expect.stringMatching('/auth/refresh$'), expect.objectContaining({
      method: 'POST',
      credentials: 'include',
    }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('signs out from the header and returns to the home page', async () => {
    refreshMock.mockResolvedValueOnce(reply(200, { success: true, data: { accessToken: 'returning-session' } }));
    fetchMock.mockImplementation(async (url) => url.endsWith('/auth/logout')
      ? reply(200, { success: true, data: { loggedOut: true } })
      : reply(404, { success: false }));
    await openPage('/lookup');

    fireEvent.click(await screen.findByRole('button', { name: 'Đăng xuất' }));

    expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching('/auth/logout$'), expect.objectContaining({
      method: 'POST',
      credentials: 'include',
    }));
  });

  it('validates login before making a request', async () => {
    const form = await openPage('/login');
    fireEvent.click(form.getByRole('button', { name: 'Đăng nhập' }));
    expect(await form.findByText('Email không hợp lệ')).toBeInTheDocument();
    expect(form.getByText('Vui lòng nhập mật khẩu')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('signs in with the backend and shows the signed-in state', async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true, data: { accessToken: 'test-token' } }));
    const form = await openPage('/login');
    fillLogin(form);
    fireEvent.click(form.getByRole('button', { name: 'Đăng nhập' }));

    expect(await screen.findByRole('button', { name: 'Đăng xuất' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expectRequest('login', credentials);
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  const sessionFor = (role) => `header.${btoa(JSON.stringify({ sub: 'user-1', role }))}.signature`;

  it.each([
    ['admin', '/admin', 'Quản trị'],
    ['manager', '/admin', 'Quản trị'],
    ['staff', '/staff/check-in', 'Soát vé'],
  ])('sends %s to %s after signing in, and links there from the header', async (role, path, label) => {
    fetchMock.mockResolvedValue(reply(200, { success: true, data: { accessToken: sessionFor(role) } }));
    const form = await openPage('/login');
    fillLogin(form);
    fireEvent.click(form.getByRole('button', { name: 'Đăng nhập' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(path));

    await act(() => router.navigate('/lookup'));
    expect(await screen.findByRole('link', { name: label })).toHaveAttribute('href', path);
  });

  it('brings a customer back to the page where they chose to sign in', async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true, data: { accessToken: sessionFor('customer') } }));
    await openPage('/lookup');
    fireEvent.click(await screen.findByRole('link', { name: 'Đăng nhập' }));
    const form = within(screen.getByRole('main'));
    await form.findByRole('heading', { name: 'Đăng nhập' });
    fillLogin(form);
    fireEvent.click(form.getByRole('button', { name: 'Đăng nhập' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/lookup'));
    expect(screen.queryByRole('link', { name: /Quản trị|Soát vé/ })).not.toBeInTheDocument();
  });

  it('reports rejected credentials and enables retry', async () => {
    fetchMock.mockResolvedValue(reply(401, { success: false }));
    const form = await openPage('/login');
    fillLogin(form);
    fireEvent.click(form.getByRole('button', { name: 'Đăng nhập' }));
    expect(await form.findByRole('alert')).toHaveTextContent('Email hoặc mật khẩu không đúng.');
    expect(form.getByRole('button', { name: 'Đăng nhập' })).toBeEnabled();
  });

  it('tells a locked user apart from a wrong password', async () => {
    fetchMock.mockResolvedValue(reply(403, { success: false, error: { code: 'ACCOUNT_LOCKED', message: 'x' } }));
    const form = await openPage('/login');
    fillLogin(form);
    fireEvent.click(form.getByRole('button', { name: 'Đăng nhập' }));
    expect(await form.findByRole('alert')).toHaveTextContent('Tài khoản đã bị khóa.');
  });

  it('rejects an incomplete login response', async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true, data: {} }));
    const form = await openPage('/login');
    fillLogin(form);
    fireEvent.click(form.getByRole('button', { name: 'Đăng nhập' }));
    expect(await form.findByRole('alert')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('checks the shared registration password rules', async () => {
    const form = await openPage('/register');
    fireEvent.change(form.getByLabelText('Mật khẩu'), { target: { value: 'short' } });
    fireEvent.click(form.getByRole('button', { name: 'Đăng ký' }));
    expect(await form.findByText('Mật khẩu phải có ít nhất 8 ký tự')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('omits a blank optional phone number and confirms that email needs verification', async () => {
    fetchMock.mockResolvedValue(reply(201, { success: true }));
    const form = await openPage('/register');
    fillLogin(form);
    fireEvent.change(form.getByLabelText('Họ và tên'), { target: { value: ' Hoàng Trọng Nghĩa ' } });
    fireEvent.click(form.getByRole('button', { name: 'Đăng ký' }));

    expect(await form.findByRole('heading', { name: 'Kiểm tra email' })).toBeInTheDocument();
    expect(form.getByText(credentials.email)).toBeInTheDocument();
    expectRequest('register', { ...credentials, fullName: 'Hoàng Trọng Nghĩa' });
  });

  it('requires a verification token', async () => {
    const form = await openPage('/verify-email');
    expect(form.getByText('Liên kết xác thực email không hợp lệ.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('verifies only after confirmation and returns to login', async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true }));
    const form = await openPage('/verify-email?token=email-token');
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(form.getByRole('button', { name: 'Xác thực email' }));

    expect(await form.findByRole('status')).toHaveTextContent('Email đã được xác thực.');
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toBe('');
    expectRequest('verify-email', { token: 'email-token' });
  });

  it('shows when a verification link has expired', async () => {
    fetchMock.mockResolvedValue(reply(410, { success: false }));
    const form = await openPage('/verify-email?token=expired-token');
    fireEvent.click(form.getByRole('button', { name: 'Xác thực email' }));
    expect(await form.findByRole('alert')).toHaveTextContent('Liên kết xác thực đã hết hạn hoặc không hợp lệ.');
    expect(router.state.location.pathname).toBe('/verify-email');
  });

  it('asks for a reset link without saying whether the email has an account', async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true, data: { message: 'x' } }));
    const form = await openPage('/login');
    fireEvent.click(form.getByRole('link', { name: 'Quên mật khẩu?' }));
    expect(await form.findByRole('heading', { name: 'Quên mật khẩu' })).toBeInTheDocument();
    fireEvent.change(form.getByLabelText('Email'), { target: { value: ` ${credentials.email} ` } });
    fireEvent.click(form.getByRole('button', { name: 'Gửi liên kết' }));

    expect(await form.findByRole('heading', { name: 'Kiểm tra email' })).toBeInTheDocument();
    expect(form.getByText(/^Nếu/)).toHaveTextContent(`Nếu ${credentials.email} đã có tài khoản`);
    expectRequest('forgot-password', { email: credentials.email });
  });

  function fillNewPassword(form, password, confirmation = password) {
    fireEvent.change(form.getByLabelText('Mật khẩu mới'), { target: { value: password } });
    fireEvent.change(form.getByLabelText('Nhập lại mật khẩu mới'), { target: { value: confirmation } });
    fireEvent.click(form.getByRole('button', { name: 'Đặt lại mật khẩu' }));
  }

  it('requires a reset token', async () => {
    const form = await openPage('/reset-password');
    expect(form.getByText('Liên kết đặt lại mật khẩu không hợp lệ.')).toBeInTheDocument();
    expect(form.queryByLabelText('Mật khẩu mới')).not.toBeInTheDocument();
  });

  it('checks the new password before sending it', async () => {
    const form = await openPage('/reset-password?token=reset-token');
    fillNewPassword(form, 'Cinema2027', 'Cinema2028');
    expect(await form.findByText('Mật khẩu nhập lại không khớp')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('resets the password and returns to login', async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true, data: { passwordReset: true } }));
    const form = await openPage('/reset-password?token=reset-token');
    fillNewPassword(form, 'Cinema2027');
    expect(await form.findByRole('status')).toHaveTextContent('Đã đổi mật khẩu.');
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toBe('');
    expectRequest('reset-password', { token: 'reset-token', newPassword: 'Cinema2027' });
  });

  it('ends a session that is open in this browser after a reset', async () => {
    refreshMock.mockResolvedValueOnce(reply(200, { success: true, data: { accessToken: 'returning-session' } }));
    fetchMock.mockImplementation(async () => reply(200, { success: true, data: {} }));
    const form = await openPage('/reset-password?token=reset-token');
    await screen.findByRole('button', { name: 'Đăng xuất' });
    fillNewPassword(form, 'Cinema2027');
    expect(await form.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đăng xuất' })).not.toBeInTheDocument();
  });

  it('offers another link when the reset link has expired', async () => {
    fetchMock.mockResolvedValue(reply(410, { success: false, error: { code: 'TOKEN_EXPIRED' } }));
    const form = await openPage('/reset-password?token=expired-token');
    fillNewPassword(form, 'Cinema2027');
    expect(await form.findByRole('alert')).toHaveTextContent('Liên kết đặt lại mật khẩu đã hết hạn hoặc không hợp lệ.');
    expect(form.getByRole('link', { name: 'Gửi lại liên kết khác' })).toHaveAttribute('href', '/forgot-password');
  });
});
