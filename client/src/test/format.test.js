import { describe, expect, it } from 'vitest';
import { formatTime, formatNumber, formatCompact, relativeTimeDescriptor } from '../lib/format.js';

describe('format helpers', () => {
  it('formatTime handles seconds and minutes', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(600)).toBe('10:00');
    expect(formatTime(NaN)).toBe('0:00');
    expect(formatTime(-5)).toBe('0:00');
  });

  it('formatNumber separates thousands', () => {
    expect(formatNumber(1234567, 'en-US')).toBe('1,234,567');
  });

  it('formatCompact shortens large numbers', () => {
    expect(formatCompact(950)).toBe('950');
    expect(formatCompact(1500, 'en-US')).toMatch(/1[.,]5\s?K/i);
    expect(formatCompact(2500000, 'en-US')).toMatch(/2[.,]5\s?M/i);
  });

  it('relativeTimeDescriptor returns a translation key and vars', () => {
    const justNow = relativeTimeDescriptor(new Date());
    expect(justNow.key.startsWith('time.')).toBe(true);
    const hoursAgo = relativeTimeDescriptor(new Date(Date.now() - 3 * 3600 * 1000));
    expect(hoursAgo.key).toBe('time.hoursAgo');
    expect(hoursAgo.vars.count).toBe(3);
    const daysAgo = relativeTimeDescriptor(new Date(Date.now() - 5 * 86400 * 1000));
    expect(daysAgo.key).toBe('time.daysAgo');
  });
});
