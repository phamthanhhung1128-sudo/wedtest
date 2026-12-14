/**
 * MUSICVERSE seed catalogue.
 *
 * All songs, artists, albums, lyrics and artwork are original works produced
 * for this project (synthesised in tools/audio, drawn with generative art).
 * `license_type: 'original'` marks them as project-owned.
 *
 * Lyrics format (optional): either plain text (shown unsynchronised) or
 * timestamped lines `[mm:ss.xx] text` for time-synced highlighting.
 */

export const GENRES = [
  { slug: 'ambient', name_vi: 'Ambient', name_en: 'Ambient', description_vi: 'Không gian mênh mang, tĩnh tại và sâu lắng.', description_en: 'Vast, calm and deeply immersive soundscapes.', color_from: '#8B5CF6', color_to: '#38BDF8', icon: 'Sparkles', sort_order: 1 },
  { slug: 'synthwave', name_vi: 'Synthwave', name_en: 'Synthwave', description_vi: 'Hoài niệm neon, những chân trời tổng hợp rực rỡ.', description_en: 'Neon nostalgia and glowing synth horizons.', color_from: '#EC4899', color_to: '#8B5CF6', icon: 'Radio', sort_order: 2 },
  { slug: 'lofi', name_vi: 'Lo-fi Chill', name_en: 'Lo-fi Chill', description_vi: 'Nhịp thở chậm rãi cho những đêm dài và góc học tập.', description_en: 'Slow-burning beats for long nights and study corners.', color_from: '#F59E0B', color_to: '#EC4899', icon: 'Coffee', sort_order: 3 },
  { slug: 'acoustic', name_vi: 'Acoustic', name_en: 'Acoustic', description_vi: 'Mộc mạc, ấm áp với tiếng đàn và làn gió chiều.', description_en: 'Warm, organic and unplugged – guitar and evening breeze.', color_from: '#10B981', color_to: '#38BDF8', icon: 'Guitar', sort_order: 4 },
  { slug: 'edm', name_vi: 'EDM / Dance', name_en: 'EDM / Dance', description_vi: 'Năng lượng bùng nổ, dành cho những bước chân không ngừng.', description_en: 'Explosive energy for feet that never stop moving.', color_from: '#F43F5E', color_to: '#8B5CF6', icon: 'Zap', sort_order: 5 },
  { slug: 'dreampop', name_vi: 'Dream Pop', name_en: 'Dream Pop', description_vi: 'Mơ màng, bồng bềnh như những đám mây bạc.', description_en: 'Hazy, floating and bathed in silver light.', color_from: '#A78BFA', color_to: '#F9A8D4', icon: 'MoonStar', sort_order: 6 },
];

export const ARTISTS = [
  {
    slug: 'luna-veil', name: 'Luna Veil', avatar: 'luna-veil.jpg',
    bio_vi: 'Dự án ambient – điện tử của nhà sản xuất sinh ra bên bờ biển miền Trung, lấy cảm hứng từ bầu trời đêm và những vì sao xa.',
    bio_en: 'An ambient-electronic project from a coastal producer inspired by night skies and faraway stars.',
    is_featured: 1,
  },
  {
    slug: 'kairo-nova', name: 'Kairo Nova', avatar: 'kairo-nova.jpg',
    bio_vi: 'Kiến trúc sư của những đường cong synthwave: neon, hoài niệm và nhịp đập thành thị.',
    bio_en: 'An architect of synthwave curves: neon, nostalgia and the pulse of the city.',
    is_featured: 1,
  },
  {
    slug: 'minh-anh', name: 'Minh Anh', avatar: 'minh-anh.jpg',
    bio_vi: 'Nhạc sĩ lo-fi người Việt, ghi lại những khoảnh khắc lặng yên giữa nhịp sống Sài Gòn.',
    bio_en: 'A Vietnamese lo-fi artist capturing quiet moments inside the rhythm of Saigon.',
    is_featured: 1,
  },
  {
    slug: 'paper-sky', name: 'Paper Sky', avatar: 'paper-sky.jpg',
    bio_vi: 'Bộ đôi acoustic kể chuyện bằng guitar mộc và những giai điệu trong veo.',
    bio_en: 'An acoustic duo telling stories with raw guitar and clear, bright melodies.',
    is_featured: 1,
  },
  {
    slug: 'moc-mien', name: 'Mộc Miên', avatar: 'moc-mien.jpg',
    bio_vi: 'Âm nhạc mộc mạc pha chút gió biển, tiếng chim và nắng chiều miền quê.',
    bio_en: 'Unpolished acoustic music with sea breeze, birdsong and afternoon sunlight.',
    is_featured: 1,
  },
  {
    slug: 'nocturne-club', name: 'Nocturne Club', avatar: 'nocturne-club.jpg',
    bio_vi: 'Tập thể DJ – producer chuyên về EDM và dream pop cho những đêm không ngủ.',
    bio_en: 'A DJ-producer collective crafting EDM and dream pop for sleepless nights.',
    is_featured: 1,
  },
];

