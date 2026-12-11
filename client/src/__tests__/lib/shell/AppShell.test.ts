import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import AppShell from '@/lib/shell/AppShell.svelte';

describe('AppShell', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => cleanup());

    it('marks the current view and navigates on click', async () => {
        const onnavigate = vi.fn();
        render(AppShell, { props: { view: 'folders', isAdmin: false, displayName: 'User', onnavigate } });

        const sidebar = screen.getAllByRole('navigation', { name: 'Main navigation' })[0];
        const current = within(sidebar).getByRole('link', { current: 'page' });
        expect(current).toHaveTextContent('My folders');

        await userEvent.click(within(sidebar).getByRole('link', { name: /Shared with me/ }));
        expect(onnavigate).toHaveBeenCalledWith('granted');
    });

    it('shows user management only to admins', () => {
        render(AppShell, { props: { view: 'folders', isAdmin: false, displayName: 'User', onnavigate: vi.fn() } });
        expect(screen.queryAllByRole('link', { name: /^Users$/ })).toHaveLength(0);
        cleanup();
        render(AppShell, { props: { view: 'folders', isAdmin: true, displayName: 'User', onnavigate: vi.fn() } });
        expect(screen.getAllByRole('link', { name: /^Users$/ }).length).toBeGreaterThan(0);
    });

    it('hides sidebar and tab bar on the immersive video page', () => {
        render(AppShell, { props: { view: 'folders', isAdmin: false, displayName: 'User', onnavigate: vi.fn(), immersive: true } });
        expect(screen.queryAllByRole('navigation', { name: 'Main navigation' })).toHaveLength(0);
        expect(screen.getByRole('main')).toBeInTheDocument();
    });

    it('remembers a collapsed sidebar', async () => {
        render(AppShell, { props: { view: 'folders', isAdmin: false, displayName: 'User', onnavigate: vi.fn() } });
        const toggle = screen.getByRole('button', { name: 'Collapse sidebar' });
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await userEvent.click(toggle);
        expect(localStorage.getItem('psyrev_sidebar_collapsed')).toBe('1');
        expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute('aria-expanded', 'false');
    });

    it('lets a plain click through to the browser for modified clicks', async () => {
        const onnavigate = vi.fn();
        render(AppShell, { props: { view: 'folders', isAdmin: false, displayName: 'User', onnavigate } });
        const sidebar = screen.getAllByRole('navigation', { name: 'Main navigation' })[0];
        const link = within(sidebar).getByRole('link', { name: /Shared with me/ });
        expect(link).toHaveAttribute('href', '?p=granted');
        link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
        expect(onnavigate).not.toHaveBeenCalled();
    });
});
