<script lang="ts">
import {hexColorForUsername} from '@/lib/Avatar.svelte';


    interface Props {
        id?: string; // The id of the comment
        username?: string;
        comment?: string;
        x_loc?: number; // The x location of the pin, as a fraction of the width of the timeline
        onclick?: (event: {id: string}) => void; // Callback for click events
    }

    let {
        id = "",
        username = "",
        comment = "",
        x_loc = 0,
        onclick
    }: Props = $props();
</script>


<button
    type="button"
    class="pin"
    style="left: {x_loc*100}%; --pin-color: {hexColorForUsername(username)}"
    title="{username}: {comment}"
    aria-label="{username}: {comment}"
    onclick={(e) => { e.stopPropagation(); onclick?.({id}); }}
><span class="dot"></span></button>


<style>
.pin {
    position: absolute;
    top: 0;
    z-index: 2;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    margin-left: -12px;
    margin-top: -6px;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
}
.dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--pin-color, var(--accent));
    box-shadow: 0 0 0 2px var(--bg-app);
    transition: transform var(--transition-fast);
}
.pin:hover .dot,
.pin:focus-visible .dot {
    transform: scale(1.5);
}
</style>