export const ALBUMS = [
  { slug: 'cosmic-resonance', title: 'Cosmic Resonance', artist: 'luna-veil', genre: 'ambient', cover: 'cosmic-resonance.jpg', release_year: 2025, album_type: 'album' },
  { slug: 'nebula', title: 'Nebula', artist: 'luna-veil', genre: 'ambient', cover: 'nebula.jpg', release_year: 2024, album_type: 'single' },
  { slug: 'neon-horizons', title: 'Neon Horizons', artist: 'kairo-nova', genre: 'synthwave', cover: 'neon-horizons.jpg', release_year: 2025, album_type: 'album' },
  { slug: 'city-lights', title: 'City Lights', artist: 'kairo-nova', genre: 'synthwave', cover: 'city-lights.jpg', release_year: 2024, album_type: 'single' },
  { slug: 'midnight-milk-tea', title: 'Midnight Milk Tea', artist: 'minh-anh', genre: 'lofi', cover: 'midnight-milk-tea.jpg', release_year: 2025, album_type: 'album' },
  { slug: 'rain-window', title: 'Rain Window', artist: 'minh-anh', genre: 'lofi', cover: 'rain-window.jpg', release_year: 2024, album_type: 'single' },
  { slug: 'paper-planes', title: 'Paper Planes', artist: 'paper-sky', genre: 'acoustic', cover: 'paper-planes.jpg', release_year: 2025, album_type: 'single' },
  { slug: 'golden-hour', title: 'Golden Hour', artist: 'paper-sky', genre: 'acoustic', cover: 'golden-hour.jpg', release_year: 2024, album_type: 'album' },
  { slug: 'afternoon-sun', title: 'Afternoon Sun', artist: 'moc-mien', genre: 'acoustic', cover: 'afternoon-sun.jpg', release_year: 2025, album_type: 'single' },
  { slug: 'pulse-theory', title: 'Pulse Theory', artist: 'nocturne-club', genre: 'edm', cover: 'pulse-theory.jpg', release_year: 2025, album_type: 'album' },
  { slug: 'rooftop-motion', title: 'Rooftop Motion', artist: 'nocturne-club', genre: 'edm', cover: 'rooftop-motion.jpg', release_year: 2025, album_type: 'single' },
  { slug: 'silver-linings', title: 'Silver Linings', artist: 'nocturne-club', genre: 'dreampop', cover: 'silver-linings.jpg', release_year: 2025, album_type: 'single' },
];

/**
 * `lyrics.vi` / `lyrics.en` contain original lines written for MUSICVERSE.
 * Tracks whose `synced` flag is false carry plain text; the rest carry
 * `[mm:ss.xx]` timestamps aligned to the composition's sections.
 */
