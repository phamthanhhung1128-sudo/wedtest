import { useCallback, useState } from 'react';
import { Trash2, ShieldCheck, ShieldOff, UserCheck, UserX, Users, Ban } from 'lucide-react';
import { useI18n } from '../../i18n/index.js';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { EmptyState, LoadingState, ErrorState, Avatar } from '../../components/ui.jsx';
import {
  AdminPageHead, AdminToolbar, AdminPager, AdminDeleteDialog, useAdminList, useDebounced,
} from '../../components/admin/AdminShared.jsx';

export default function AdminUsers() {
  const { t, lang } = useI18n();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const toast = useToast();
  const { user: me } = useAuth();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 300);
  const [role, setRole] = useState('');
  const [deleting, setDeleting] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const fetcher = useCallback((p) => api.adminUsers({ q: dq, role, page: p, limit: 20 }), [dq, role]);
  const list = useAdminList(fetcher, [dq, role]);
  const pages = Math.max(1, Math.ceil((list.total || 0) / (list.limit || 20)));

  const patch = async (u, payload, okKey) => {
    setBusyId(u.id);
    try {
      await api.adminUpdateUser(u.id, payload);
      toast.success(t(okKey));
      list.reload();
    } catch (err) { toast.apiError(err); } finally { setBusyId(null); }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await api.adminDeleteUser(deleting.id);
      toast.success(t('admin.users.deleted'));
      setDeleting(null);
      list.reload();
    } catch (err) { toast.apiError(err); setDeleting(null); }
  };

  const rows = list.items;

  return (
    <div className="admin-page">
      <AdminPageHead title={t('admin.users.title')} />

      <AdminToolbar q={q} onQ={setQ} placeholder={t('admin.users.searchPlaceholder')} count={list.total}>
        <select className="select select-sm" value={role} onChange={(e) => setRole(e.target.value)} aria-label={t('admin.playlists.colOwner')}>
          <option value="">{t('admin.users.filterAll')}</option>
          <option value="admin">{t('admin.users.filterAdmin')}</option>
          <option value="user">{t('admin.users.filterUser')}</option>
        </select>
      </AdminToolbar>

      {list.loading && !rows.length ? <LoadingState /> : list.error ? <ErrorState description={t(`errors.${list.error}`, { fallback: t('errors.generic') })} onRetry={list.reload} /> : !rows.length ? <EmptyState icon={Users} title={t('admin.common.noItems')} /> : (
        <div className="admin-table-wrap glass">
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin.users.colUser')}</th>
                  <th>{t('admin.users.colRole')}</th>
                  <th>{t('admin.users.colStatus')}</th>
                  <th>{t('admin.users.colJoined')}</th>
                  <th>{t('admin.users.colActivity')}</th>
                  <th className="actions">{t('admin.common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => {
                  const isSelf = u.id === me?.id;
                  const isAdminUser = u.role === 'admin';
                  const active = u.isActive !== false;
                  return (
                    <tr key={u.id} className={active ? '' : 'is-disabled'}>
                      <td>
                        <div className="admin-cell-main">
                          <Avatar src={u.avatarUrl} name={u.displayName || u.username} size={38} />
                          <div className="grow">
                            <div className="admin-cell-title truncate">{u.displayName || u.username} {isSelf ? <span className="badge badge-blue">{t('admin.users.you')}</span> : null}</div>
                            <div className="admin-cell-sub truncate">@{u.username} · {u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${isAdminUser ? '' : 'badge-muted'}`}>
                          {isAdminUser ? <ShieldCheck size={12} aria-hidden="true" /> : null} {isAdminUser ? t('admin.users.roleAdmin') : t('admin.users.roleUser')}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${active ? 'badge-green' : 'badge-pink'}`}>{active ? t('admin.users.active') : t('admin.users.disabled')}</span>
                      </td>
                      <td>{u.createdAt ? formatDate(u.createdAt, locale) : '—'}</td>
                      <td>
                        <div className="admin-activity">
                          <span title={t('nav.favorites')}>❤ {u.favoritesCount ?? 0}</span>
                          <span title={t('nav.myPlaylists')}>☰ {u.playlistsCount ?? 0}</span>
                          <span title={t('nav.recentlyPlayed')}>▶ {u.historyCount ?? 0}</span>
                        </div>
                      </td>
                      <td className="actions">
                        <div className="admin-row-actions">
                          <button
                            type="button"
                            className={`icon-btn sm ${isAdminUser ? '' : 'is-accent'}`}
                            disabled={isSelf || isAdminUser || busyId === u.id}
                            onClick={() => patch(u, { role: 'admin' }, 'admin.users.roleUpdated')}
                            title={isSelf || isAdminUser ? t('admin.users.makeUser') : t('admin.users.makeAdmin')}
                            aria-label={t('admin.users.makeAdmin')}
                          ><ShieldCheck size={15} /></button>
                          <button
                            type="button"
                            className="icon-btn sm"
                            disabled={isSelf || !isAdminUser || busyId === u.id}
                            onClick={() => patch(u, { role: 'user' }, 'admin.users.roleUpdated')}
                            title={t('admin.users.makeUser')}
                            aria-label={t('admin.users.makeUser')}
                          ><ShieldOff size={15} /></button>
                          <button
                            type="button"
                            className={`icon-btn sm ${active ? '' : 'is-accent'}`}
                            disabled={isSelf || busyId === u.id}
                            onClick={() => patch(u, { isActive: !active }, 'admin.users.statusUpdated')}
                            title={active ? t('admin.users.disable') : t('admin.users.enable')}
                            aria-label={active ? t('admin.users.disable') : t('admin.users.enable')}
                          >{active ? <UserX size={15} /> : <UserCheck size={15} />}</button>
                          <button
                            type="button"
                            className="icon-btn sm danger-ghost"
                            disabled={isSelf}
                            onClick={() => setDeleting(u)}
                            title={isSelf ? t('admin.users.deleteUser') : t('admin.users.deleteUser')}
                            aria-label={t('admin.users.deleteUser')}
                          ><Trash2 size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AdminPager page={list.page} pages={pages} onPage={list.setPage} total={list.total} limit={list.limit} />

      <AdminDeleteDialog
        open={Boolean(deleting)}
        title={t('admin.users.deleteConfirm')}
        description={t('admin.users.deleteConfirmDesc', { name: deleting?.displayName || deleting?.username || '' })}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
      {deleting && deleting.isActive === false ? <span className="sr-only"><Ban size={10} /></span> : null}
    </div>
  );
}
