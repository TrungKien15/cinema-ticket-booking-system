import { createContext, useContext } from 'react';

export const AuthContext = createContext(null);

/** status is loading while restoring a session, then authenticated or anonymous. */
export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used within AuthProvider');
  return auth;
}
