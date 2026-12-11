import { describe, it, expect, vi, afterEach } from 'vitest';
import { get } from 'svelte/store';
import {
    me, updateMe, listUsers, createUser, updateUser, deleteUser, directory,
    AuthApiError, errorMessage, changedFields, type UserRow,
} from '@/lib/api/auth';
import { setLocale } from '@/i18n';

function mockFetch(status: number, body: unknown) {
    const fn = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), {
        status, headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fn);
    return fn;
}

afterEach(() => {
    vi.unstubAllGlobals();
    setLocale('en');
});

describe('auth api', () => {
    it('reads the profile without the write header', async () => {
        const f = mockFetch(200, { username: 'user', display_name: '', is_admin: false, can_upload: true });
        const p = await me();
        expect(p.username).toBe('user');
        const [url, init] = f.mock.calls[0];
        expect(url).toBe('/htwicket/api/me');
        expect(init.method ?? 'GET').toBe('GET');
        expect(init.credentials).toBe('same-origin');
    });

    it('sends writes as JSON with the app header', async () => {
        const f = mockFetch(200, {});
        await updateMe({ display_name: 'Band' });
        const [url, init] = f.mock.calls[0];
        expect(url).toBe('/htwicket/api/me');
        expect(init.method).toBe('PATCH');
        expect(init.headers['X-PsyRev']).toBe('1');
        expect(init.headers['Content-Type']).toBe('application/json');
        expect(JSON.parse(init.body)).toEqual({ display_name: 'Band' });
    });

    it('addresses users by encoded name', async () => {
        const f = mockFetch(200, {});
        await updateUser('a b', { can_upload: false });
        expect(f.mock.calls[0][0]).toBe('/htwicket/api/users/a%20b');
        await deleteUser('band');
        expect(f.mock.calls[1][0]).toBe('/htwicket/api/users/band');
        expect(f.mock.calls[1][1].method).toBe('DELETE');
    });

    it('lists users, creates one, reads the directory', async () => {
        const f = mockFetch(200, []);
        await listUsers();
        await createUser({ username: 'band', password: 'longenough' });
        await directory();
        expect(f.mock.calls.map((c) => [c[0], c[1].method ?? 'GET'])).toEqual([
            ['/htwicket/api/users', 'GET'],
            ['/htwicket/api/users', 'POST'],
            ['/htwicket/api/directory', 'GET'],
        ]);
    });

    it('turns an error body into AuthApiError with its code', async () => {
        mockFetch(409, { error: 'last_admin' });
        await expect(updateUser('user', { is_admin: false })).rejects.toMatchObject({ code: 'last_admin', status: 409 });
    });

    it('reports an unreachable service as code "network"', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
        const err = await me().catch((e) => e);
        expect(err).toBeInstanceOf(AuthApiError);
        expect(err.code).toBe('network');
    });
});

describe('errorMessage', () => {
    it('translates the last-admin code', () => {
        setLocale('de');
        expect(errorMessage(new AuthApiError('last_admin', 409))).toBe('Mindestens ein Administrator muss bleiben.');
        setLocale('en');
        expect(errorMessage(new AuthApiError('last_admin', 409))).toBe('At least one administrator must remain.');
    });

    it('has a readable fallback for unknown codes and other errors', () => {
        expect(errorMessage(new AuthApiError('something_new', 500))).toBe('That didn’t work. Try again.');
        expect(errorMessage(new Error('boom'))).toBe('That didn’t work. Try again.');
    });
});

describe('changedFields', () => {
    const base: UserRow = {
        username: 'band', display_name: 'Band', is_admin: false, is_admin_locked: false, can_upload: true,
    };

    it('returns only edited fields', () => {
        expect(changedFields(base, { ...base, can_upload: false })).toEqual({ can_upload: false });
        expect(changedFields(base, { ...base })).toEqual({});
    });

    it('trims the display name before comparing', () => {
        expect(changedFields(base, { ...base, display_name: ' Band ' })).toEqual({});
        expect(changedFields(base, { ...base, display_name: 'Crew' })).toEqual({ display_name: 'Crew' });
    });
});
