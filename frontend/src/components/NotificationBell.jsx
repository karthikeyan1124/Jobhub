import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, CheckCheck } from 'lucide-react';
import { apiFetch } from '../api';
import { normalizeRole } from './RoleGuard';

export default function NotificationBell({ user }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchUnreadCount = () => {
    if (!user) return;
    apiFetch('/api/notifications/unread-count')
      .then((res) => setUnreadCount(Number(res?.count || 0)))
      .catch(() => {});
  };

  useEffect(() => {
    fetchUnreadCount();
  }, [user]);

  const toggleOpen = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      setLoading(true);
      setError('');
      try {
        const list = await apiFetch('/api/notifications');
        setItems(Array.isArray(list) ? list : []);
      } catch {
        setError(t('notifications.error'));
      } finally {
        setLoading(false);
      }
    }
  };

  const resolveSafeRoute = (n) => {
    const role = normalizeRole(user?.role);
    if (role === 'ADMIN') return '/admin/dashboard';
    if (role === 'EMPLOYER') return '/employer/dashboard';
    if (n?.type === 'LEARNING') return '/student/videos';
    return '/student/applications';
  };

  const handleItemClick = async (n) => {
    if (!n.read) {
      try {
        await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PUT' });
        setItems((prev) => prev.map((it) => (it.id === n.id ? { ...it, read: true } : it)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {}
    }
    setOpen(false);
    navigate(resolveSafeRoute(n));
  };

  const handleMarkAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'PUT' });
      setItems((prev) => prev.map((it) => ({ ...it, read: true })));
      setUnreadCount(0);
    } catch {}
  };

  if (!user) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={t('notifications.title')}
        className="relative rounded-full border border-slate-700 bg-slate-900/90 p-2 text-slate-200 hover:border-slate-500 transition"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-extrabold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl glass-panel border border-slate-700 p-3.5 shadow-2xl z-50 space-y-2.5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-bold text-white">{t('notifications.title')}</span>
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 hover:underline"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>{t('notifications.markAllRead')}</span>
            </button>
          </div>

          {loading && <div className="py-4 text-center text-slate-400">{t('notifications.loading')}</div>}
          {error && <div className="rounded-xl bg-rose-500/15 p-2.5 text-rose-300">{error}</div>}
          {!loading && !error && items.length === 0 && (
            <div className="py-4 text-center text-slate-400">{t('notifications.empty')}</div>
          )}

          {!loading && !error && items.length > 0 && (
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {items.slice(0, 15).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleItemClick(n)}
                  className={`w-full text-left rounded-xl p-2.5 border transition ${
                    n.read
                      ? 'bg-slate-900/50 border-slate-800 text-slate-300'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold truncate">{n.title}</span>
                    {!n.read && <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{n.message}</div>
                  {n.createdAt && (
                    <div className="text-[10px] text-slate-500 mt-1">{String(n.createdAt).slice(0, 16).replace('T', ' ')}</div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
