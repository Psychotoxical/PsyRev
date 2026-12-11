import { describe, it, expect } from 'vitest';
import { navItems, viewFromUrl, urlForView, showsFolderPage, type View } from '@/lib/shell/nav';

describe('nav', () => {
    it('shows user management only to admins', () => {
        expect(navItems(false).map((i) => i.view)).toEqual(['folders', 'granted', 'account']);
        expect(navItems(true).map((i) => i.view)).toEqual(['folders', 'granted', 'users', 'account']);
    });

    it('reads the view from the URL', () => {
        expect(viewFromUrl('?view=users')).toBe('users');
        expect(viewFromUrl('?view=account')).toBe('account');
        expect(viewFromUrl('?p=granted')).toBe('granted');
        expect(viewFromUrl('?p=1')).toBe('folders');
        expect(viewFromUrl('')).toBe('folders');
        expect(viewFromUrl('?view=bogus')).toBe('folders');
    });

    it('round-trips every view through its URL', () => {
        for (const v of ['folders', 'granted', 'users', 'account'] as View[]) {
            expect(viewFromUrl(urlForView(v))).toBe(v);
        }
    });

    it('keeps folder pages inside "folders" and shared pages inside "granted"', () => {
        expect(viewFromUrl('?p=granted.17')).toBe('granted');
        expect(viewFromUrl('?p=shared.abc')).toBe('folders');
    });
});

describe('showsFolderPage', () => {
    it('only folder views follow the organizer page in address and title', () => {
        expect(showsFolderPage('folders')).toBe(true);
        expect(showsFolderPage('granted')).toBe(true);
        expect(showsFolderPage('users')).toBe(false);
        expect(showsFolderPage('account')).toBe(false);
    });
});
