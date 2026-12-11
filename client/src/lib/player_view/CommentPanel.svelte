<script lang="ts">
import type { Snippet } from 'svelte';
import { t } from '@/i18n';
import PanelRightClose from '@lucide/svelte/icons/panel-right-close';
import MessageSquare from '@lucide/svelte/icons/message-square';
import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';

const STORAGE_KEY = 'psyrev_comments_collapsed';

interface Props {
    count: number;
    /** Label of the current sort order; the sort button only shows with `onsort`. */
    sortLabel?: string;
    onsort?: () => void;
    /** The comment list. */
    children: Snippet;
    /** The form for writing a comment. */
    composer: Snippet;
    /** Optional extra block under the list (subtitles). */
    footer?: Snippet;
}

let { count, sortLabel = '', onsort, children, composer, footer }: Props = $props();

function loadCollapsed(): boolean {
    try { return localStorage.getItem(STORAGE_KEY) === '1'; } catch { return false; }
}
let collapsed = $state(loadCollapsed());

function setCollapsed(v: boolean) {
    collapsed = v;
    try { localStorage.setItem(STORAGE_KEY, v ? '1' : '0'); } catch { /* private mode */ }
}
</script>

<aside class="panel" class:collapsed aria-label={$t('Comments')}>
    {#if collapsed}
        <button
            type="button"
            class="rail"
            aria-label={$t('Show comments')}
            title={$t('Show comments')}
            aria-expanded="false"
            onclick={() => setCollapsed(false)}
        >
            <MessageSquare size={20} aria-hidden="true" />
            <span class="rail-count">{count}</span>
        </button>
    {:else}
        <div class="head">
            <h2>{$t('Comments')} <span class="count">{count}</span></h2>
            {#if onsort}
                <button type="button" class="sort" onclick={onsort}>
                    <ArrowUpDown size={15} aria-hidden="true" />{sortLabel}
                </button>
            {/if}
            <button
                type="button"
                class="collapse"
                aria-label={$t('Hide comments')}
                title={$t('Hide comments')}
                aria-expanded="true"
                onclick={() => setCollapsed(true)}
            >
                <PanelRightClose size={18} aria-hidden="true" />
            </button>
        </div>
        <div class="list">
            {@render children()}
            {#if footer}{@render footer()}{/if}
        </div>
        <div class="composer">
            {@render composer()}
        </div>
    {/if}
</aside>

<style>
.panel {
    display: flex;
    flex-direction: column;
    width: 380px;
    flex: none;
    min-height: 0;
    background: var(--bg-sidebar);
    border-left: 1px solid var(--border-subtle);
}
.panel.collapsed {
    width: 56px;
}
.head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 18px 16px 12px 20px;
}
h2 {
    flex: 1;
    margin: 0;
    font: 700 17px var(--font-display);
}
.count {
    color: var(--muted);
    font-weight: 500;
}
.sort,
.collapse,
.rail {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    background: transparent;
    color: var(--text-2);
    cursor: pointer;
    border-radius: var(--radius-xs);
}
.sort {
    min-height: 32px;
    padding: 0 10px;
    font: 500 13px var(--font-ui);
}
.collapse {
    justify-content: center;
    width: 32px;
    height: 32px;
}
.sort:hover,
.collapse:hover,
.rail:hover {
    background: var(--bg-hover);
    color: var(--text);
}
.rail {
    flex-direction: column;
    margin: 12px auto 0;
    padding: 10px 8px;
    font: 600 12px var(--font-ui);
}
.list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 0 16px 16px;
}
.composer {
    flex: none;
    padding: 14px 16px 18px;
    border-top: 1px solid var(--border-subtle);
}

/* Phones and narrow windows: comments sit under the video, always open */
@media (max-width: 899px) {
    .panel,
    .panel.collapsed {
        width: 100%;
        flex: 1;
        border-left: 0;
        border-top: 1px solid var(--border-subtle);
        background: var(--bg-app);
    }
    .head {
        padding: 8px 16px;
    }
    h2 {
        font-size: 16px;
    }
    .collapse {
        display: none;
    }
    .list {
        padding: 0 12px 12px;
        gap: 8px;
    }
    .composer {
        padding: 10px 12px calc(10px + env(safe-area-inset-bottom));
        background: var(--bg-sidebar);
    }
}
</style>
