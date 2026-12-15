import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Layout from '../components/Layout.jsx';
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: () => ({ isAuthenticated: false, isAdmin: false }) }));
vi.mock('../context/SettingsContext.jsx', () => ({ useSettings: () => ({ motionLevel: 'full' }) }));
vi.mock('../components/SearchBox.jsx', () => ({ default: () => <div>Search box</div> }));
vi.mock('../components/PlayerBar.jsx', () => ({ default: () => <div>Player bar</div> }));
vi.mock('../components/FullscreenPlayer.jsx', () => ({ default: () => null }));

describe('adaptive application shell', () => {
  it('offers distinct music, film and community navigation with active page', () => {
    render(<MemoryRouter initialEntries={['/movies']}><Routes><Route element={<Layout />}><Route path="/movies" element={<h1>Films</h1>} /></Route></Routes></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Films' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Xem phim' }).some(link => link.getAttribute('aria-current') === 'page')).toBe(true);
    expect(screen.getByRole('navigation', { name: 'Điều hướng nhanh' })).toBeInTheDocument();
    expect(screen.queryByText('Player bar')).not.toBeInTheDocument();
  });
  it('keeps the music player on the music section', () => {
    render(<MemoryRouter initialEntries={['/']}><Routes><Route element={<Layout />}><Route index element={<h1>Music</h1>} /></Route></Routes></MemoryRouter>);
    expect(screen.getByText('Player bar')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đến nội dung chính' })).toHaveAttribute('href', '#main-content');
  });
});
