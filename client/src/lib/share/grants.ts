/** Per-account folder access as the organizer reports it in listing_data.folder_grants. */

type ListingData = Record<string, string> | undefined;

function parse(listingData: ListingData): Record<string, unknown> | null {
    const raw = listingData?.folder_grants;
    if (!raw) return null;
    try {
        const v = JSON.parse(raw);
        return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
    } catch {
        return null;
    }
}

/** Accounts that can see folder `folderId` (empty when unknown). */
export function grantsFor(listingData: ListingData, folderId: number): string[] {
    const list = parse(listingData)?.[String(folderId)];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
}

/** The organizer sends folder_grants only to whoever may change them (owner or admin). */
export function canShare(listingData: ListingData): boolean {
    return parse(listingData) !== null;
}
