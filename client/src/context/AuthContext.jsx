import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../lib/api.js';
import { useToast } from './ToastContext.jsx';
import { getLang, translate } from '../i18n/index.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  const refreshMe = useCallback(async () => {
    try {
      const data = await api.me();
      setUser(data.user);
      setStats(data.stats);
      return data.user;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setStats(null);
      }
      return null;
    }
  }, []);

  // initial session check
  useEffect(() => {
    let alive = true;
    (async () => {
      await refreshMe();
      if (alive) setLoading(false);
    })();
    api.googleStatus().then((d) => { if (alive) setGoogleEnabled(Boolean(d?.enabled)); }).catch(() => {});
    return () => { alive = false; };
  }, [refreshMe]);

  const login = useCallback(async (identifier, password) => {
    const data = await api.login({ identifier, password });
    setUser(data.user);
    // fetch stats in the background
    api.me().then((d) => setStats(d.stats)).catch(() => {});
    return data.user;
  }, []);

  const register = useCallback(async ({ username, email, password, displayName }) => {
    const data = await api.register({ username, email, password, displayName });
    setUser(data.user);
    setStats({ favorites: 0, playlists: 0, history: 0 });
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try { await api.logout(); } catch { /* clearing local state regardless */ }
    setUser(null);
    setStats(null);
    toast.info(translate(getLang(), 'auth.logoutSuccess'));
  }, [toast]);

  const updateProfile = useCallback(async (payload) => {
    const data = await api.updateMe(payload);
    setUser(data.user);
    return data.user;
  }, []);

  const value = useMemo(() => ({
    user,
    stats,
    loading,
    googleEnabled,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'admin',
    login,
    register,
    logout,
    updateProfile,
    refreshMe,
    setStats,
  }), [user, stats, loading, googleEnabled, login, register, logout, updateProfile, refreshMe]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
