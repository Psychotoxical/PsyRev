import { describe, it, expect, vi, afterEach } from 'vitest';
import { applyTheme, watchSystemTheme } from '@/lib/theme';

function fakeMedia(matchesLight: boolean) {
    const listeners: ((e: { matches: boolean }) => void)[] = [];
    return {
        mql: {
            matches: matchesLight,
            addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => listeners.push(fn),
            removeEventListener: vi.fn(),
        },
        fire: (light: boolean) => listeners.forEach((fn) => fn({ matches: light })),
    };
}

describe('theme', () => {
    afterEach(() => {
        document.documentElement.removeAttribute('data-theme');
        document.documentElement.classList.remove('dark');
    });

    it('applies Latte for a light system and Mocha for a dark one', () => {
        applyTheme(true);
        expect(document.documentElement.dataset.theme).toBe('light');
        expect(document.documentElement.classList.contains('dark')).toBe(false);

        applyTheme(false);
        expect(document.documentElement.dataset.theme).toBe('dark');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    it('follows system changes', () => {
        const m = fakeMedia(false);
        watchSystemTheme(() => m.mql as unknown as MediaQueryList);
        expect(document.documentElement.dataset.theme).toBe('dark');
        m.fire(true);
        expect(document.documentElement.dataset.theme).toBe('light');
    });
});
