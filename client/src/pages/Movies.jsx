import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clapperboard, Play } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlayer } from '../context/PlayerContext.jsx';
import { PageSkeleton, RetryState } from '../components/AsyncState.jsx';

export function Movies() {
  const [items, setItems] = useState(null), [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  const { isAdmin } = useAuth();
  useEffect(() => { const controller = new AbortController(); setError(''); setItems(null); api.get('/movies', { signal: controller.signal }).then(r => setItems(r.items)).catch(err => { if (err.name !== 'AbortError') setError('Không thể tải danh sách phim.'); }); return () => controller.abort(); }, [attempt]);
  const featured = items?.[0];
  return <div className="cinema-page"><div className="cinema-hero" style={featured?.posterUrl ? { backgroundImage: `linear-gradient(90deg, #101010 5%, rgba(16,16,16,.75) 50%, rgba(16,16,16,.32)), url(${JSON.stringify(featured.posterUrl)})` } : undefined}><div className="cinema-hero-content"><p className="eyebrow">PHÒNG CHIẾU CỦA BẠN</p><h1>{featured?.title || 'Một thế giới phim ảnh, theo cách của bạn.'}</h1><p>{featured?.description || 'Chọn một bộ phim và dành thời gian cho những câu chuyện hay.'}</p>{featured && <Link className="solid-button cinema-button" to={`/movies/${featured.id}`}><Play size={17} fill="currentColor" /> Xem phim</Link>}</div></div><div className="cinema-content"><div className="section-heading"><div><p className="eyebrow">KHÁM PHÁ</p><h2>Danh sách phim</h2></div>{isAdmin && <Link className="text-button" to="/admin/movies">Quản lý phim →</Link>}</div>{error && <RetryState message={error} onRetry={() => setAttempt(n => n + 1)} />}{!items && !error && <PageSkeleton label="Đang tải phim" />}{items?.length === 0 && <div className="empty-editorial"><Clapperboard size={30} /><h3>Chưa có phim nào</h3><p>Phim do quản trị viên thêm sẽ xuất hiện tại đây.</p>{isAdmin && <Link className="solid-button" to="/admin/movies">Thêm phim</Link>}</div>}<div className="movie-grid">{items?.map(movie => <Link className="movie-card" key={movie.id} to={`/movies/${movie.id}`}><div className="movie-poster">{movie.posterUrl ? <img src={movie.posterUrl} alt="" loading="lazy" /> : <Clapperboard size={32} />}</div><strong>{movie.title}</strong><span>{movie.releaseYear || 'Phim'}</span></Link>)}</div></div></div>;
}
export function MovieDetail() {
  const { id } = useParams(); const [movie, setMovie] = useState(null); const [error, setError] = useState(''); const [attempt, setAttempt] = useState(0);
  const { isPlaying, togglePlay } = usePlayer();
  useEffect(() => { const controller = new AbortController(); setError(''); setMovie(null); api.get(`/movies/${id}`, { signal: controller.signal }).then(r => setMovie(r.movie)).catch(err => { if (err.name !== 'AbortError') setError('Không tìm thấy phim hoặc không thể tải phim.'); }); return () => controller.abort(); }, [id, attempt]);
  return <div className="watch-page"><Link className="back-text" to="/movies">← Tất cả phim</Link>{error && <RetryState message={error} onRetry={() => setAttempt(n => n + 1)} />}{!movie && !error && <PageSkeleton label="Đang tải phim" />}{movie && <><video controls playsInline preload="metadata" src={movie.videoUrl} poster={movie.posterUrl || undefined} onPlay={() => { if (isPlaying) togglePlay(); }}>Trình duyệt không hỗ trợ phát video.</video><p className="eyebrow">PHÒNG CHIẾU {movie.releaseYear && ` / ${movie.releaseYear}`}</p><h1>{movie.title}</h1><p className="watch-description">{movie.description}</p></>}</div>;
}
