<script lang="ts">

import { dndzone, TRIGGERS, SOURCES } from 'svelte-dnd-action';
import { selectedTiles } from '@/stores';
import * as Proto3 from '@clapshot_protobuf/typescript';
import VideoTile from './VideoTile.svelte';
import {rgbToCssColor, cssVariables, dropContainsFolder} from './utils';
import {acts} from '@tadashi/svelte-notification';
import { t } from "@/i18n";
import FolderIcon from '@lucide/svelte/icons/folder';
import Ellipsis from '@lucide/svelte/icons/ellipsis';

    interface Props {
        id?: any;
        name?: string;
        preview_items?: Proto3.PageItem_FolderListing_Item[];
        visualization?: Proto3.PageItem_FolderListing_Item_Visualization|undefined;
        showAsMediaTile?: boolean;
        ondropitemsinto?: (event: {folderId: any, items: any[]}) => void;
        onrejectdrop?: () => void;
        /** Shows a "More" button that opens the item menu. */
        onmore?: (e: MouseEvent) => void;
    }

    let {
        id = {},
        name = "",
        preview_items = [],
        visualization = undefined,
        showAsMediaTile = false,
        ondropitemsinto,
        onrejectdrop,
        onmore = undefined
    }: Props = $props();

// If showAsMediaTile is true, this folder should render as a media tile,
// previewing preview_items[0] (the active media), with the folder's title as the label.
let mediaTileFile = $derived(
    preview_items[0]?.mediaFile ? {...preview_items[0].mediaFile, title: name} : null);



// This only holds a DnD item temporarily during keyboard DnD, and shadow items
// when reordering by pointer.
let dndItems: any = $state([]);

function onSink(e: any) {
	console.log("Sunk #" + e.detail.items[0].id + " into #" + id)

    // Add multiselected items
    let newItems = [...e.detail.items].concat(
        Object.keys($selectedTiles).length ? [...Object.values($selectedTiles)] : []);
    // Remove duplicates
    newItems = newItems.filter((item, pos) =>
        newItems.map((mi) => mi['id']).indexOf(item['id']) === pos );

    // Media-tile folders (e.g. version sets) accept media files only -- reject folder drops.
    if (showAsMediaTile && dropContainsFolder(newItems)) {
        acts.add({mode: 'warning', message: $t("This target accepts media — folders can’t be dropped here."), lifetime: 5});
        dndItems = [];
        // dnd already pulled the dragged item out of the source listing; request a re-render so it reappears.
        onrejectdrop?.();
        return;
    }

    if (ondropitemsinto) ondropitemsinto({'folderId': id, 'items': newItems});

    dndItems = [];
}

function consider(e: any) {
	if (e.detail.info.trigger == TRIGGERS.DRAG_STOPPED &&
		  e.detail.info.source == SOURCES.KEYBOARD) {
		// On keyboard drag, DRAG_STOPPED on consider() is the _real_ "finalize" state
		onSink(e);
	} else {
		dndItems = e.detail.items;
	}
}

function finalize(e: any) {
	if (e.detail.info.source == SOURCES.KEYBOARD) {
		// On keyboard, dragged item can be taken back out by another (shift-)tab key hit,
		// so we have to keep in `items` for now:
		dndItems = e.detail.items;
	} else {
		// On pointer, finalize() is actually final. Sink the item.
		onSink(e);
	}
}

// Folder icon colour: organizer override if any, else the accent colour.
let basecolor = $derived(visualization?.baseColor ?
    rgbToCssColor(visualization.baseColor.r, visualization.baseColor.g, visualization.baseColor.b) :
    'var(--accent)');

</script>


<div class="folder-tile video-list-selector"
    class:media={showAsMediaTile}
    class:draggingOver={dndItems.length>0}
    use:cssVariables={{basecolor}}
>
    <div class="{showAsMediaTile ? 'media-tile-zone' : 'video-list-folder'}"
        use:dndzone="{{items: dndItems, morphDisabled: true, dragDisabled: true, zoneTabIndex: -1, centreDraggedOnCursor: true}}"
        onconsider={consider}
        onfinalize={finalize}
    >
    {#each dndItems as _item, _i}<span></span>{/each}
    </div>

    {#if showAsMediaTile}
    <div class="media-tile-content">
        {#if mediaTileFile}
            <VideoTile item={mediaTileFile} visualization={visualization} {onmore}/>
        {/if}
    </div>
    {:else}
    <div class="folder-deco">
        <span class="icon" aria-hidden="true"><FolderIcon size={22}/></span>
        <span class="name" title={name}>{name}</span>
        {#if onmore}
            <button
                type="button"
                class="more"
                aria-label={$t('More')}
                title={$t('More')}
                onmousedown={(e) => e.stopPropagation()}
                ontouchstart={(e) => e.stopPropagation()}
                onclick={(e) => { e.stopPropagation(); onmore?.(e); }}
            ><Ellipsis size={18} aria-hidden="true"/></button>
        {/if}
    </div>
    {/if}
</div>

<style>
.folder-tile {
    position: relative;
    width: 100%;
    height: 100%;
}
.media-tile-zone,
.video-list-folder {
    position: absolute;
    inset: 0;
    border-radius: var(--radius);
}
.media-tile-content {
    position: relative;
    height: 100%;
}
.folder-deco {
    position: relative;
    display: flex;
    align-items: center;
    gap: 14px;
    height: 72px;
    padding: 0 6px 0 16px;
    box-sizing: border-box;
    background: var(--bg-card);
    border-radius: var(--radius);
    box-shadow: inset 0 0 0 1px var(--border);
    color: var(--text);
    pointer-events: none;
    transition: box-shadow var(--transition-fast), background var(--transition-fast);
}
.folder-deco .more {
    pointer-events: auto;
}
.icon {
    flex: none;
    color: var(--basecolor);
    display: grid;
}
.name {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    font-size: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.more {
    flex: none;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: var(--text-2);
    cursor: pointer;
}
.more:hover {
    background: var(--bg-hover);
    color: var(--text);
}
:global(.selectedTile) .folder-deco {
    box-shadow: inset 0 0 0 2px var(--accent);
    background: var(--accent-dim);
}
:global(.activeDropTarget) .folder-deco,
.draggingOver .folder-deco {
    box-shadow: inset 0 0 0 2px var(--accent);
    background: var(--accent-dim);
}
@media (max-width: 599px) {
    .folder-deco {
        height: 60px;
        border-radius: 14px;
    }
}
</style>
