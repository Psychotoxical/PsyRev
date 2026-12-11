<script lang="ts">
import type { Snippet } from 'svelte';
import Sidebar from './Sidebar.svelte';
import TabBar from './TabBar.svelte';
import { loadSidebarCollapsed, saveSidebarCollapsed, type View } from './nav';

interface Props {
    view: View;
    isAdmin: boolean;
    displayName: string;
    onnavigate: (v: View) => void;
    /** Hides the phone tab bar, e.g. while a video is open. */
    immersive?: boolean;
    children?: Snippet;
}

let { view, isAdmin, displayName, onnavigate, immersive = false, children }: Props = $props();

let collapsed = $state(loadSidebarCollapsed());

function toggleCollapse() {
    collapsed = !collapsed;
    saveSidebarCollapsed(collapsed);
}
</script>

<div class="shell" class:immersive>
    {#if !immersive}
        <div class="side">
            <Sidebar {view} {isAdmin} {displayName} {collapsed} {onnavigate} ontogglecollapse={toggleCollapse} />
        </div>
    {/if}
    <main class="content" id="main-content">
        {@render children?.()}
    </main>
    {#if !immersive}
        <div class="tabs">
            <TabBar {view} {isAdmin} {onnavigate} />
        </div>
    {/if}
</div>

<style>
.shell {
    display: grid;
    grid-template-columns: auto 1fr;
    grid-template-rows: 1fr;
    height: 100vh;
    height: 100dvh;
    background: var(--bg-app);
    color: var(--text);
}
.side {
    min-height: 0;
}
.shell.immersive {
    grid-template-columns: 1fr;
}
.content {
    min-width: 0;
    min-height: 0;
    overflow: auto;
}
.tabs {
    display: none;
}

@media (max-width: 899px) {
    .shell {
        grid-template-columns: 1fr;
        grid-template-rows: 1fr auto;
    }
    .side {
        display: none;
    }
    .tabs {
        display: block;
    }
}
</style>
