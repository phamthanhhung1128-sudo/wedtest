import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowRight, Clapperboard, Headphones, Heart, ListMusic, MessageCircle, Music2, Play } from 'lucide-react';
import { api } from '../lib/api.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatTime } from '../lib/format.js';
import { PageSkeleton, RetryState } from '../components/AsyncState.jsx';

export default function MusicHome() {
  const [songs, setSongs] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const { playQueue } = usePlayer();
  const { isAdmin } = useAuth();

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setSongs(null);
    api.songs({ limit: 100 }, { signal: controller.signal })
      .then(result => setSongs(result.items || []))
      .catch(err => { if (err.name !== 'AbortError') setError('Không thể tải danh sách nhạc. Vui lòng thử lại sau.'); });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="studio-home">
      <section className="studio-hero" aria-labelledby="studio-title">
        <div className="studio-hero-shade" aria-hidden="true" />
        <div className="studio-hero-content">
          <div className="studio-kicker"><span /> MỘT KHÔNG GIAN CỦA RIÊNG BẠN</div>
          <h1 id="studio-title">Chậm lại một chút.<br /><em>Nghe nhiều hơn.</em></h1>
          <p>Một nơi dành cho những giai điệu yêu thích, những thước phim hay và câu chuyện muốn sẻ chia.</p>
          <div className="studio-hero-actions">
            <Link className="studio-primary" to="/discover"><Headphones size={17} /> Khám phá âm nhạc <ArrowRight size={17} /></Link>
            <Link className="studio-secondary" to="/movies"><Clapperboard size={17} /> Xem phim</Link>
          </div>
        </div>
        <div className="studio-hero-note" aria-hidden="true"><span>01 / 03</span><span>YOUR SPACE TO UNWIND</span><ArrowDownRight size={20} /></div>
      </section>

      <div className="studio-content">
        <div className="studio-welcome"><div><span className="studio-section-label">MUSICVERSE / DÀNH CHO BẠN</span><h2>Một nơi, nhiều cảm xúc.</h2></div><p>Chọn cách bạn muốn tận hưởng hôm nay.</p></div>
        <div className="studio-destinations">
          <Link className="destination destination-music" to="/discover"><span className="destination-icon"><Headphones size={21} /></span><span className="destination-number">01 / LẮNG NGHE</span><span className="destination-title">Âm nhạc</span><span className="destination-desc">Tìm giai điệu cho riêng mình</span><ArrowRight className="destination-arrow" size={20} /></Link>
          <Link className="destination destination-film" to="/movies"><span className="destination-icon"><Clapperboard size={21} /></span><span className="destination-number">02 / KHÁM PHÁ</span><span className="destination-title">Phim ảnh</span><span className="destination-desc">Đắm mình trong từng câu chuyện</span><ArrowRight className="destination-arrow" size={20} /></Link>
          <Link className="destination destination-community" to="/forum"><span className="destination-icon"><MessageCircle size={21} /></span><span className="destination-number">03 / KẾT NỐI</span><span className="destination-title">Diễn đàn</span><span className="destination-desc">Chia sẻ điều bạn yêu thích</span><ArrowRight className="destination-arrow" size={20} /></Link>
        </div>

        <section className="studio-library" aria-labelledby="studio-library-title">
          <div className="studio-library-head"><div><span className="studio-section-label">THƯ VIỆN CỦA BẠN</span><h2 id="studio-library-title">Giai điệu mới nhất<span>.</span></h2><p>Những bài hát đang chờ bạn nhấn phát.</p></div><Link className="studio-view-all" to="/discover">Xem tất cả <ArrowRight size={16} /></Link></div>
          <div className="studio-library-layout"><div className="studio-track-panel">
            {error && <RetryState message={error} onRetry={() => setAttempt(n => n + 1)} />}
            {!songs && !error && <PageSkeleton label="Đang tải thư viện nhạc" />}
            {songs?.length === 0 && <div className="studio-empty"><span className="studio-empty-icon"><Music2 size={24} /></span><div><h3>Thư viện đang chờ bài hát đầu tiên</h3><p>Nhạc sẽ xuất hiện ở đây sau khi quản trị viên tải lên.</p>{isAdmin && <Link to="/admin/songs">Thêm bài hát <ArrowRight size={14} /></Link>}</div></div>}
            {songs?.length > 0 && <div className="studio-track-list">{songs.slice(0, 8).map((song, i) => <div className="studio-track" key={song.id}><span className="studio-track-number">{String(i + 1).padStart(2, '0')}</span>{song.coverUrl ? <img src={song.coverUrl} alt="" loading="lazy" /> : <span className="studio-track-placeholder"><Music2 size={19} /></span>}<div className="studio-track-meta"><Link to={`/songs/${song.slug}`}>{song.title}</Link><span>{song.artist?.name || 'Nghệ sĩ'}</span></div><span className="studio-track-duration">{formatTime(song.durationSec)}</span><button className="studio-track-play" type="button" onClick={() => playQueue(songs, i)} aria-label={`Phát ${song.title}`}><Play size={15} fill="currentColor" /></button></div>)}</div>}
          </div><aside className="studio-shortcuts"><span className="studio-section-label">GÓC CỦA BẠN</span><h3>Những điều quen thuộc.</h3><p>Quay lại những giai điệu bạn đã lưu.</p><Link to="/favorites"><span><Heart size={17} /> Bài hát yêu thích</span><ArrowRight size={16} /></Link><Link to="/playlists"><span><ListMusic size={17} /> Danh sách phát</span><ArrowRight size={16} /></Link></aside></div>
        </section>
      </div>
    </div>
  );
}
