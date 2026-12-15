import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MusicHome from '../pages/MusicHome.jsx';
import { api } from '../lib/api.js';

const playQueue = vi.fn();
vi.mock('../lib/api.js', () => ({ api: { songs: vi.fn() } }));
vi.mock('../context/PlayerContext.jsx', () => ({ usePlayer: () => ({ playQueue }) }));
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: () => ({ isAdmin: true }) }));
beforeEach(() => { vi.clearAllMocks(); });

describe('music home', () => {
  it('shows guidance instead of fabricated tracks for an empty catalogue', async () => {
    api.songs.mockResolvedValue({ items: [] });
    render(<MemoryRouter><MusicHome /></MemoryRouter>);
    expect(await screen.findByText('Thư viện đang chờ bài hát đầu tiên')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Thêm bài hát/ })).toHaveAttribute('href', '/admin/songs');
    expect(screen.getByRole('link', { name: /Phim ảnh/ })).toHaveAttribute('href', '/movies');
    expect(screen.getByRole('link', { name: /Diễn đàn/ })).toHaveAttribute('href', '/forum');
  });
  it('plays the selected song from the loaded catalogue', async () => {
    const items = [{ id: 4, slug: 'a', title: 'Test', durationSec: 60, artist: { name: 'Artist' } }];
    api.songs.mockResolvedValue({ items });
    render(<MemoryRouter><MusicHome /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Phát Test' }));
    expect(playQueue).toHaveBeenCalledWith(items, 0);
  });
});
