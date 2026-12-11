<script lang="ts">
import { onMount } from 'svelte';
import { Dropdown, DropdownItem, DropdownDivider } from 'flowbite-svelte';
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import Ellipsis from '@lucide/svelte/icons/ellipsis';
import Link from '@lucide/svelte/icons/link';
import Download from '@lucide/svelte/icons/download';
import UsersRound from '@lucide/svelte/icons/users-round';
import LogOut from '@lucide/svelte/icons/log-out';
import FileInput from '@lucide/svelte/icons/file-input';
import FileOutput from '@lucide/svelte/icons/file-output';
import * as Proto3 from '@clapshot_protobuf/typescript';
import { curVideo, mediaFileId, collabId, playerHeaderHtml, latestProgressReports } from '@/stores';
import type { MediaProgressReport } from '@/types';
import { t } from '@/i18n';
import EDLImport from '@/lib/tools/EDLImport.svelte';
import ExportDialog from '@/lib/tools/comment-export/ExportDialog.svelte';

interface Props {
    onback: () => void;
    onaddcomments?: (comments: Proto3.Comment[]) => void;
}

let { onback, onaddcomments }: Props = $props();

let progressMsg: string | undefined = $state(undefined);
let isEDLImportOpen = $state(false);
let isExportOpen = $state(false);
const sessionId = Math.random().toString(36).substring(2, 15);

onMount(() =>
    latestProgressReports.subscribe((reports: MediaProgressReport[]) => {
        progressMsg = reports.find((r) => r.mediaFileId === $mediaFileId)?.msg;
    }),
);

async function copyLink() {
    const url = window.location.href.split('?')[0] + `?vid=${$mediaFileId}`;
    try {
        await navigator.clipboard.writeText(url);
        alert($t('Link copied to clipboard.\nSend it to reviewers who have user accounts here.'));
    } catch (err) {
        console.error('Failed to copy link: ', err);
    }
}
</script>

<header class="vh">
    <button type="button" class="icon-btn" onclick={onback} aria-label={$t('Back')} title={$t('Back')}>
        <ArrowLeft size={20} aria-hidden="true" />
    </button>

    <div class="title">
        {#if $playerHeaderHtml}
            <span data-testid="player-header-html">{@html $playerHeaderHtml}</span>
        {:else}
            <h1>{$curVideo?.title ?? $mediaFileId}</h1>
        {/if}
        {#if progressMsg}
            <p class="progress" role="status">{progressMsg}</p>
        {/if}
    </div>

    {#if $collabId}
        <span class="live" role="status">{$t('Watching together', { context: 'collab' })}</span>
    {/if}

    <button type="button" class="icon-btn" aria-label={$t('More')} title={$t('More')}>
        <Ellipsis size={20} aria-hidden="true" />
    </button>
    <Dropdown class="w-64 text-sm clapshot-dropdown" simple placement="bottom-end">
        <DropdownItem onclick={copyLink} class="menu-row"><Link size={16} aria-hidden="true" /> {$t('Copy link')}</DropdownItem>
        {#if $curVideo?.origUrl}
            <DropdownItem class="menu-row" href={$curVideo.origUrl} download><Download size={16} aria-hidden="true" /> {$t('Download original')}</DropdownItem>
        {/if}
        {#if $collabId}
            <DropdownItem class="menu-row" href="?vid={$mediaFileId}"><LogOut size={16} aria-hidden="true" /> {$t('Stop watching together', { context: 'collab' })}</DropdownItem>
        {:else if !$playerHeaderHtml}
            <DropdownItem class="menu-row" href="?vid={$mediaFileId}&collab={sessionId}"><UsersRound size={16} aria-hidden="true" /> {$t('Watch together', { context: 'collab' })}</DropdownItem>
        {/if}
        <DropdownDivider />
        <DropdownItem class="menu-row" onclick={() => (isExportOpen = true)}><FileOutput size={16} aria-hidden="true" /> {$t('Export comments')}</DropdownItem>
        <DropdownItem class="menu-row" onclick={() => (isEDLImportOpen = true)}><FileInput size={16} aria-hidden="true" /> {$t('Import EDL as comments')}</DropdownItem>
    </Dropdown>
</header>

<EDLImport bind:isOpen={isEDLImportOpen} onaddcomments={(c: Proto3.Comment[]) => onaddcomments?.(c)} />
<ExportDialog bind:isOpen={isExportOpen} />

<style>
.vh {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 56px;
    padding: 6px 12px;
    border-bottom: 1px solid var(--border-subtle);
    background: var(--bg-app);
}
.title {
    flex: 1;
    min-width: 0;
}
h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.progress {
    margin: 0;
    font-size: 12px;
    color: var(--muted);
}
.live {
    flex: none;
    padding: 2px 10px;
    border-radius: 999px;
    background: var(--accent-dim);
    color: var(--accent);
    font-size: 12px;
    font-weight: 600;
}
.icon-btn {
    flex: none;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-2);
    cursor: pointer;
}
.icon-btn:hover {
    background: var(--bg-hover);
    color: var(--text);
}
:global(.clapshot-dropdown .menu-row) {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 40px;
}
</style>
