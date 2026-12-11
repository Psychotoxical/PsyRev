<script lang="ts">
    import { preventDefault } from 'svelte/legacy';

import '@fortawesome/fontawesome-free/css/all.min.css';
import { fade } from "svelte/transition";

import { videoIsReady } from '@/stores';
import { t } from '@/i18n';
import Undo2 from '@lucide/svelte/icons/undo-2';
import Redo2 from '@lucide/svelte/icons/redo-2';
import Clock from '@lucide/svelte/icons/clock';
import PenLine from '@lucide/svelte/icons/pen-line';
import SendHorizontal from '@lucide/svelte/icons/send-horizontal';


interface Props {
    onbuttonclicked?: (event: {action: string, comment_text?: string, is_timed?: boolean, is_draw_mode?: boolean, color?: string}) => void;
}

let { onbuttonclicked }: Props = $props();

let inputText: any = $state();
let drawMode = $state(false);
let timedComment = $state(true);
let curColor = $state("red");

export function forceDrawMode(on: boolean) {
    drawMode = on;
}

function sendDrawModeToParent() {
    if (onbuttonclicked) onbuttonclicked({'action': 'draw', 'is_draw_mode': drawMode});
}
function onClickSend() {
    if (onbuttonclicked) onbuttonclicked({'action': 'send', 'comment_text': inputText, 'is_timed': timedComment});
    inputText = "";
    drawMode = false;
    sendDrawModeToParent();
}
function onClickDraw() {
    drawMode = !drawMode;
    if (drawMode) { timedComment = true; }  // Drawings make no sense without a timecode.
    sendDrawModeToParent();
}
function onColorSelected(c: string) {
    curColor = c;
    if (onbuttonclicked) onbuttonclicked({'action': 'color_select', 'color': c});
}
function onUndoRedo(is_undo: boolean) {
    if (is_undo && onbuttonclicked) {
        onbuttonclicked({'action': 'undo'});
    } else if (!is_undo && onbuttonclicked) {
        onbuttonclicked({'action': 'redo'});
    }
}

function onTextChange(e: any) {
    if (e.target.value.length > 0 && onbuttonclicked) {
        onbuttonclicked({'action': 'text_input'});
    }
    return false;
}

</script>


<div class="composer-wrap">
    {#if drawMode}
        <div class="palette" transition:fade="{{duration: 100}}">
            <button type="button" class="tool" title={$t("Undo", { context: "comment" })} aria-label={$t("Undo", { context: "comment" })} onclick={()=>onUndoRedo(true)}><Undo2 size={18} aria-hidden="true"/></button>
            <button type="button" class="tool" title={$t("Redo", { context: "comment" })} aria-label={$t("Redo", { context: "comment" })} onclick={()=>onUndoRedo(false)}><Redo2 size={18} aria-hidden="true"/></button>
            {#each ["red", "green", "blue", "cyan", "yellow", "black", "white"] as c}
                <button type="button" class="swatch" class:active={curColor==c} style="background: {c};" aria-label={$t("Color {color}", { color: c })} aria-pressed={curColor==c} onclick={() => onColorSelected(c)}></button>
            {/each}
        </div>
    {/if}

    <form onsubmit={preventDefault(onClickSend)} class="composer">
        {#if $videoIsReady}
            <button type="button"
                id="timedCommentButton"
                class="pin"
                class:on={timedComment}
                title={$t("Comment is time specific?")}
                aria-label={$t("Comment is time specific?")}
                aria-pressed={timedComment}
                disabled={drawMode}
                onclick={() => timedComment = !timedComment}>
                <Clock size={18} aria-hidden="true"/>
            </button>
        {/if}

        <input
            bind:value={inputText}
            oninput={onTextChange}
            aria-label={$t("Comment")}
            placeholder={timedComment ? $t("Add a comment - at current time...") : $t("Add a comment...")} />

        {#if $videoIsReady}
            <button type="button"
                class="tool"
                class:on={drawMode}
                aria-pressed={drawMode}
                onclick={onClickDraw}
                title={$t("Draw on video")} aria-label={$t("Draw on video")}>
                <PenLine size={18} aria-hidden="true"/>
            </button>
        {/if}

        <button type="submit"
            id="sendButton"
            class="send"
            disabled={!inputText && !drawMode}
            aria-label={$t("Send", { context: "comment" })}
            title={$t("Send", { context: "comment" })}>
            <SendHorizontal size={18} aria-hidden="true"/>
        </button>
    </form>
</div>


<style>
.composer-wrap {
    position: relative;
}
.palette {
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(100% + 8px);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 6px;
    border-radius: var(--radius-sm);
    background: var(--bg-card);
    box-shadow: var(--shadow-md);
}
.swatch {
    width: 26px;
    height: 26px;
    border-radius: 999px;
    border: 2px solid var(--border);
    cursor: pointer;
}
.swatch.active {
    border-color: var(--text);
    box-shadow: 0 0 0 2px var(--accent);
}
.composer {
    display: flex;
    align-items: center;
    gap: 8px;
}
input {
    flex: 1;
    min-width: 0;
    height: 44px;
    padding: 0 16px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--bg-deep);
    color: var(--text);
    font: 16px var(--font-ui);
}
input::placeholder {
    color: var(--muted);
}
input:focus {
    outline: none;
    border-color: var(--accent);
}
.tool,
.pin,
.send {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--text-2);
    cursor: pointer;
    transition: background var(--transition-fast), color var(--transition-fast);
}
.tool:hover,
.pin:hover {
    background: var(--bg-hover);
    color: var(--text);
}
.tool.on,
.pin.on {
    background: var(--accent-dim);
    color: var(--accent);
}
.send {
    background: var(--accent);
    color: var(--on-accent);
}
.send:disabled,
.pin:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}
</style>
