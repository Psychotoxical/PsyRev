import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import FolderHeader from '@/lib/asset_browser/FolderHeader.svelte';
import { parseBreadcrumbs, withSharedRoot, SHARED_ROOT_CRUMB_ID } from '@/lib/asset_browser/folderPage';

afterEach(cleanup);

const crumbs = [
    { id: 1, title: 'Home' },
    { id: 7, title: 'Band' },
    { id: 9, title: 'Rough cuts' },
];

describe('parseBreadcrumbs', () => {
    it('reads the JSON list from listing data', () => {
        expect(parseBreadcrumbs({ breadcrumbs: JSON.stringify(crumbs) })).toEqual(crumbs);
    });
    it('ignores missing or broken data', () => {
        expect(parseBreadcrumbs({})).toEqual([]);
        expect(parseBreadcrumbs({ breadcrumbs: '{oops' })).toEqual([]);
        expect(parseBreadcrumbs({ breadcrumbs: '[{"id":"x"}]' })).toEqual([]);
    });
});

describe('withSharedRoot', () => {
    const granted = [{ id: 3, title: 'Rough cut' }];
    it('starts the trail of a shared folder at "Shared with me"', () => {
        expect(withSharedRoot(granted, 'granted.3', 'Shared with me')).toEqual([
            { id: SHARED_ROOT_CRUMB_ID, title: 'Shared with me' },
            { id: 3, title: 'Rough cut' },
        ]);
    });
    it('leaves own folders and the overview page alone', () => {
        expect(withSharedRoot(crumbs, '1.7.9', 'Shared with me')).toEqual(crumbs);
        expect(withSharedRoot(crumbs, null, 'Shared with me')).toEqual(crumbs);
        expect(withSharedRoot([], 'granted', 'Shared with me')).toEqual([]);
    });
});

describe('FolderHeader', () => {
    it('links every parent folder and marks the current one', async () => {
        const onopenfolder = vi.fn();
        render(FolderHeader, { props: { title: 'Rough cuts', crumbs, onopenfolder } });
        const trail = screen.getByRole('navigation', { name: 'Breadcrumbs' });
        expect(within(trail).getAllByRole('link').map((a) => a.textContent?.trim())).toEqual(['Home', 'Band']);
        expect(within(trail).getByText('Rough cuts')).toHaveAttribute('aria-current', 'page');
        await userEvent.click(within(trail).getByRole('link', { name: 'Band' }));
        expect(onopenfolder).toHaveBeenCalledWith(7);
    });

    it('goes back to the parent folder', async () => {
        const onopenfolder = vi.fn();
        render(FolderHeader, { props: { title: 'Rough cuts', crumbs, onopenfolder } });
        await userEvent.click(screen.getByRole('button', { name: 'Back to Band' }));
        expect(onopenfolder).toHaveBeenCalledWith(7);
    });

    it('shows only the actions that are allowed', async () => {
        const onupload = vi.fn();
        const { unmount } = render(FolderHeader, { props: { title: 'X', crumbs: [], onopenfolder: vi.fn() } });
        expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'New folder' })).not.toBeInTheDocument();
        unmount();
        render(FolderHeader, { props: { title: 'X', crumbs: [], onopenfolder: vi.fn(), onupload, oncreatefolder: vi.fn() } });
        await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
        expect(onupload).toHaveBeenCalledOnce();
        expect(screen.getByRole('button', { name: 'New folder' })).toBeInTheDocument();
    });
});
