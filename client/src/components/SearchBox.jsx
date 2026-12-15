import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, X, Clock3, TrendingUp, Music2, UserRound, Disc3, LayoutGrid, CornerDownLeft, Trash2,
} from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { readJSON, writeJSON } from '../lib/storage.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const HISTORY_KEY = 'searchHistory';
const MAX_HISTORY = 8;

/**
 * Smart search box:
 * - instant suggestions while typing (debounced, abortable)
 * - recent search history persisted in localStorage
 * - keyboard navigation (↑ ↓ Enter Esc) + "see all results" on Enter
 */
export default function SearchBox({ onNavigate }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const player = usePlayer();
  const { settings } = useSettings();
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [suggest, setSuggest] = useState(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [history, setHistory] = useState(() => readJSON(HISTORY_KEY, []) || []);
  const [trending, setTrending] = useState([]);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const debounceRef = useRef(null);

  // trending keywords from home data (titles of top songs)
  useEffect(() => {
    let alive = true;
    api.home().then((d) => {
      if (!alive) return;
      setTrending((d.trending || []).slice(0, 6).map((s) => s.title));
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const saveHistory = useCallback((term) => {
    const clean = term.trim();
    if (!clean) return;
    setHistory((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_HISTORY);
      writeJSON(HISTORY_KEY, next);
      return next;
    });
  }, []);

  const clearHistory = () => {
    setHistory([]);
    writeJSON(HISTORY_KEY, []);
  };

  // debounced suggestions
  useEffect(() => {
    const q = query.trim();
    // Cancel immediately when the query changes, not after the debounce delay.
    abortRef.current?.abort();
    if (!q) {
      setSuggest(null);
      setLoading(false);
      setActive(-1);
      return undefined;
    }
    setSuggest(null);
    setLoading(true);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await api.search(q, { signal: ctrl.signal });
        if (!ctrl.signal.aborted) { setSuggest(res); setActive(-1); }
      } catch (err) {
        if (!ctrl.signal.aborted && err?.name !== 'AbortError') setSuggest(null);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 180);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  useEffect(() => () => { abortRef.current?.abort(); clearTimeout(debounceRef.current); }, []);

  // outside click
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown, true);
    return () => document.removeEventListener('mousedown', onDown, true);
  }, [open]);

  // "/" or Ctrl/Cmd+K focuses the search
  useEffect(() => {
    const onKey = (e) => {
      const editing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable);
      if ((e.key === '/' && !editing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const goToSearch = useCallback((term) => {
    const q = (term ?? query).trim();
    if (!q) return;
    saveHistory(q);
    setOpen(false);
    onNavigate?.();
    inputRef.current?.blur();
    navigate(`/search?q=${encodeURIComponent(q)}`);
  }, [query, navigate, saveHistory, onNavigate]);

  const songs = suggest?.songs || [];
  const artists = suggest?.artists || [];
  const albums = suggest?.albums || [];
  const genres = suggest?.genres || [];

  // flatten suggestions for keyboard navigation
  const flat = useMemo(() => {
    const q = query.trim();
    if (!q) {
      return history.map((h) => ({ type: 'history', label: h, term: h }));
    }
    const list = [];
    songs.slice(0, 5).forEach((s, i) => list.push({ type: 'song', item: s, list: songs.slice(0, 5), index: i }));
    artists.slice(0, 3).forEach((a) => list.push({ type: 'artist', item: a }));
    albums.slice(0, 3).forEach((a) => list.push({ type: 'album', item: a }));
    genres.slice(0, 2).forEach((g) => list.push({ type: 'genre', item: g }));
    return list;
  }, [query, songs, artists, albums, genres, history]);

  const selectFlat = (entry, e) => {
    if (!entry) return;
    e?.preventDefault?.();
    setOpen(false);
    onNavigate?.();
    inputRef.current?.blur();
    if (entry.type === 'history') { setQuery(entry.term); goToSearch(entry.term); return; }
    if (entry.type === 'song') {
      saveHistory(query);
      if (entry.item.isPublished === false) return;
      player.playQueue(entry.list, entry.index);
      return;
    }
    if (entry.type === 'artist') { saveHistory(query); navigate(`/artists/${entry.item.slug}`); return; }
    if (entry.type === 'album') { saveHistory(query); navigate(`/albums/${entry.item.slug}`); return; }
    if (entry.type === 'genre') { saveHistory(query); navigate(`/genres/${entry.item.slug}`); }
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((a) => Math.min(flat.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active >= 0 && flat[active]) selectFlat(flat[active], e);
      else goToSearch();
    } else if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const highlight = (text) => {
    const q = query.trim();
    if (!q) return text;
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return text;
    return (
      <>
        {text.slice(0, idx)}
        <mark>{text.slice(idx, idx + q.length)}</mark>
        {text.slice(idx + q.length)}
      </>
    );
  };

  const hasResults = songs.length || artists.length || albums.length || genres.length;
  const q = query.trim();

  // compute flat index offsets for rendering
  let cursor = 0;
  const nextIdx = () => cursor++;

  return (
    <div className={`searchbox ${open ? 'is-open' : ''}`} ref={wrapRef} role="search">
      <Search size={18} className="searchbox-ic" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        className="searchbox-input"
        placeholder={t('topbar.searchPlaceholder')}
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        aria-label={t('topbar.searchLabel')}
        aria-expanded={open}
        aria-controls="search-suggestions"
        autoComplete="off"
        spellCheck="false"
        maxLength={100}
      />
      {query ? (
        <button type="button" className="searchbox-clear" onClick={() => { setQuery(''); inputRef.current?.focus(); }} aria-label={t('common.close')}>
          <X size={16} />
        </button>
      ) : (
        <kbd className="searchbox-kbd" aria-hidden="true">/</kbd>
      )}

      {open ? (
        <div className="search-pop glass" id="search-suggestions" role="listbox" aria-label={t('topbar.suggestions')}>
          {!q ? (
            <>
              {history.length > 0 ? (
                <div className="search-group">
                  <div className="search-group-head">
                    <span><Clock3 size={13} aria-hidden="true" /> {t('topbar.recentSearches')}</span>
                    <button type="button" className="search-clear-history" onClick={clearHistory}><Trash2 size={12} /> {t('topbar.clearHistory')}</button>
                  </div>
                  {history.map((h, i) => (
                    <button
                      key={`${h}-${i}`}
                      type="button"
                      role="option"
                      aria-selected={active === i}
                      className={`search-row ${active === i ? 'is-active' : ''}`}
                      onMouseEnter={() => setActive(i)}
                      onClick={(e) => selectFlat({ type: 'history', term: h }, e)}
                    >
                      <span className="search-row-icon"><Clock3 size={15} /></span>
                      <span className="grow truncate">{h}</span>
                      <CornerDownLeft size={13} className="muted" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ) : null}
              {trending.length > 0 ? (
                <div className="search-group">
                  <div className="search-group-head"><span><TrendingUp size={13} aria-hidden="true" /> {t('search.tryThese')}</span></div>
                  <div className="search-trending">
                    {trending.map((term) => (
                      <button key={term} type="button" className="chip" onClick={(e) => selectFlat({ type: 'history', term }, e)}>{term}</button>
                    ))}
                  </div>
                </div>
              ) : null}
              {history.length === 0 && trending.length === 0 ? (
                <div className="search-empty muted small">{t('search.emptyHint')}</div>
              ) : null}
            </>
          ) : loading && !suggest ? (
            <div className="search-loading"><span className="search-row-skeleton skeleton" /><span className="search-row-skeleton skeleton" /><span className="search-row-skeleton skeleton" /></div>
          ) : !hasResults ? (
            <div className="search-empty">
              <div className="search-empty-title">{t('search.noResultsTitle', { query: q })}</div>
              <div className="muted small">{t('search.noResultsHint')}</div>
            </div>
          ) : (
            <>
              {songs.length > 0 ? (
                <div className="search-group">
                  <div className="search-group-head"><span><Music2 size={13} aria-hidden="true" /> {t('search.songs')}</span></div>
                  {songs.slice(0, 5).map((s, i) => {
                    const idx = nextIdx();
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="option"
                        aria-selected={active === idx}
                        className={`search-row search-row-song ${active === idx ? 'is-active' : ''}`}
                        onMouseEnter={() => setActive(idx)}
                        onClick={(e) => selectFlat({ type: 'song', item: s, list: songs.slice(0, 5), index: i }, e)}
                      >
                        <img src={s.coverUrl} alt="" className="search-cover" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                        <span className="grow">
                          <span className="search-row-title truncate">{highlight(s.title)}</span>
                          <span className="search-row-sub truncate">{highlight(s.artist?.name || '')}</span>
                        </span>
                        <Music2 size={14} className="muted" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {artists.length > 0 ? (
                <div className="search-group">
                  <div className="search-group-head"><span><UserRound size={13} aria-hidden="true" /> {t('search.artists')}</span></div>
                  {artists.slice(0, 3).map((a) => {
                    const idx = nextIdx();
                    return (
                      <button key={a.id} type="button" role="option" aria-selected={active === idx} className={`search-row ${active === idx ? 'is-active' : ''}`} onMouseEnter={() => setActive(idx)} onClick={(e) => selectFlat({ type: 'artist', item: a }, e)}>
                        <img src={a.avatarUrl} alt="" className="search-avatar" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                        <span className="grow truncate">{highlight(a.name)}</span>
                        <UserRound size={14} className="muted" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {albums.length > 0 ? (
                <div className="search-group">
                  <div className="search-group-head"><span><Disc3 size={13} aria-hidden="true" /> {t('search.albums')}</span></div>
                  {albums.slice(0, 3).map((a) => {
                    const idx = nextIdx();
                    return (
                      <button key={a.id} type="button" role="option" aria-selected={active === idx} className={`search-row ${active === idx ? 'is-active' : ''}`} onMouseEnter={() => setActive(idx)} onClick={(e) => selectFlat({ type: 'album', item: a }, e)}>
                        <img src={a.coverUrl} alt="" className="search-cover" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                        <span className="grow">
                          <span className="search-row-title truncate">{highlight(a.title)}</span>
                          <span className="search-row-sub truncate">{a.artist?.name}</span>
                        </span>
                        <Disc3 size={14} className="muted" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {genres.length > 0 ? (
                <div className="search-group">
                  <div className="search-group-head"><span><LayoutGrid size={13} aria-hidden="true" /> {t('search.genres')}</span></div>
                  <div className="search-trending">
                    {genres.slice(0, 4).map((g) => {
                      const idx = nextIdx();
                      return (
                        <button key={g.id} type="button" role="option" aria-selected={active === idx} className={`chip ${active === idx ? 'is-active' : ''}`} onMouseEnter={() => setActive(idx)} onClick={(e) => selectFlat({ type: 'genre', item: g }, e)}>
                          {g.nameVi === g.nameEn ? g.nameEn : `${g.nameVi} / ${g.nameEn}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <button type="button" className="search-all" onClick={() => goToSearch()}>
                <Search size={14} aria-hidden="true" /> {t('search.resultsCount', { count: songs.length + artists.length + albums.length + genres.length, query: q })}
                <CornerDownLeft size={13} className="muted" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
