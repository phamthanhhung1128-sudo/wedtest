import { useI18n } from '../i18n/index.js';
import SongRow from './SongRow.jsx';
import { EmptyState, LoadingState, ErrorState } from './ui.jsx';
import { ListMusic } from 'lucide-react';

/**
 * Vertical list of songs with a column header. Used on Discover, Search, Favorites,
 * History, Playlist pages.
 */
export default function TrackList({
  songs = [],
  loading = false,
  error = null,
  onRetry,
  emptyTitle,
  emptyDescription,
  emptyIcon = ListMusic,
  emptyAction,
  showIndex = true,
  showAlbum = true,
  showPlays = false,
  showHeader = true,
  showFavorite = true,
  context,
  onPlayIndex = null,
  renderExtra = null,
  onRemove = null,
  removeLabel = null,
  moveControls = null,
}) {
  const { t } = useI18n();

  if (loading) return <LoadingState />;
  if (error) return <ErrorState description={error} onRetry={onRetry} />;
  if (!songs.length) {
    return <EmptyState icon={emptyIcon} title={emptyTitle || t('search.noResultsTitle', { query: '' })} description={emptyDescription} action={emptyAction} />;
  }

  return (
    <div className="track-list" role="list">
      {showHeader ? (
        <div className="track-head" aria-hidden="true">
          {showIndex ? <span className="track-col-index">#</span> : null}
          <span className="track-col-main">{t('common.songs')}</span>
          <span className="track-col-genre">{t('discover.genreFilter')}</span>
          {showPlays ? <span className="track-col-plays">{t('common.plays')}</span> : null}
          <span className="track-col-dur">{t('common.duration')}</span>
          <span className="track-col-actions" />
        </div>
      ) : null}
      {songs.map((song, i) => (
        <div className="track-list-row" role="listitem" key={`${song.id}-${song.historyId || ''}-${i}`}>
          <SongRow
            song={song}
            index={i}
            list={songs}
            listIndex={i}
            showIndex={showIndex}
            showAlbum={showAlbum}
            showPlays={showPlays}
            showFavorite={showFavorite}
            onRemove={onRemove ? () => onRemove(song, i) : null}
            removeLabel={removeLabel}
            moveControls={moveControls ? moveControls(song, i) : null}
          />
          {renderExtra ? renderExtra(song, i) : null}
        </div>
      ))}
    </div>
  );
}
