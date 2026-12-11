import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import ProfileCard from '@/lib/account/ProfileCard.svelte';
import * as api from '@/lib/api/auth';

vi.mock('@/lib/api/auth', async (orig) => ({
    ...(await orig<typeof import('@/lib/api/auth')>()),
    me: vi.fn(),
    updateMe: vi.fn(),
}));

beforeEach(() => {
    vi.mocked(api.me).mockResolvedValue({ username: 'user', display_name: 'User', is_admin: false, can_upload: true });
    vi.mocked(api.updateMe).mockResolvedValue({} as api.UserRow);
});
afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('ProfileCard', () => {
    it('changes the display name', async () => {
        render(ProfileCard);
        const u = userEvent.setup();
        const name = await screen.findByLabelText('Display name');
        expect(name).toHaveValue('User');
        await u.clear(name);
        await u.type(name, 'Band');
        await u.click(screen.getByRole('button', { name: 'Save name' }));
        expect(api.updateMe).toHaveBeenCalledWith({ display_name: 'Band' });
        expect(await screen.findByRole('status')).toHaveTextContent('Saved.');
    });

    it('changes the password with the current one', async () => {
        render(ProfileCard);
        const u = userEvent.setup();
        await u.type(await screen.findByLabelText('Current password'), 'oldpassword');
        await u.type(screen.getByLabelText('New password'), 'newpassword1');
        await u.click(screen.getByRole('button', { name: 'Change password' }));
        expect(api.updateMe).toHaveBeenCalledWith({ old_password: 'oldpassword', new_password: 'newpassword1' });
        expect(screen.getByLabelText('Current password')).toHaveValue('');
    });

    it('shows a wrong current password', async () => {
        vi.mocked(api.updateMe).mockRejectedValue(new api.AuthApiError('wrong_password', 400));
        render(ProfileCard);
        const u = userEvent.setup();
        await u.type(await screen.findByLabelText('Current password'), 'nope');
        await u.type(screen.getByLabelText('New password'), 'newpassword1');
        await u.click(screen.getByRole('button', { name: 'Change password' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('The current password is incorrect.');
    });

    it('stays out of the way when the sign-in service is not there', async () => {
        vi.mocked(api.me).mockRejectedValue(new api.AuthApiError('network', 0));
        const { container } = render(ProfileCard);
        await new Promise((r) => setTimeout(r, 0));
        expect(container.querySelector('input')).toBeNull();
    });
});