export const SONGS = [
  {
    slug: 'cosmic-resonance', title: 'Cosmic Resonance', artist: 'luna-veil', album: 'cosmic-resonance', genre: 'ambient',
    audio: 'cosmic-resonance.mp3', cover: 'cosmic-resonance.jpg', duration: 168, bpm: 76, key: 'E minor', language: 'en',
    release_date: '2025-09-12', is_featured: 1, plays: 48210, likes: 1280,
    lyrics: {
      synced: true,
      vi: [
        '[00:06.00] Giữa tầng không gian lặng yên',
        '[00:21.00] Một vầng sáng khẽ chạm vào hơi thở',
        '[00:37.00] Từng đường cong cộng hưởng',
        '[00:52.00] Tan vào bóng đêm dịu dàng',
        '[01:08.00] Nghe vũ trụ thì thầm trong ta',
        '[01:24.00] Những vì sao xa thức giấc',
        '[01:40.00] Để lại một vệt sáng bạc',
        '[01:56.00] Trước khi bình minh chạm tới',
        '[02:12.00] Ta vẫn còn ở đây, lắng nghe',
        '[02:28.00] Mọi nhịp đập đều là một thiên hà',
      ],
      en: [
        '[00:06.00] In the quiet layers of space',
        '[00:21.00] A soft light touches my breath',
        '[00:37.00] Every curve begins to resonate',
        '[00:52.00] And melts into the gentle dark',
        '[01:08.00] I hear the universe whisper inside me',
        '[01:24.00] Distant stars are waking up',
        '[01:40.00] Leaving behind a silver trace',
        '[01:56.00] Before the morning reaches us',
        '[02:12.00] I am still here, listening',
        '[02:28.00] Every heartbeat is a galaxy',
      ],
    },
  },
  {
    slug: 'nebula', title: 'Nebula', artist: 'luna-veil', album: 'nebula', genre: 'ambient',
    audio: 'nebula.mp3', cover: 'nebula.jpg', duration: 156, bpm: 68, key: 'C dorian', language: 'en',
    release_date: '2024-11-02', plays: 33840, likes: 940,
    lyrics: { synced: false, vi: null, en: null },
  },
  {
    slug: 'neon-horizons', title: 'Neon Horizons', artist: 'kairo-nova', album: 'neon-horizons', genre: 'synthwave',
    audio: 'neon-horizons.mp3', cover: 'neon-horizons.jpg', duration: 176, bpm: 104, key: 'A minor', language: 'en',
    release_date: '2025-10-03', is_featured: 1, plays: 62110, likes: 2140,
    lyrics: {
      synced: true,
      vi: [
        '[00:08.00] Đường phố vẽ lên bằng ánh đèn',
        '[00:24.00] Những tòa tháp chạm vào đường chân trời',
        '[00:41.00] Ta chạy theo vệt sáng tím',
        '[00:58.00] Không còn một giây nào để lùi bước',
        '[01:15.00] Neon ơi, dẫn lối ta đi',
        '[01:32.00] Qua thành phố không bao giờ ngủ',
        '[01:49.00] Phía chân trời luôn có một lời hứa',
        '[02:06.00] Và bóng đêm chỉ là khởi đầu',
        '[02:24.00] Giữ lấy nhịp đập này',
        '[02:42.00] Neon Horizons, ta đang tới',
      ],
      en: [
        '[00:08.00] The streets are drawn in light',
        '[00:24.00] Every tower touches the horizon',
        '[00:41.00] I chase the violet streak',
        '[00:58.00] There is no second left to fall behind',
        '[01:15.00] Neon, lead the way',
        '[01:32.00] Through a city that never sleeps',
        '[01:49.00] There is always a promise on the skyline',
        '[02:06.00] And the dark is only the beginning',
        '[02:24.00] Hold on to this heartbeat',
        '[02:42.00] Neon Horizons, here we come',
      ],
    },
  },
  {
    slug: 'city-lights', title: 'City Lights', artist: 'kairo-nova', album: 'city-lights', genre: 'synthwave',
    audio: 'city-lights.mp3', cover: 'city-lights.jpg', duration: 162, bpm: 92, key: 'D minor', language: 'en',
    release_date: '2024-12-20', plays: 41050, likes: 1330,
    lyrics: { synced: false, vi: null, en: null },
  },
  {
    slug: 'midnight-milk-tea', title: 'Midnight Milk Tea', artist: 'minh-anh', album: 'midnight-milk-tea', genre: 'lofi',
    audio: 'midnight-milk-tea.mp3', cover: 'midnight-milk-tea.jpg', duration: 158, bpm: 80, key: 'F dorian', language: 'vi',
    release_date: '2025-08-21', is_featured: 1, plays: 57830, likes: 2560,
    lyrics: {
      synced: true,
      vi: [
        '[00:08.00] Mười hai giờ đêm, thành phố chậm lại',
        '[00:24.00] Ly trà sữa ấm trên bàn học quen',
        '[00:40.00] Ngoài hiên mưa gõ nhẹ từng nhịp',
        '[00:56.00] Ta ngồi đây, không vội đi đâu',
        '[01:12.00] Từng nốt nhạc như hơi thở nhỏ',
        '[01:28.00] Lặng yên cũng là một cách để sống',
        '[01:45.00] Đèn bàn hắt bóng xuống trang vở',
        '[02:02.00] Và đêm nay dài thật dịu dàng',
        '[02:20.00] Trà nguội dần, lòng vẫn ấm',
        '[02:38.00] Hẹn gặp lại ở giấc mơ tiếp theo',
      ],
      en: [
        '[00:08.00] Midnight comes and the city slows down',
        '[00:24.00] A warm cup of milk tea on my desk',
        '[00:40.00] Rain taps softly on the veranda',
        '[00:56.00] I sit here and go nowhere',
        '[01:12.00] Every note is a tiny breath',
        '[01:28.00] Stillness is also a way to live',
        '[01:45.00] The lamp casts shadows on my notebook',
        '[02:02.00] And tonight feels long and gentle',
        '[02:20.00] The tea turns cold, the heart stays warm',
        '[02:38.00] See you in the next dream',
      ],
    },
  },
  {
    slug: 'rain-window', title: 'Rain Window', artist: 'minh-anh', album: 'rain-window', genre: 'lofi',
    audio: 'rain-window.mp3', cover: 'rain-window.jpg', duration: 148, bpm: 72, key: 'C minor', language: 'en',
    release_date: '2024-10-09', plays: 38920, likes: 1470,
    lyrics: { synced: false, vi: null, en: null },
  },
  {
    slug: 'afternoon-sun', title: 'Afternoon Sun', artist: 'moc-mien', album: 'afternoon-sun', genre: 'acoustic',
    audio: 'afternoon-sun.mp3', cover: 'afternoon-sun.jpg', duration: 170, bpm: 110, key: 'G major', language: 'vi',
    release_date: '2025-07-15', is_featured: 1, plays: 51340, likes: 2210,
    lyrics: {
      synced: true,
      vi: [
        '[00:06.00] Nắng chiều trải dài trên đồi cỏ',
        '[00:22.00] Tiếng chim hót vang góc vườn xưa',
        '[00:38.00] Gió mang hương lúa vào thềm nhà',
        '[00:54.00] Ta ngồi nghe thời gian trôi chậm',
        '[01:11.00] Đàn guitar kể chuyện tuổi thơ',
        '[01:28.00] Những ngày hè dài không tắt nắng',
        '[01:45.00] Và hôm nay ta trở về đây',
        '[02:02.00] Giữa nắng chiều thật bình yên',
        '[02:20.00] Hãy để gió mang đi lo toan',
        '[02:38.00] Nắng ơi, ở lại thêm một chút',
      ],
      en: [
        '[00:06.00] Evening sun stretches across the grassy hill',
        '[00:22.00] Birds are singing in the old garden',
        '[00:38.00] The wind carries rice scent to the porch',
        '[00:54.00] I sit and watch time drift slowly',
        '[01:11.00] The guitar tells stories of childhood',
        '[01:28.00] Long summer days with no ending sun',
        '[01:45.00] And today I have come back here',
        '[02:02.00] In the afternoon sun, so calm',
        '[02:20.00] Let the wind take my worries away',
        '[02:38.00] Sun, stay a little longer',
      ],
    },
  },
  {
    slug: 'paper-planes', title: 'Paper Planes', artist: 'paper-sky', album: 'paper-planes', genre: 'acoustic',
    audio: 'paper-planes.mp3', cover: 'paper-planes.jpg', duration: 162, bpm: 98, key: 'D major', language: 'en',
    release_date: '2025-06-01', plays: 36470, likes: 1590,
    lyrics: { synced: false, vi: null, en: null },
  },
  {
    slug: 'golden-hour', title: 'Golden Hour', artist: 'paper-sky', album: 'golden-hour', genre: 'acoustic',
    audio: 'golden-hour.mp3', cover: 'golden-hour.jpg', duration: 154, bpm: 86, key: 'A major', language: 'en',
    release_date: '2024-09-14', plays: 44680, likes: 1830,
    lyrics: { synced: false, vi: null, en: null },
  },
  {
    slug: 'pulse-theory', title: 'Pulse Theory', artist: 'nocturne-club', album: 'pulse-theory', genre: 'edm',
    audio: 'pulse-theory.mp3', cover: 'pulse-theory.jpg', duration: 172, bpm: 124, key: 'C minor', language: 'en',
    release_date: '2025-11-08', is_featured: 1, plays: 70420, likes: 3120,
    lyrics: {
      synced: true,
      vi: [
        '[00:05.00] Một nhịp đập mở ra cả căn phòng',
        '[00:20.00] Ánh sáng nhảy múa theo từng tần số',
        '[00:36.00] Không cần nói gì, chỉ cần nghe',
        '[00:52.00] Cơ thể ta hiểu ngôn ngữ của nhạc',
        '[01:09.00] Pulse, pulse, theo nhịp tim này',
        '[01:27.00] Buông tay ra và để âm thanh nâng ta lên',
        '[01:46.00] Cả bầu trời đang rung theo tiếng bass',
        '[02:05.00] Đêm nay không có điểm dừng',
        '[02:24.00] Giữ nhịp, giữ nhịp, đừng để rơi',
        '[02:42.00] Mọi lý thuyết giờ chỉ còn là nhịp đập',
      ],
      en: [
        '[00:05.00] One pulse opens up the room',
        '[00:20.00] Lights dance along every frequency',
        '[00:36.00] No need to speak, only to listen',
        '[00:52.00] Our bodies know the language of sound',
        '[01:09.00] Pulse, pulse, follow this heartbeat',
        '[01:27.00] Let go and let the music lift you',
        '[01:46.00] The whole sky shakes with the bassline',
        '[02:05.00] Tonight we are not stopping',
        '[02:24.00] Hold the rhythm, don\'t let it fall',
        '[02:42.00] All theory is just a pulse now',
      ],
    },
  },
  {
    slug: 'rooftop-motion', title: 'Rooftop Motion', artist: 'nocturne-club', album: 'rooftop-motion', genre: 'edm',
    audio: 'rooftop-motion.mp3', cover: 'rooftop-motion.jpg', duration: 166, bpm: 120, key: 'D dorian', language: 'en',
    release_date: '2025-05-17', plays: 55230, likes: 2280,
    lyrics: { synced: false, vi: null, en: null },
  },
  {
    slug: 'silver-linings', title: 'Silver Linings', artist: 'nocturne-club', album: 'silver-linings', genre: 'dreampop',
    audio: 'silver-linings.mp3', cover: 'silver-linings.jpg', duration: 164, bpm: 88, key: 'E major', language: 'en',
    release_date: '2025-12-01', is_featured: 1, plays: 29450, likes: 1150,
    lyrics: { synced: false, vi: null, en: null },
  },
];

