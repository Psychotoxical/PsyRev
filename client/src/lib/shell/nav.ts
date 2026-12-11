import type { Component } from 'svelte';
import Folder from '@lucide/svelte/icons/folder';
import FolderInput from '@lucide/svelte/icons/folder-input';
import Users from '@lucide/svelte/icons/users';
import UserRound from '@lucide/svelte/icons/user-round';

/** Top-level places of the app shell. */
export type View = 'folders' | 'granted' | 'users' | 'account';

export interface NavItem {
    view: View;
    /** gettext msgid (English source), translated by the caller. */
    label: string;
    /** Short label for the phone tab bar. */
    shortLabel: string;
    icon: Component;
    adminOnly?: boolean;
}

/** Marks a string for extraction into the catalog without translating it here (gettext N_ idiom). */
const t = (msgid: string): string => msgid;

const ITEMS: NavItem[] = [
    { view: 'folders', label: t('My folders'), shortLabel: t('Folders'), icon: Folder as unknown as Component },
    { view: 'granted', label: t('Shared with me'), shortLabel: t('Shared'), icon: FolderInput as unknown as Component },
    { view: 'users', label: t('Users'), shortLabel: t('Users'), icon: Users as unknown as Component, adminOnly: true },
    { view: 'account', label: t('Account'), shortLabel: t('Account'), icon: UserRound as unknown as Component },
];

export function navItems(isAdmin: boolean): NavItem[] {
    return ITEMS.filter((i) => isAdmin || !i.adminOnly);
}

/** Organizer page id of the "Shared with me" page and its sub-pages. */
export const GRANTED_PAGE_ID = 'granted';

/** Views that show the organizer's folder pages; only these follow page updates in address and title. */
export function showsFolderPage(v: View): boolean {
    return v === 'folders' || v === 'granted';
}

export function viewFromUrl(search: string): View {
    const params = new URLSearchParams(search);
    const view = params.get('view');
    if (view === 'users' || view === 'account') return view;
    const page = params.get('p');
    if (page === GRANTED_PAGE_ID || page?.startsWith(GRANTED_PAGE_ID + '.')) return 'granted';
    return 'folders';
}

export function urlForView(v: View): string {
    switch (v) {
        case 'users':
            return '?view=users';
        case 'account':
            return '?view=account';
        case 'granted':
            return '?p=' + GRANTED_PAGE_ID;
        case 'folders':
            return '/';
    }
}

/** True for a click the app should handle itself; modified or middle clicks go to the browser (new tab etc.). */
export function isPlainClick(e: MouseEvent): boolean {
    return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
}

const COLLAPSE_KEY = 'psyrev_sidebar_collapsed';

export function loadSidebarCollapsed(): boolean {
    try {
        return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
        return false;
    }
}

export function saveSidebarCollapsed(collapsed: boolean): void {
    try {
        localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
        /* storage unavailable: the choice only lasts for this page */
    }
}
