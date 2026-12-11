<script lang="ts">
import { t } from '@/i18n';
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import ChevronLeft from '@lucide/svelte/icons/chevron-left';
import Share2 from '@lucide/svelte/icons/share-2';
import FolderPlus from '@lucide/svelte/icons/folder-plus';
import Upload from '@lucide/svelte/icons/upload';
import type { Crumb } from './folderPage';

interface Props {
    title: string;
    /** Path from the root folder to the current one (current last). */
    crumbs: Crumb[];
    /** Second line under the title, e.g. who the folder is shared with. */
    meta?: string;
    onopenfolder: (id: number) => void;
    onshare?: () => void;
    oncreatefolder?: () => void;
    onupload?: () => void;
}

let { title, crumbs, meta = '', onopenfolder, onshare, oncreatefolder, onupload }: Props = $props();

let parents = $derived(crumbs.slice(0, -1));
let parent = $derived(parents.at(-1));

function open(e: MouseEvent, id: number) {
    e.preventDefault();
    onopenfolder(id);
}
</script>

<header class="fh">
    {#if crumbs.length > 1}
        <nav class="trail" aria-label={$t('Breadcrumbs')}>
            <ol>
                {#each parents as c (c.id)}
                    <li>
                        <a href="#folder-{c.id}" onclick={(e) => open(e, c.id)}>{c.title}</a>
                        <ChevronRight size={14} aria-hidden="true" />
                    </li>
                {/each}
                <li><span aria-current="page">{crumbs.at(-1)?.title}</span></li>
            </ol>
        </nav>
    {/if}

    <div class="row">
        {#if parent}
            <button
                type="button"
                class="back"
                aria-label={$t('Back to {name}', { name: parent.title })}
                title={$t('Back to {name}', { name: parent.title })}
                onclick={() => onopenfolder(parent.id)}
            >
                <ChevronLeft size={24} aria-hidden="true" />
            </button>
        {/if}
        <div class="titles">
            <h1>{title}</h1>
            {#if meta}<p class="meta">{meta}</p>{/if}
        </div>
        <div class="actions">
            {#if onshare}
                <button type="button" class="btn" onclick={onshare} aria-label={$t('Share')}>
                    <Share2 size={18} aria-hidden="true" /><span class="lbl">{$t('Share')}</span>
                </button>
            {/if}
            {#if oncreatefolder}
                <button type="button" class="btn hide-phone" onclick={oncreatefolder} aria-label={$t('New folder')}>
                    <FolderPlus size={18} aria-hidden="true" /><span class="lbl">{$t('New folder')}</span>
                </button>
            {/if}
            {#if onupload}
                <button type="button" class="btn primary" onclick={onupload} aria-label={$t('Upload')}>
                    <Upload size={18} aria-hidden="true" /><span class="lbl">{$t('Upload')}</span>
                </button>
            {/if}
        </div>
    </div>
</header>

<style>
.fh {
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin-bottom: 24px;
}
.trail ol {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 14px;
    color: var(--muted);
}
.trail li {
    display: inline-flex;
    align-items: center;
    gap: 4px;
}
.trail a {
    color: var(--muted);
    text-decoration: none;
    border-radius: var(--radius-xs);
    padding: 2px 4px;
}
.trail a:hover {
    color: var(--text);
    background: var(--bg-hover);
}
.trail [aria-current='page'] {
    color: var(--text);
    padding: 2px 4px;
}
.row {
    display: flex;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
}
.back {
    display: none;
}
.titles {
    flex: 1;
    min-width: 0;
}
h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 36px;
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
}
.meta {
    margin: 8px 0 0;
    font-size: 14px;
    color: var(--muted);
}
.actions {
    display: flex;
    gap: 8px;
}
.btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    border-radius: var(--radius-sm);
    background: var(--bg-card);
    color: var(--text);
    font: 600 14px var(--font-ui);
    cursor: pointer;
    transition: background var(--transition-fast);
}
.btn:hover {
    background: var(--bg-hover);
}
.btn.primary {
    background: var(--accent);
    color: var(--on-accent);
}
.btn.primary:hover {
    filter: brightness(1.08);
}

@media (max-width: 599px) {
    .fh {
        margin-bottom: 12px;
        gap: 4px;
    }
    .trail {
        display: none;
    }
    .row {
        align-items: center;
        flex-wrap: nowrap;
        gap: 4px;
    }
    .back {
        display: grid;
        place-items: center;
        flex: none;
        width: 44px;
        height: 44px;
        margin-left: -12px;
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--accent);
        cursor: pointer;
    }
    h1 {
        font-size: 24px;
    }
    .meta {
        margin-top: 2px;
        font-size: 13px;
    }
    .btn {
        width: 44px;
        padding: 0;
        justify-content: center;
        background: transparent;
    }
    .btn.primary {
        width: 40px;
        min-height: 40px;
        border-radius: 999px;
    }
    .lbl,
    .hide-phone {
        display: none;
    }
}
</style>
