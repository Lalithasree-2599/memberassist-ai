import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler } from '../api/client.js';
import { readSession, writeSession, clearSession } from './sessionStore.js';

const SESSION_EXPIRED = 'Your session has expired. Please log in again.';
const AuthContext = createContext(null);

// status: "checking" (validating a stored token), "authenticated" or "anonymous".
export function AuthProvider({ children }) {
  const [state, setState] = useState(() => {
    const stored = readSession();
    return stored ? { status: 'checking', session: stored } : { status: 'anonymous', session: null };
  });
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setUnauthorizedHandler((failure) => {
      setState({ status: 'anonymous', session: null });
      setNotice(failure.error === 'session_expired' ? SESSION_EXPIRED : '');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // On start, confirm a stored token with GET /auth/me. A 401 is handled above.
  useEffect(() => {
    const stored = readSession();
    if (!stored) return;
    let alive = true;
    api.me().then((res) => {
      if (!alive || readSession()?.access_token !== stored.access_token) return;
      if (res.ok) {
        const session = { ...stored, user: res.data.user, expires_at: res.data.expires_at };
        writeSession(session);
        setState({ status: 'authenticated', session });
      } else if (res.status !== 401) {
        // Server unreachable: keep the stored session; calls will show "Connection problem".
        setState({ status: 'authenticated', session: stored });
      }
    });
    return () => { alive = false; };
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await api.login(email, password);
    if (res.ok) {
      const { access_token, expires_at, user } = res.data;
      const session = { access_token, expires_at, user };
      writeSession(session);
      setNotice('');
      setState({ status: 'authenticated', session });
    }
    return res;
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setNotice('');
    setState({ status: 'anonymous', session: null });
  }, []);

  const value = useMemo(() => ({
    status: state.status,
    user: state.session?.user || null,
    sessionId: state.session?.access_token || null,
    notice,
    login,
    logout,
  }), [state, notice, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
