<script lang="ts">
import { t } from '@/i18n';
import { navItems, urlForView, isPlainClick, type View } from './nav';

interface Props {
    view: View;
    isAdmin: boolean;
    onnavigate: (v: View) => void;
}

let { view, isAdmin, onnavigate }: Props = $props();

let items = $derived(navItems(isAdmin));

function go(e: MouseEvent, v: View) {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    onnavigate(v);
}
</script>

<nav class="tabbar" aria-label={$t('Main navigation')}>
    {#each items as item (item.view)}
        {@const Icon = item.icon}
        <a
            href={urlForView(item.view)}
            class="tab"
            aria-current={view === item.view ? 'page' : undefined}
            aria-label={$t(item.label)}
            onclick={(e) => go(e, item.view)}
        >
            <Icon size={22} aria-hidden="true" />
            <span aria-hidden="true">{$t(item.shortLabel)}</span>
        </a>
    {/each}
</nav>

<style>
.tabbar {
    display: flex;
    justify-content: space-around;
    background: var(--bg-sidebar);
    border-top: 1px solid var(--border-subtle);
    padding: 6px 4px calc(6px + env(safe-area-inset-bottom));
}
.tab {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: 52px;
    border-radius: var(--radius-sm);
    color: var(--muted);
    text-decoration: none;
    font-size: 11px;
    font-weight: 500;
}
.tab[aria-current='page'] {
    color: var(--accent);
}
</style>
