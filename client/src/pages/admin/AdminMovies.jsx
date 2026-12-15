import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
const empty = { title: '', description: '', posterUrl: '', videoUrl: '', releaseYear: '' };
export default function AdminMovies() {
  const [items, setItems] = useState([]), [form, setForm] = useState(empty), [editing, setEditing] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [uploading, setUploading] = useState('');
  const load = useCallback(() => api.get('/movies').then(r => setItems(r.items)).catch(() => setError('Không thể tải danh sách phim.')), []);
  useEffect(() => { load(); }, [load]);
  const change = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  async function upload(e, kind) {
    const file = e.target.files?.[0]; if (!file) return;
    setUploading(kind); setError('');
    try {
      let result;
      if (kind === 'posterUrl') result = await api.uploadImage(file);
      else { const data = new FormData(); data.append('file', file); const response = await fetch('/api/movies/upload', { method: 'POST', body: data, credentials: 'include' }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message || 'Không thể tải video'); result = json; }
      setForm(f => ({ ...f, [kind]: result.url }));
    } catch (err) { setError(err.message || 'Tải tệp thất bại.'); } finally { setUploading(''); e.target.value = ''; }
  }
  async function save(e) { e.preventDefault(); setBusy(true); setError(''); try { if (editing) await api.put(`/movies/${editing}`, form); else await api.post('/movies', form); setForm(empty); setEditing(null); await load(); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  async function remove(id) { if (!window.confirm('Xóa phim khỏi danh sách? Tệp đã tải lên sẽ không tự động bị xóa.')) return; try { await api.del(`/movies/${id}`); if (editing === id) { setEditing(null); setForm(empty); } await load(); } catch (err) { setError(err.message); } }
  return <div className="manage-movies"><div className="section-heading"><div><p className="eyebrow">QUẢN TRỊ</p><h1>Phim</h1></div></div>{error && <p className="inline-error" role="alert">{error}</p>}<div className="manage-grid"><form className="compose-card" onSubmit={save}><h2>{editing ? 'Chỉnh sửa phim' : 'Thêm phim mới'}</h2><label>Tên phim<input name="title" required maxLength={200} value={form.title} onChange={change} /></label><label>Mô tả<textarea name="description" rows={4} maxLength={10000} value={form.description} onChange={change} /></label><label>Năm phát hành<input name="releaseYear" type="number" min="1888" max="2100" value={form.releaseYear || ''} onChange={change} /></label><label>Đường dẫn video trực tiếp<input name="videoUrl" required placeholder="https://…/video.mp4 hoặc tải tệp bên dưới" value={form.videoUrl} onChange={change} /></label><label>Tải video (MP4, WebM, OGV)<input type="file" accept="video/mp4,video/webm,video/ogg" onChange={e => upload(e, 'videoUrl')} disabled={!!uploading} /></label><label>Đường dẫn ảnh bìa<input name="posterUrl" placeholder="https://…" value={form.posterUrl || ''} onChange={change} /></label><label>Tải ảnh bìa<input type="file" accept="image/*" onChange={e => upload(e, 'posterUrl')} disabled={!!uploading} /></label>{uploading && <p>Đang tải tệp lên, vui lòng chờ…</p>}<div className="editorial-actions"><button className="solid-button" disabled={busy || !!uploading}>{busy ? 'Đang lưu…' : 'Lưu phim'}</button>{editing && <button type="button" className="plain-button" onClick={() => { setEditing(null); setForm(empty); }}>Hủy sửa</button>}</div></form><section><h2>Danh sách phim ({items.length})</h2>{items.length === 0 && <p>Chưa có phim.</p>}{items.map(m => <div className="manage-row" key={m.id}><div><strong>{m.title}</strong><p>{m.releaseYear || 'Chưa có năm'}</p></div><button className="plain-button" onClick={() => { setEditing(m.id); setForm({ title: m.title, description: m.description || '', videoUrl: m.videoUrl, posterUrl: m.posterUrl || '', releaseYear: m.releaseYear || '' }); window.scrollTo(0, 0); }}>Sửa</button><button className="plain-button" onClick={() => remove(m.id)}>Xóa</button></div>)}</section></div></div>;
}
