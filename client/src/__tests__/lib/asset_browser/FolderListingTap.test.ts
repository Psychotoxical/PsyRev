/**
 * One tap or click opens an item; selection needs Ctrl/Cmd or Shift; every tile has a "More" button.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/svelte';
import { get } from 'svelte/store';
import FolderListing from '@/lib/asset_browser/FolderListing.svelte';
import { selectedTiles, serverDefinedActions, latestProgressReports } from '@/stores';
import { createMediaFile, createFolderListingItem } from '../../mocks/protobuf-factories';

vi.mock('@/lib/asset_browser/ScrubbableVideoThumb.svelte', () => ({
    default: vi.fn().mockImplementation(() => ({
        $$: { on_mount: [], on_destroy: [], before_update: [], after_update: [] },
        $set: vi.fn(), $on: vi.fn(), $destroy: vi.fn(),
    })),
}));
const dndOptions: any[] = [];
vi.mock('svelte-dnd-action', () => ({
    dndzone: (_node: HTMLElement, opts: any) => { dndOptions.push(opts); return { update() {}, destroy() {} }; },
    TRIGGERS: {}, SOURCES: {}, SHADOW_ITEM_MARKER_PROPERTY_NAME: Symbol('shadow'),
}));

function makeItems() {
    const video = createFolderListingItem({
        mediaFile: createMediaFile({ id: 'v1', title: 'Rough cut' }) as any,
        openAction: { lang: 'javascript', code: 'open' } as any,
        popupActions: ['popup_rename'],
    } as any);
    return [{ id: 'v1', obj: video as any }];
}

let popup: HTMLElement;
beforeEach(() => {
    selectedTiles.set({});
    latestProgressReports.set([]);
    serverDefinedActions.set({ popup_rename: { uiProps: { label: 'Rename' }, action: { code: 'x' } } } as any);
    popup = document.createElement('span');
    popup.id = 'popup-container';
    document.body.appendChild(popup);
});
afterEach(() => {
    cleanup();
    popup.remove();
});

describe('FolderListing single tap', () => {
    it('opens an item with one click', async () => {
        const onopenitem = vi.fn();
        render(FolderListing, { props: { listingData: {}, items: makeItems(), onopenitem } });
        await fireEvent.click(screen.getByRole('listitem', { name: /Rough cut/ }));
        expect(onopenitem).toHaveBeenCalledOnce();
        expect(onopenitem.mock.calls[0][0].item.mediaFile.id).toBe('v1');
    });

    it('selects instead of opening with Ctrl+click', async () => {
        const onopenitem = vi.fn();
        render(FolderListing, { props: { listingData: {}, items: makeItems(), onopenitem } });
        const tile = screen.getByRole('listitem', { name: /Rough cut/ });
        await fireEvent.mouseUp(tile, { ctrlKey: true, button: 0 });
        await fireEvent.click(tile, { ctrlKey: true });
        expect(onopenitem).not.toHaveBeenCalled();
        expect(Object.keys(get(selectedTiles))).toEqual(['v1']);
        expect(tile).toHaveClass('selectedTile');
    });

    it('opens with Enter', async () => {
        const onopenitem = vi.fn();
        render(FolderListing, { props: { listingData: {}, items: makeItems(), onopenitem } });
        const tile = screen.getByRole('listitem', { name: /Rough cut/ });
        tile.focus();
        await fireEvent.keyDown(tile, { key: 'Enter' });
        expect(onopenitem).toHaveBeenCalledOnce();
    });

    it('opens the item menu with the More button, without opening the item', async () => {
        const onopenitem = vi.fn();
        render(FolderListing, { props: { listingData: {}, items: makeItems(), onopenitem } });
        await fireEvent.click(screen.getByRole('button', { name: 'More' }));
        expect(onopenitem).not.toHaveBeenCalled();
        expect(popup.textContent).toContain('Rename');
    });
});

describe('FolderListing on touch screens', () => {
    it('opens an item from the plain click event the drag library sends after a tap', async () => {
        // svelte-dnd-action cancels the native click of a touch and dispatches `new Event("click")`
        // on touchend instead: no MouseEvent, so there is no `button` property.
        const onopenitem = vi.fn();
        render(FolderListing, { props: { listingData: {}, items: makeItems(), onopenitem } });
        const tile = screen.getByRole('listitem', { name: /Rough cut/ });
        const inner = tile.firstElementChild ?? tile;
        inner.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }));
        expect(onopenitem).toHaveBeenCalledOnce();
    });

    it('lets a touch scroll the page unless the finger is held, so a tap is not a drag', () => {
        dndOptions.length = 0;
        render(FolderListing, { props: { listingData: {}, items: makeItems(), dragDisabled: false } });
        expect(dndOptions.at(-1).delayTouchStart).toBeGreaterThanOrEqual(300);
    });
});
