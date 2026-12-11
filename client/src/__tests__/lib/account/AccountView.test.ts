import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/svelte';
import AccountView from '@/lib/account/AccountView.svelte';
import { clientConfig } from '@/stores';
import { SLOGAN } from '@/lib/brand';

beforeEach(() => clientConfig.set({ logout_url: '/auth/logout' } as any));
afterEach(cleanup);

describe('AccountView', () => {
    it('signs out with a POST form to the configured logout URL', () => {
        render(AccountView, { props: { displayName: 'User' } });
        const button = screen.getByRole('button', { name: 'Sign out' });
        const form = button.closest('form')!;
        expect(form.getAttribute('method')).toBe('post');
        expect(form.getAttribute('action')).toBe('/auth/logout');
    });

    it('offers English and German', () => {
        render(AccountView, { props: { displayName: 'User' } });
        const select = screen.getByRole('combobox', { name: 'Language' }) as HTMLSelectElement;
        expect([...select.options].map((o) => o.value)).toEqual(['en', 'de']);
    });

    it('shows the motto untranslated in About', () => {
        render(AccountView, { props: { displayName: 'User' } });
        expect(screen.getByText(SLOGAN)).toBeInTheDocument();
    });
});
