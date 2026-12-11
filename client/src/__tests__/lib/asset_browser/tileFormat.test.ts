import { describe, it, expect } from 'vitest';
import { formatDuration, formatAddedDate } from '@/lib/asset_browser/tileFormat';

describe('formatDuration', () => {
    it('formats minutes and hours like a player', () => {
        expect(formatDuration(400)).toBe('6:40');
        expect(formatDuration(3734.2)).toBe('1:02:14');
        expect(formatDuration(5)).toBe('0:05');
    });
    it('returns nothing for missing or invalid values', () => {
        expect(formatDuration(undefined)).toBe('');
        expect(formatDuration(NaN)).toBe('');
        expect(formatDuration(-3)).toBe('');
    });
});

describe('formatAddedDate', () => {
    const now = new Date('2026-12-11T15:00:00');
    it('says today and yesterday in the UI language', () => {
        expect(formatAddedDate(new Date('2026-12-11T09:00:00'), 'de', now)).toBe('heute');
        expect(formatAddedDate(new Date('2026-12-10T23:00:00'), 'de', now)).toBe('gestern');
        expect(formatAddedDate(new Date('2026-12-11T09:00:00'), 'en', now)).toBe('today');
    });
    it('shows a short date for older items', () => {
        expect(formatAddedDate(new Date('2026-11-02T09:00:00'), 'de', now)).toBe('2. Nov. 2026');
        expect(formatAddedDate(undefined, 'de', now)).toBe('');
    });
});