export const FEATURED_PLAYLISTS = [
  {
    name: 'Đêm Sâu / Deep Night', description_vi: 'Những bản nhạc tĩnh tại cho khoảng lặng giữa ngày.', description_en: 'Quiet tracks for the pause between days.',
    songs: ['cosmic-resonance', 'nebula', 'midnight-milk-tea', 'rain-window', 'silver-linings'],
  },
  {
    name: 'Neon Drive', description_vi: 'Synthwave và điện tử cho những cung đường đêm.', description_en: 'Synthwave and electronic for late-night drives.',
    songs: ['neon-horizons', 'city-lights', 'pulse-theory', 'rooftop-motion'],
  },
  {
    name: 'Nắng & Gió / Sun & Breeze', description_vi: 'Acoustic mộc mạc cho một chiều thật chậm.', description_en: 'Warm acoustic for a slow afternoon.',
    songs: ['afternoon-sun', 'paper-planes', 'golden-hour'],
  },
];

export const HOME_CONTENT = {
  banner_eyebrow_vi: 'Chạm đến từng giai điệu',
  banner_eyebrow_en: 'Feel every beat',
  banner_title_vi: 'Âm nhạc là vũ trụ của riêng bạn',
  banner_title_en: 'Music is your own universe',
  banner_subtitle_vi: 'Nghe nhạc chất lượng cao với visualizer theo nhịp thật, lời bài hát đồng bộ và danh sách phát cá nhân.',
  banner_subtitle_en: 'Stream in high quality with a real beat-reactive visualizer, synced lyrics and personal playlists.',
  banner_song_slug: 'cosmic-resonance',
};
