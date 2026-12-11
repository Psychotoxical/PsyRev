import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import UsersView from '@/lib/admin/UsersView.svelte';
import * as api from '@/lib/api/auth';
import type { UserRow } from '@/lib/api/auth';

vi.mock('@/lib/api/auth', async (orig) => ({
    ...(await orig<typeof import('@/lib/api/auth')>()),
    listUsers: vi.fn(),
    createUser: vi.fn(),
    updateUser: vi.fn(),
    deleteUser: vi.fn(),
}));

const rows: UserRow[] = [
    { username: 'admin', display_name: '', is_admin: true, is_admin_locked: true, can_upload: true },
    { username: 'band', display_name: 'Band', is_admin: false, is_admin_locked: false, can_upload: true },
    { username: 'user', display_name: 'User', is_admin: true, is_admin_locked: false, can_upload: true },
];

beforeEach(() => {
    vi.mocked(api.listUsers).mockResolvedValue(structuredClone(rows));
    vi.mocked(api.updateUser).mockImplementation(async (name, p) => ({ ...rows.find((r) => r.username === name)!, ...p }) as UserRow);
    vi.mocked(api.createUser).mockImplementation(async (u) => ({
        username: u.username, display_name: u.display_name ?? '', is_admin: !!u.is_admin, is_admin_locked: false, can_upload: u.can_upload ?? true,
    }));
    vi.mocked(api.deleteUser).mockResolvedValue({ deleted: 'band' });
});
afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const onaccountdeleted = vi.fn();
const view = () => render(UsersView, { props: { meUsername: 'user', onaccountdeleted } });
const u = () => userEvent.setup();

async function openUser(name: RegExp) {
    await u().click(await screen.findByRole('button', { name }));
    return screen.getByRole('form', { name: /./ });
}

describe('UsersView', () => {
    it('lists accounts with role and upload right', async () => {
        view();
        const band = await screen.findByRole('button', { name: /Band/ });
        expect(band).toHaveTextContent('Member');
        expect(band).toHaveTextContent('band');
        expect(screen.getByRole('button', { name: /^admin/ })).toHaveTextContent('Admin');
    });

    it('saves only the changed fields', async () => {
        view();
        const form = await openUser(/Band/);
        await u().click(within(form).getByRole('switch', { name: 'Can upload' }));
        await u().click(within(form).getByRole('button', { name: 'Save' }));
        expect(api.updateUser).toHaveBeenCalledWith('band', { can_upload: false });
    });

    it('shows why the last admin cannot be demoted', async () => {
        vi.mocked(api.updateUser).mockRejectedValue(new api.AuthApiError('last_admin', 409));
        view();
        const form = await openUser(/User/);
        await u().click(within(form).getByRole('switch', { name: /Administrator/ }));
        await u().click(within(form).getByRole('button', { name: 'Save' }));
        expect(await within(form).findByRole('alert')).toHaveTextContent('At least one administrator must remain.');
    });

    it('locks the admin switch for accounts the server configuration makes admin', async () => {
        view();
        const form = await openUser(/^admin/);
        expect(within(form).getByRole('switch', { name: /Administrator/ })).toBeDisabled();
    });

    it('resets a password', async () => {
        view();
        const form = await openUser(/Band/);
        await u().click(within(form).getByRole('button', { name: 'Reset password' }));
        await u().type(within(form).getByLabelText('New password'), 'newpassword1');
        await u().click(within(form).getByRole('button', { name: 'Save' }));
        expect(api.updateUser).toHaveBeenCalledWith('band', { password: 'newpassword1' });
    });

    it('adds an account and shows it in the list', async () => {
        view();
        await u().click(await screen.findByRole('button', { name: 'Add user' }));
        const form = screen.getByRole('form', { name: 'Add user' });
        await u().type(within(form).getByLabelText('Display name'), 'Crew');
        await u().type(within(form).getByLabelText('Username'), 'crew');
        await u().type(within(form).getByLabelText('Password'), 'crewpassword');
        await u().click(within(form).getByRole('switch', { name: 'Can upload' }));
        await u().click(within(form).getByRole('button', { name: 'Save' }));
        expect(api.createUser).toHaveBeenCalledWith({
            username: 'crew', password: 'crewpassword', display_name: 'Crew', is_admin: false, can_upload: false,
        });
        expect(await screen.findByRole('button', { name: /Crew/ })).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('Saved.');
    });

    it('deletes after confirmation, never the own account', async () => {
        view();
        let form = await openUser(/User/);
        expect(within(form).queryByRole('button', { name: 'Delete' })).toBeNull();

        form = await openUser(/Band/);
        await u().click(within(form).getByRole('button', { name: 'Delete' }));
        expect(api.deleteUser).not.toHaveBeenCalled();
        await u().click(screen.getByRole('button', { name: 'Delete Band' }));
        expect(api.deleteUser).toHaveBeenCalledWith('band');
        await waitFor(() => expect(onaccountdeleted).toHaveBeenCalledWith('band'));
        await waitFor(() => expect(screen.queryByRole('button', { name: /Band/ })).toBeNull());
    });

    it('says when the list cannot be loaded', async () => {
        vi.mocked(api.listUsers).mockRejectedValue(new api.AuthApiError('forbidden', 403));
        view();
        expect(await screen.findByRole('alert')).toHaveTextContent('Only administrators can do this.');
    });
});
