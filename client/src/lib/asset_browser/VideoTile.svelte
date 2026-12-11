<script lang="ts">

import ScrubbableVideoThumb from './ScrubbableVideoThumb.svelte';
import TileVisualizationOverride from './TileVisualizationOverride.svelte';
import Badges from './Badges.svelte';
import * as Proto3 from '@clapshot_protobuf/typescript';
import {rgbToCssColor, cssVariables} from './utils';
import {latestProgressReports} from '@/stores';
import {slide} from "svelte/transition";
import type { MediaProgressReport } from '@/types';
import { t, locale } from '@/i18n';
import { formatDuration, formatAddedDate } from './tileFormat';
import Ellipsis from '@lucide/svelte/icons/ellipsis';
import Film from '@lucide/svelte/icons/film';
import AudioLines from '@lucide/svelte/icons/audio-lines';
import ImageIcon from '@lucide/svelte/icons/image';


    interface Props {
        item: Proto3.MediaFile;
        visualization?: Proto3.PageItem_FolderListing_Item_Visualization|undefined;
        /** Shows a "More" button that opens the item menu. */
        onmore?: (e: MouseEvent) => void;
    }

    let { item, visualization = undefined, onmore = undefined }: Props = $props();

export function data() { return item; }

// Watch for (transcoding) progress reports from server, and update progress bar if one matches this item.
let progress: number|undefined = $state(undefined);
let progressMsg: string|undefined = $state(undefined);

// Thumbnail background: organizer colour override if any, else the theme's deep background
let basecolor = $derived(
    visualization?.baseColor ?
        rgbToCssColor(visualization.baseColor.r, visualization.baseColor.g, visualization.baseColor.b) :
        'var(--bg-deep)'
);
let duration = $derived(formatDuration(item.duration?.duration));
let added = $derived(formatAddedDate(item.addedTime, $locale));

$effect(() => {
    const report = $latestProgressReports?.find((r: MediaProgressReport) => r.mediaFileId === item.id);
    progress = report?.progress;
    progressMsg = report?.msg;
});


</script>

<div class="video-list-video video-list-selector" class:processing={progress !== undefined}>
    <div class="thumb" use:cssVariables={{basecolor}}>
        <Badges badges={visualization?.badges}/>
        {#if item.previewData?.thumbUrl}
            <ScrubbableVideoThumb
                thumbPosterUrl={item.previewData?.thumbUrl}
                thumbSheetUrl={item.previewData?.thumbSheet?.url}
                thumbSheetRows={item.previewData?.thumbSheet?.rows}
                thumbSheetCols={item.previewData?.thumbSheet?.cols}
            />
        {:else if visualization}
            <TileVisualizationOverride vis={visualization}/>
        {:else}
            <span class="placeholder" aria-hidden="true">
                {#if item.mediaType === 'audio'}<AudioLines size={28}/>{:else if item.mediaType === 'image'}<ImageIcon size={28}/>{:else}<Film size={28}/>{/if}
            </span>
        {/if}
        {#if duration}<span class="dur">{duration}</span>{/if}
        {#if progress !== undefined}
            <div transition:slide class="bar"><div class="progress-fill" style="width: {progress * 100}%"></div></div>
        {/if}
    </div>

    <div class="meta">
        <div class="text">
            <div class="title" title={item.title}>{item.title}</div>
            {#if progress !== undefined}
                <div class="sub warn">{progressMsg || $t('Processing...')}</div>
            {:else if added}
                <div class="sub">{added}</div>
            {/if}
        </div>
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
</div>

<style>
.video-list-video {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    background: var(--bg-card);
    border-radius: var(--radius);
    box-shadow: inset 0 0 0 1px var(--border);
    overflow: hidden;
    color: var(--text);
    position: relative;
    transition: box-shadow var(--transition-fast), background var(--transition-fast);
}
.thumb {
    position: relative;
    aspect-ratio: 16 / 9;
    background: var(--basecolor);
    overflow: hidden;
    display: grid;
    place-items: center;
}
.thumb :global(img) {
    width: 100%;
    height: 100%;
    object-fit: cover;
}
.placeholder {
    color: var(--muted);
}
.dur {
    position: absolute;
    right: 10px;
    bottom: 10px;
    padding: 2px 8px;
    border-radius: var(--radius-xs);
    background: rgba(17, 17, 27, 0.85);
    color: #cdd6f4;
    font: 500 12px var(--font-mono);
}
.bar {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 4px;
    background: rgba(17, 17, 27, 0.6);
}
.progress-fill {
    height: 100%;
    background: var(--warn);
}
.meta {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 6px 14px 16px;
}
.text {
    flex: 1;
    min-width: 0;
}
.title {
    font-weight: 600;
    font-size: 15px;
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.sub {
    margin-top: 2px;
    font-size: 13px;
    color: var(--muted);
}
.sub.warn {
    color: var(--warn);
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
:global(.selectedTile) .video-list-video {
    box-shadow: inset 0 0 0 2px var(--accent);
    background: var(--accent-dim);
}

/* Phones: one row per video, small thumbnail on the left */
@media (max-width: 599px) {
    .video-list-video {
        flex-direction: row;
        align-items: center;
        gap: 12px;
        background: transparent;
        box-shadow: none;
        border-radius: 0;
        overflow: visible;
    }
    .thumb {
        flex: none;
        width: 120px;
        border-radius: var(--radius-sm);
    }
    .dur {
        right: 6px;
        bottom: 5px;
        padding: 1px 6px;
        font-size: 11px;
    }
    .meta {
        flex: 1;
        min-width: 0;
        padding: 0;
    }
    .title {
        white-space: normal;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
    }
    :global(.selectedTile) .video-list-video {
        box-shadow: none;
        background: var(--accent-dim);
        border-radius: var(--radius-sm);
    }
}
</style>
