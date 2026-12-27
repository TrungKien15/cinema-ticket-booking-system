import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from './AuthContext';
import { login, logout, refreshAccessToken } from './authApi';

const REFRESH_LEAD_MS = 30_000;

function createSession(accessToken) {
  let claims = {};
  try {
    // The browser reads the claims only to schedule the refresh and to pick which links to show.
    // The API validates the JWT and decides what the account may do.
    const payload = accessToken.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
    claims = JSON.parse(atob(payload)) ?? {};
  } catch {
    // Treat an access token that is not a JWT as opaque.
  }
  const expiresAt = Number.isFinite(claims.exp) ? claims.exp * 1000 : null;

  if (expiresAt !== null && expiresAt <= Date.now()) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng thử lại.');
  }
  return { accessToken, expiresAt, userId: claims.sub ?? null, role: claims.role ?? null };
}

export function AuthProvider({ children }) {
  // undefined until the first refresh settles, then the session or null.
  const [session, setSession] = useState(undefined);
  const status = session === undefined ? 'loading' : session ? 'authenticated' : 'anonymous';
  const refreshInFlight = useRef(null);
  const signInInFlight = useRef(null);
  const signOutInFlight = useRef(null);

  const refreshSession = useCallback(function refreshSession() {
    if (refreshInFlight.current) return refreshInFlight.current;

    // A successful sign-in replaces the session that prompted the refresh.
    if (signInInFlight.current) return signInInFlight.current.catch(() => refreshSession());

    // The current session stays in place meanwhile: dropping it would unmount the page and any open form.
    refreshInFlight.current = refreshAccessToken()
      .then((accessToken) => createSession(accessToken))
      .catch(() => null)
      .then(setSession)
      .finally(() => { refreshInFlight.current = null; });
    return refreshInFlight.current;
  }, []);

  const signIn = useCallback(async (credentials) => {
    if (signInInFlight.current) throw new Error('Đang xử lý một yêu cầu đăng nhập.');

    const request = (async () => {
      // Let the in-flight refresh settle its cookie before login can replace it.
      await refreshInFlight.current;
      const accessToken = await login(credentials);
      setSession(createSession(accessToken));
    })().finally(() => { signInInFlight.current = null; });
    signInInFlight.current = request;
    return request;
  }, []);

  const signOut = useCallback(() => {
    if (signOutInFlight.current) return signOutInFlight.current;

    const request = (async () => {
      // A refresh or sign-in still in flight would restore the session after logout.
      await Promise.allSettled([refreshInFlight.current, signInInFlight.current]);
      try {
        await logout();
      } catch {
        // Sign out locally even when the API cannot be reached.
      }
      setSession(null);
    })().finally(() => { signOutInFlight.current = null; });
    signOutInFlight.current = request;
    return request;
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (session?.expiresAt == null) return;

    // Refresh a little early, so that requests made meanwhile still carry a valid token.
    const remaining = session.expiresAt - Date.now();
    const delay = Math.min(Math.max(remaining - REFRESH_LEAD_MS, remaining / 2), 2_147_483_647);
    const timer = setTimeout(refreshSession, delay);
    return () => clearTimeout(timer);
  }, [session, refreshSession]);

  const auth = useMemo(() => ({
    status,
    isAuthenticated: status === 'authenticated',
    accessToken: session?.accessToken ?? null,
    userId: session?.userId ?? null,
    role: session?.role ?? null,
    signIn,
    signOut,
  }), [status, session, signIn, signOut]);

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}
