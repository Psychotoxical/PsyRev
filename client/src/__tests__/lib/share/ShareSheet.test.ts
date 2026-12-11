import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import ShareSheet from '@/lib/share/ShareSheet.svelte';
import { grantsFor } from '@/lib/share/grants';
import * as api from '@/lib/api/auth';

vi.mock('@/lib/api/auth', async (orig) => ({
    ...(await orig<typeof import('@/lib/api/auth')>()),
    directory: vi.fn(),
}));

const dir = [
    { username: 'user', display_name: 'User' },
    { username: 'band', display_name: 'Band' },
    { username: 'guest', display_name: 'guest' },
];

function setup(granted: string[] = ['band']) {
    const callOrganizer = vi.fn();
    const onclose = vi.fn();
    render(ShareSheet, {
        props: { folderId: 7, title: 'Rough cut', granted, meUsername: 'user', callOrganizer, onclose },
    });
    return { callOrganizer, onclose };
}

beforeEach(() => {
    vi.mocked(api.directory).mockResolvedValue(dir);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('ShareSheet', () => {
    it('lists the other accounts with their current access', async () => {
        setup();
        const band = await screen.findByRole('switch', { name: /Band/ });
        expect(band).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByRole('switch', { name: /guest/ })).toHaveAttribute('aria-checked', 'false');
        expect(screen.queryByRole('switch', { name: /User/ })).toBeNull();
        expect(screen.getByRole('dialog', { name: 'Rough cut' })).toBeInTheDocument();
    });

    it('grants and revokes through the organizer', async () => {
        const { callOrganizer } = setup();
        const u = userEvent.setup();
        const guest = await screen.findByRole('switch', { name: /guest/ });
        await u.click(guest);
        expect(callOrganizer).toHaveBeenCalledWith('set_folder_grant', {
            folder_id: 7, user_id: 'guest', user_name: 'guest', granted: true,
        });
        expect(guest).toHaveAttribute('aria-checked', 'true');
        await u.click(screen.getByRole('switch', { name: /Band/ }));
        expect(callOrganizer).toHaveBeenLastCalledWith('set_folder_grant', {
            folder_id: 7, user_id: 'band', user_name: 'Band', granted: false,
        });
    });

    it('creates a share link for the folder', async () => {
        const { callOrganizer } = setup();
        await userEvent.setup().click(await screen.findByRole('button', { name: 'Create link' }));
        expect(callOrganizer).toHaveBeenCalledWith('share_folder', { id: 7 });
    });

    it('closes with Done and with Escape', async () => {
        const { onclose } = setup();
        const u = userEvent.setup();
        await u.click(await screen.findByRole('button', { name: 'Done' }));
        await u.keyboard('{Escape}');
        expect(onclose).toHaveBeenCalledTimes(2);
    });

    it('says when the accounts cannot be loaded', async () => {
        vi.mocked(api.directory).mockImplementation(() => Promise.reject(new api.AuthApiError('network', 0)));
        setup();
        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The sign-in service can’t be reached.'));
    });

    it('says when there is nobody to share with', async () => {
        vi.mocked(api.directory).mockResolvedValue([{ username: 'user', display_name: 'User' }]);
        setup([]);
        expect(await screen.findByText('No other accounts yet.')).toBeInTheDocument();
    });
});

describe('grantsFor', () => {
    it('reads the accounts of one folder from listing data', () => {
        const ld = { folder_grants: JSON.stringify({ '7': ['band'], '9': [] }) };
        expect(grantsFor(ld, 7)).toEqual(['band']);
        expect(grantsFor(ld, 8)).toEqual([]);
    });

    it('tolerates missing or broken data', () => {
        expect(grantsFor(undefined, 7)).toEqual([]);
        expect(grantsFor({ folder_grants: '{nope' }, 7)).toEqual([]);
        expect(grantsFor({ folder_grants: '{"7": "band"}' }, 7)).toEqual([]);
    });

    it('tells whether the listing allows sharing', async () => {
        const { canShare } = await import('@/lib/share/grants');
        expect(canShare({ folder_grants: '{}' })).toBe(true);
        expect(canShare({})).toBe(false);
    });
});
