import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SettingsProvider, useSettings } from '../context/SettingsContext.jsx';

function Controls() {
  const { settings, update } = useSettings();
  return <><span data-testid="preference">{settings.theme}</span><button onClick={() => update({ theme: 'system' })}>System</button><button onClick={() => update({ theme: 'dark' })}>Dark</button></>;
}
afterEach(() => { document.documentElement.dataset.theme = 'dark'; vi.restoreAllMocks(); });
describe('theme preferences', () => {
  it('follows changes to system preference and keeps the selected preference', () => {
    let onChange;
    const mq = { matches: true, addEventListener: vi.fn((_event, fn) => { onChange = fn; }), removeEventListener: vi.fn() };
    vi.spyOn(window, 'matchMedia').mockImplementation(query => query.includes('color-scheme') ? mq : { matches: false, addEventListener() {}, removeEventListener() {} });
    render(<SettingsProvider><Controls /></SettingsProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'System' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByTestId('preference')).toHaveTextContent('system');
    act(() => { mq.matches = false; onChange(); });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByTestId('preference')).toHaveTextContent('system');
    expect(JSON.parse(localStorage.getItem('mv.settings')).theme).toBe('system');
  });
});
