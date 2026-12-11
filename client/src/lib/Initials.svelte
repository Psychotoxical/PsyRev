<script lang="ts">
/** Round initials badge for an account (decorative; the name is always shown next to it). */
interface Props {
    name: string;
    size?: number;
}
let { name, size = 36 }: Props = $props();
let initials = $derived(
    name.trim().split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?'
);
</script>

<span class="ini" style:--size="{size}px" aria-hidden="true">{initials}</span>

<style>
.ini {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: 999px;
    background: var(--accent-dim);
    color: var(--accent);
    font: 600 calc(var(--size) * 0.4) var(--font-ui);
}
</style>
