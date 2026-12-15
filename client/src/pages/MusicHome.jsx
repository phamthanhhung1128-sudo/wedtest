import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Music2, Play } from 'lucide-react';
import { api } from '../lib/api.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatTime } from '../lib/format.js';
import { PageSkeleton, RetryState } from '../components/AsyncState.jsx';

export default function MusicHome() {
  const [songs, setSongs] = useState(null); const [error, setError] = useState(''); const [attempt, setAttempt] = useState(0);
  const { playQueue } = usePlayer(); const { isAdmin } = useAuth();
  useEffect(() => { const controller = new AbortController(); setError(''); setSongs(null); api.songs({ limit: 100 }, { signal: controller.signal }).then(r => setSongs(r.items || [])).catch(err => { if (err.name !== 'AbortError') setError('Không thể tải danh sách nhạc. Vui lòng thử lại sau.'); }); return () => controller.abort(); }, [attempt]);
  return <div className="editorial-page music-page">
    <div className="music-intro"><div><p className="eyebrow">KHÔNG GIAN ÂM NHẠC</p><h1>Nhạc cho những<br />khoảnh khắc của bạn.</h1><p>Chọn một bài hát, thả lỏng và tận hưởng theo cách riêng.</p><div className="editorial-actions"><Link className="solid-button" to="/discover">Khám phá âm nhạc</Link><Link className="text-button" to="/playlists">Danh sách của tôi →</Link></div></div><div className="record-art" aria-hidden="true"><div className="record-disc"><span /></div><span className="record-label">SIDE A / MUSIC</span></div></div>
    <div className="section-heading"><div><p className="eyebrow">THƯ VIỆN</p><h2>Bài hát mới</h2></div><div className="section-links"><Link to="/favorites">Yêu thích</Link><Link to="/history">Đã nghe</Link><Link to="/search">Tìm kiếm</Link></div></div>
    {error && <RetryState message={error} onRetry={() => setAttempt(n => n + 1)} />}
    {!songs && !error && <PageSkeleton label="Đang tải thư viện nhạc" />}
    {songs?.length === 0 && <div className="empty-editorial"><Music2 size={30} /><h3>Thư viện đang chờ bài hát đầu tiên</h3><p>Nhạc sẽ xuất hiện ở đây sau khi quản trị viên tải lên.</p>{isAdmin && <Link className="solid-button" to="/admin/songs">Thêm bài hát</Link>}</div>}
    {songs?.length > 0 && <div className="music-list">{songs.map((song, i) => <div className="music-list-row" key={song.id}><span className="track-index">{String(i + 1).padStart(2, '0')}</span><button className="track-play" onClick={() => playQueue(songs, i)} aria-label={`Phát ${song.title}`}><Play size={17} fill="currentColor" /></button>{song.coverUrl ? <img src={song.coverUrl} alt="" loading="lazy" /> : <div className="track-placeholder"><Music2 size={20} /></div>}<div className="track-meta"><Link to={`/songs/${song.slug}`}>{song.title}</Link><span>{song.artist?.name || 'Nghệ sĩ'}</span></div><span className="track-duration">{formatTime(song.durationSec)}</span></div>)}</div>}
  </div>;
}
