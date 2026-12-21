import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { AuthContext } from './AuthContext';
import { login, logout, refreshAccessToken } from './authApi';

const loading = { status: 'loading', session: null };

function authReducer(state, action) {
  switch (action.type) {
    case 'restore':
      return loading;
    case 'resolve':
      return {
        status: action.session ? 'authenticated' : 'anonymous',
        session: action.session,
      };
    default:
      return state;
  }
}

function createSession(accessToken) {
  let expiresAt = null;
  try {
    // The browser reads exp only to schedule refresh. The API validates the JWT.
    const payload = accessToken.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(payload));
    if (Number.isFinite(exp)) expiresAt = exp * 1000;
  } catch {
    // Treat an access token without an expiry as opaque.
  }

  if (expiresAt !== null && expiresAt <= Date.now()) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng thử lại.');
  }
  return { accessToken, expiresAt };
}

export function AuthProvider({ children }) {
  const [{ status, session }, dispatch] = useReducer(authReducer, loading);
  const refreshInFlight = useRef(null);
  const signInInFlight = useRef(null);
  const signOutInFlight = useRef(null);

  const refreshSession = useCallback(function refreshSession() {
    if (refreshInFlight.current) return refreshInFlight.current;

    // A successful sign-in replaces the session that prompted the refresh.
    if (signInInFlight.current) return signInInFlight.current.catch(() => refreshSession());

    dispatch({ type: 'restore' });
    refreshInFlight.current = refreshAccessToken()
      .then((accessToken) => createSession(accessToken))
      .catch(() => null)
      .then((session) => dispatch({ type: 'resolve', session }))
      .finally(() => { refreshInFlight.current = null; });
    return refreshInFlight.current;
  }, []);

  const signIn = useCallback(async (credentials) => {
    if (signInInFlight.current) throw new Error('Đang xử lý một yêu cầu đăng nhập.');

    const request = (async () => {
      // Let the in-flight refresh settle its cookie before login can replace it.
      await refreshInFlight.current;
      const accessToken = await login(credentials);
      dispatch({ type: 'resolve', session: createSession(accessToken) });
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
      dispatch({ type: 'resolve', session: null });
    })().finally(() => { signOutInFlight.current = null; });
    signOutInFlight.current = request;
    return request;
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (session?.expiresAt == null) return;

    const delay = Math.min(session.expiresAt - Date.now(), 2_147_483_647);
    const timer = setTimeout(refreshSession, delay);
    return () => clearTimeout(timer);
  }, [session, refreshSession]);

  const auth = useMemo(() => ({
    status,
    isAuthenticated: status === 'authenticated',
    accessToken: session?.accessToken ?? null,
    signIn,
    signOut,
  }), [status, session, signIn, signOut]);

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}
