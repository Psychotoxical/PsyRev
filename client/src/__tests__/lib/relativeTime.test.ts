import { describe, it, expect } from 'vitest';
import { formatRelativeTime } from '@/lib/relativeTime';

describe('formatRelativeTime', () => {
    const now = new Date('2026-12-11T15:00:00Z');
    it('uses minutes, hours and days in the UI language', () => {
        expect(formatRelativeTime(new Date('2026-12-11T14:48:00Z'), 'de', now)).toBe('vor 12 Minuten');
        expect(formatRelativeTime(new Date('2026-12-11T13:00:00Z'), 'de', now)).toBe('vor 2 Stunden');
        expect(formatRelativeTime(new Date('2026-12-10T15:00:00Z'), 'de', now)).toBe('gestern');
        expect(formatRelativeTime(new Date('2026-12-11T13:00:00Z'), 'en', now)).toBe('2 hours ago');
    });
    it('says "now" for the last minute', () => {
        expect(formatRelativeTime(new Date('2026-12-11T14:59:40Z'), 'de', now)).toBe('jetzt');
    });
    it('falls back to a date after a week, and to nothing without a date', () => {
        expect(formatRelativeTime(new Date('2026-11-02T09:00:00Z'), 'de', now)).toBe('2. Nov. 2026');
        expect(formatRelativeTime(undefined, 'de', now)).toBe('');
    });
});
