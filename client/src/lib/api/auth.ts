/**
 * Client for the sign-in service's JSON API (auth/, mounted under /htwicket/api).
 * Reads are plain GETs with the session cookie; writes carry a JSON body and the
 * `X-PsyRev: 1` header, which the service requires on every change.
 */
import { get } from 'svelte/store';
import { t as tStore } from '@/i18n';

const BASE = '/htwicket/api';

export interface Profile {
    username: string;
    display_name: string;
    is_admin: boolean;
    can_upload: boolean;
}

export interface UserRow extends Profile {
    /** Administrator through the service configuration; the app cannot change it. */
    is_admin_locked: boolean;
}

export interface DirectoryEntry {
    username: string;
    display_name: string;
}

export interface MePatch {
    display_name?: string;
    old_password?: string;
    new_password?: string;
}

export interface UserPatch {
    display_name?: string;
    is_admin?: boolean;
    can_upload?: boolean;
    password?: string;
}

export interface NewUser extends UserPatch {
    username: string;
    password: string;
}

/** A failed call; `code` is the service's error code, or "network" when it was unreachable. */
export class AuthApiError extends Error {
    constructor(public code: string, public status: number) {
        super(code);
        this.name = 'AuthApiError';
    }
}

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const init: RequestInit & { headers: Record<string, string> } = {
        method,
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
    };
    if (method !== 'GET') {
        init.headers['X-PsyRev'] = '1';
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body ?? {});
    }
    let res: Response;
    try {
        res = await fetch(BASE + path, init);
    } catch {
        throw new AuthApiError('network', 0);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
        throw new AuthApiError(typeof data?.error === 'string' ? data.error : 'unknown', res.status);
    }
    return data as T;
}

const userPath = (name: string) => `/users/${encodeURIComponent(name)}`;

export const me = () => call<Profile>('/me');
export const updateMe = (p: MePatch) => call<UserRow>('/me', 'PATCH', p);
export const listUsers = () => call<UserRow[]>('/users');
export const createUser = (u: NewUser) => call<UserRow>('/users', 'POST', u);
export const updateUser = (name: string, p: UserPatch) => call<UserRow>(userPath(name), 'PATCH', p);
export const deleteUser = (name: string) => call<{ deleted: string }>(userPath(name), 'DELETE');
export const directory = () => call<DirectoryEntry[]>('/directory');

/** Human-readable message for a failed call, in the current language. */
export function errorMessage(err: unknown): string {
    const t = get(tStore);
    const code = err instanceof AuthApiError ? err.code : '';
    switch (code) {
        case 'last_admin': return t('At least one administrator must remain.');
        case 'self_delete': return t('You can’t delete your own account.');
        case 'exists': return t('This username is taken.');
        case 'weak_password': return t('The password is too short.');
        case 'wrong_password': return t('The current password is incorrect.');
        case 'invalid_username': return t('Usernames use letters, digits and . _ - @ only.');
        case 'not_found': return t('Account not found.');
        case 'forbidden': return t('Only administrators can do this.');
        case 'unauthorized': return t('Your session has ended. Sign in again.');
        case 'network': return t('The sign-in service can’t be reached.');
        default: return t('That didn’t work. Try again.');
    }
}

/** The fields of `edited` that differ from `original`, ready for `updateUser`. */
export function changedFields(original: UserRow, edited: UserRow): UserPatch {
    const out: UserPatch = {};
    const name = edited.display_name.trim();
    if (name !== original.display_name.trim()) out.display_name = name;
    if (edited.is_admin !== original.is_admin) out.is_admin = edited.is_admin;
    if (edited.can_upload !== original.can_upload) out.can_upload = edited.can_upload;
    return out;
}
