/** Data the organizer passes with a folder listing (listing_data) for the folder page header. */

export interface Crumb {
    id: number;
    title: string;
}

/** Folder path from the root to the current folder, from `listing_data.breadcrumbs` (JSON). */
export function parseBreadcrumbs(listingData: Record<string, string> | undefined): Crumb[] {
    const raw = listingData?.breadcrumbs;
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const ok = parsed.every((c) => typeof c?.id === 'number' && typeof c?.title === 'string');
        return ok ? parsed.map((c) => ({ id: c.id, title: c.title })) : [];
    } catch {
        return [];
    }
}

/** Crumb id that stands for the "Shared with me" overview rather than a folder. */
export const SHARED_ROOT_CRUMB_ID = -1;

/**
 * Trail for a folder opened from "Shared with me" (page id `granted.<ids>`): starts with a link back
 * to that overview, since the organizer's trail begins at the shared folder itself.
 */
export function withSharedRoot(crumbs: Crumb[], pageId: string | null | undefined, label: string): Crumb[] {
    if (crumbs.length === 0 || !pageId?.startsWith('granted.')) return crumbs;
    return [{ id: SHARED_ROOT_CRUMB_ID, title: label }, ...crumbs];
}
