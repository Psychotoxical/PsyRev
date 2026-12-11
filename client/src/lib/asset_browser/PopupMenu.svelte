<script lang="ts">
    import { run, stopPropagation } from 'svelte/legacy';

import { onMount } from 'svelte';
import * as Proto3 from '@clapshot_protobuf/typescript';
import '@fortawesome/fontawesome-free/css/all.min.css';

    interface Props {
        x?: number;
        y?: number;
        menuLines?: Proto3.ActionDef[];
        onaction?: (event: {action: Proto3.ActionDef}) => void;
        onhide?: () => void;
    }

    let { x = $bindable(0), y = $bindable(0), menuLines = [], onaction, onhide }: Props = $props();

let menu_el: HTMLElement | null = $state(null);
let removed = $state(false);

function moveKeepMenuOnScreen() {
    if (!menu_el) return;
    const rect = menu_el.getBoundingClientRect();
        x = Math.min(window.innerWidth - rect.width, x);
        if (y > window.innerHeight - rect.height) y -= rect.height;
}
run(() => {
        moveKeepMenuOnScreen();
    });  // $: = called on any dependency change

export function hide() {
    removed = true;
    if (onhide) onhide();
}

function onClickItem(item: Proto3.ActionDef) {
    if (onaction) onaction({action: item });
    hide();
}

onMount(() => {
    if (!menu_el) return;
    // @ts-ignore
    menu_el.hide = hide;    // Export hide() to the DOM element
});

function fmtColorToCSS(c: Proto3.Color | null | undefined) {
    if (!c) return "currentColor";
    return `rgb(${c.r},${c.g},${c.b})`;
}
</script>


{#if !removed}
<nav class="popup-nav" style="position: absolute; z-index: 30; top:{y}px; left:{x}px"
    bind:this={menu_el}
>
    <div class="popupmenu">
        <ul>
            {#each menuLines as it}
                {#if it.uiProps?.label?.toLowerCase() == "hr" && !it.action?.code}
                    <hr>
                {:else if it.uiProps}
                    <li><button onclick={stopPropagation(()=>{onClickItem(it)})}>
                        {#if it.uiProps.icon?.faClass}<i class={it.uiProps.icon?.faClass.classes} style="color: {fmtColorToCSS(it.uiProps.icon?.faClass.color)}"></i>{/if}
                        {#if it.uiProps.icon?.imgUrl}<img alt="" src={it.uiProps.icon?.imgUrl} style="max-width: 2em; max-height: 2em;"/>{/if}
                        {it.uiProps.label}
                    </button></li>
                {/if}
            {/each}
        </ul>
    </div>
</nav>
{/if}

<svelte:window onclick={hide} onkeydown={(e) => { if (e.key === 'Escape' && !removed) hide(); }} />


<style>
* {
    padding: 0;
    margin: 0;
}
.popupmenu {
    display: inline-flex;
    flex-direction: column;
    min-width: 200px;
    width: max-content;
    white-space: nowrap;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    box-shadow: var(--shadow-lg);
    overflow: hidden;
}
.popupmenu ul {
    margin: 6px;
}
ul li {
    display: block;
    list-style-type: none;
}
ul li button {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 40px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--radius-xs);
    background: transparent;
    color: var(--text);
    font: 500 14px var(--font-ui);
    text-align: left;
    cursor: pointer;
}
ul li button:hover,
ul li button:focus-visible {
    background: var(--bg-hover);
}
ul li button i {
    width: 18px;
    text-align: center;
    color: var(--text-2);
}
hr {
    border: none;
    border-bottom: 1px solid var(--border-subtle);
    margin: 6px 4px;
}

/* Phones: the menu becomes a sheet at the bottom of the screen */
@media (max-width: 599px) {
    .popup-nav {
        position: fixed !important;
        top: auto !important;
        left: 0 !important;
        right: 0;
        bottom: 0;
        z-index: 60 !important;
    }
    .popupmenu {
        display: flex;
        width: 100%;
        border-radius: var(--radius) var(--radius) 0 0;
        border-bottom: 0;
        padding-bottom: env(safe-area-inset-bottom);
    }
    ul li button {
        min-height: 52px;
        font-size: 16px;
    }
}
</style>
