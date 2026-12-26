import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './AuthProvider';
import { useAuth } from './AuthContext';

const fetchMock = vi.fn();
const credentials = { email: 'nghia@example.com', password: 'Cinema2026' };

function reply(accessToken, status = 200) {
  return new Response(JSON.stringify({ success: status === 200, data: { accessToken } }), { status });
}

function sessionStatus() {
  return screen.getByRole('status');
}

function SessionProbe() {
  const { status, accessToken, isAuthenticated, signIn, signOut } = useAuth();
  return (
    <>
      <output>{`${status}:${isAuthenticated}:${accessToken ?? ''}`}</output>
      <button type="button" onClick={() => void signIn(credentials)}>Đăng nhập</button>
      <button type="button" onClick={() => void signOut()}>Đăng xuất</button>
    </>
  );
}

function renderSession() {
  return render(
    <StrictMode>
      <AuthProvider>
        <SessionProbe />
      </AuthProvider>
    </StrictMode>
  );
}

function tokenWithExpiry(expiresAt) {
  const payload = btoa(JSON.stringify({ exp: expiresAt / 1000 })).replace(/=+$/, '');
  return `header.${payload}.signature`;
}

describe('AuthProvider', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('restores the session from the cookie once under StrictMode', async () => {
    let finishRefresh;
    fetchMock.mockImplementation(() => new Promise((resolve) => { finishRefresh = resolve; }));
    renderSession();

    expect(sessionStatus()).toHaveTextContent('loading:false:');
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(expect.stringMatching('/auth/refresh$'), {
      method: 'POST',
      credentials: 'include',
      signal: expect.any(AbortSignal),
    });

    await act(async () => finishRefresh(reply('restored-access-token')));
    expect(sessionStatus()).toHaveTextContent('authenticated:true:restored-access-token');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('enters the anonymous state when the cookie is missing or expired', async () => {
    fetchMock.mockResolvedValue(reply(undefined, 401));
    renderSession();
    expect(await screen.findByText('anonymous:false:')).toBeInTheDocument();
  });

  it('settles as anonymous on a network error', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    renderSession();
    expect(await screen.findByText('anonymous:false:')).toBeInTheDocument();
  });

  it('rejects a successful response with a missing access token', async () => {
    fetchMock.mockResolvedValue(reply(undefined));
    renderSession();
    expect(await screen.findByText('anonymous:false:')).toBeInTheDocument();
  });

  it('waits for the initial refresh before issuing login', async () => {
    let finishRefresh;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { finishRefresh = resolve; }));
    fetchMock.mockResolvedValueOnce(reply('signed-in-access-token'));
    renderSession();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => finishRefresh(reply('previous-access-token')));
    expect(fetchMock).toHaveBeenNthCalledWith(2, expect.stringMatching('/auth/login$'), expect.objectContaining({
      credentials: 'include',
      body: JSON.stringify(credentials),
    }));
    expect(sessionStatus()).toHaveTextContent('authenticated:true:signed-in-access-token');
  });

  it('obtains a fresh access token when a JWT expires while the app stays open', async () => {
    vi.useFakeTimers();
    const currentAccessToken = tokenWithExpiry(Date.now() + 5_000);
    fetchMock.mockResolvedValueOnce(reply(currentAccessToken));
    fetchMock.mockResolvedValueOnce(reply('rotated-access-token'));
    await act(async () => { renderSession(); });

    expect(sessionStatus()).toHaveTextContent(`authenticated:true:${currentAccessToken}`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });

    expect(sessionStatus()).toHaveTextContent('authenticated:true:rotated-access-token');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the session in place while the token is being replaced', async () => {
    vi.useFakeTimers();
    const currentAccessToken = tokenWithExpiry(Date.now() + 900_000);
    let finishRefresh;
    fetchMock.mockResolvedValueOnce(reply(currentAccessToken));
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { finishRefresh = resolve; }));
    await act(async () => { renderSession(); });

    // Shortly before the token expires, so that requests made meanwhile are still accepted.
    await act(async () => { await vi.advanceTimersByTimeAsync(870_000); });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sessionStatus()).toHaveTextContent(`authenticated:true:${currentAccessToken}`);

    await act(async () => finishRefresh(reply('rotated-access-token')));
    expect(sessionStatus()).toHaveTextContent('authenticated:true:rotated-access-token');
  });

  it('clears the expired session when rotation fails', async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValueOnce(reply(tokenWithExpiry(Date.now() + 5_000)));
    fetchMock.mockResolvedValueOnce(reply(undefined, 401));
    await act(async () => { renderSession(); });
    expect(sessionStatus()).toHaveTextContent('authenticated:true:');

    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(sessionStatus()).toHaveTextContent('anonymous:false:');
  });

  it('discards an already expired JWT without continuing to refresh', async () => {
    fetchMock.mockResolvedValueOnce(reply(tokenWithExpiry(Date.now() - 5_000)));
    renderSession();

    expect(await screen.findByText('anonymous:false:')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('revokes the refresh cookie and clears the session on sign-out', async () => {
    fetchMock.mockResolvedValueOnce(reply('restored-access-token'));
    fetchMock.mockResolvedValueOnce(reply(undefined));
    renderSession();
    expect(await screen.findByText('authenticated:true:restored-access-token')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect(await screen.findByText('anonymous:false:')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(2, expect.stringMatching('/auth/logout$'), {
      method: 'POST',
      credentials: 'include',
      signal: expect.any(AbortSignal),
    });
  });

  it('still signs out locally when the logout request fails', async () => {
    fetchMock.mockResolvedValueOnce(reply('restored-access-token'));
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    renderSession();
    expect(await screen.findByText('authenticated:true:restored-access-token')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect(await screen.findByText('anonymous:false:')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('waits for a pending refresh so it cannot restore the session after sign-out', async () => {
    let finishRefresh;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { finishRefresh = resolve; }));
    fetchMock.mockResolvedValueOnce(reply(undefined));
    renderSession();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => finishRefresh(reply('restored-access-token')));
    expect(await screen.findByText('anonymous:false:')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(2, expect.stringMatching('/auth/logout$'), expect.anything());
  });
});
