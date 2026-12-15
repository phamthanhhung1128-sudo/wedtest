import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const NotificationContext = createContext(null);

/**
 * In-app notification feed for the topbar bell (distinct from ephemeral toasts).
 * Notifications are kept in memory for the session; the bell shows an unread dot.
 */
export function NotificationProvider({ children }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);

  const push = useCallback((notification) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((list) => [{ id, read: false, createdAt: new Date().toISOString(), ...notification }, ...list].slice(0, 30));
  }, []);

  const markAllRead = useCallback(() => setItems((list) => list.map((n) => ({ ...n, read: true }))), []);
  const clear = useCallback(() => setItems([]), []);
  const remove = useCallback((id) => setItems((list) => list.filter((n) => n.id !== id)), []);

  const unread = useMemo(() => items.filter((n) => !n.read).length, [items]);

  const value = useMemo(() => ({ items, unread, open, setOpen, push, markAllRead, clear, remove }), [items, unread, open, push, markAllRead, clear, remove]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
