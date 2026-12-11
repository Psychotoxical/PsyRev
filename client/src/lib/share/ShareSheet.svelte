<script lang="ts">
import { onMount } from 'svelte';
import Link from '@lucide/svelte/icons/link';
import { t } from '@/i18n';
import Initials from '@/lib/Initials.svelte';
import { directory, errorMessage, type DirectoryEntry } from '@/lib/api/auth';

interface Props {
    folderId: number;
    title: string;
    /** Accounts that already see the folder. */
    granted: string[];
    /** Signed-in account; not offered as a share target. */
    meUsername: string;
    callOrganizer: (cmd: string, args: object) => void;
    onclose: () => void;
}

let { folderId, title, granted, meUsername, callOrganizer, onclose }: Props = $props();

let accounts = $state<DirectoryEntry[] | null>(null);
let error = $state('');
let access = $state<Record<string, boolean>>({});
let sheet: HTMLElement;

onMount(() => {
    access = Object.fromEntries(granted.map((u) => [u, true]));
    directory()
        .then((list) => (accounts = list.filter((a) => a.username !== meUsername)))
        .catch((e) => (error = errorMessage(e)));
    const previous = document.activeElement as HTMLElement | null;
    sheet.focus();
    return () => previous?.focus?.();
});

function toggle(a: DirectoryEntry) {
    const next = !access[a.username];
    access[a.username] = next;
    callOrganizer('set_folder_grant', {
        folder_id: folderId, user_id: a.username, user_name: a.display_name, granted: next,
    });
}

function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
        e.preventDefault();
        onclose();
    }
}
</script>

<svelte:window {onkeydown} />

<div class="ui-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
    <div
        class="ui-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        tabindex="-1"
        bind:this={sheet}
    >
        <h2 id="share-title">{title}</h2>
        <p class="sub">{$t('Share folder')} · {$t('View and comment, no link needed')}</p>

        {#if error}
            <p class="ui-error" role="alert">{error}</p>
        {:else if accounts === null}
            <p class="hint" role="status">{$t('Loading…')}</p>
        {:else if accounts.length === 0}
            <p class="hint">{$t('No other accounts yet.')}</p>
        {:else}
            <ul class="accounts">
                {#each accounts as a (a.username)}
                    {@const id = `share-${a.username}`}
                    <li>
                        <Initials name={a.display_name} />
                        <span class="who" id={id}>
                            <span class="name">{a.display_name}</span>
                            <span class="login">{a.username}</span>
                        </span>
                        <button
                            type="button"
                            class="ui-switch"
                            role="switch"
                            aria-checked={access[a.username] ? 'true' : 'false'}
                            aria-labelledby={id}
                            onclick={() => toggle(a)}
                        ><span class="ui-switch__knob"></span></button>
                    </li>
                {/each}
            </ul>
        {/if}

        <div class="foot">
            <button type="button" class="ui-btn" onclick={() => callOrganizer('share_folder', { id: folderId })}>
                <Link size={16} aria-hidden="true" />{$t('Create link')}
            </button>
            <button type="button" class="ui-btn ui-btn--primary" onclick={onclose}>{$t('Done')}</button>
        </div>
    </div>
</div>

<style>
h2 {
    margin: 0;
    font: 600 20px var(--font-display);
    letter-spacing: -0.01em;
}
.sub,
.hint {
    margin: 4px 0 16px;
    font-size: 14px;
    color: var(--muted);
}
.ui-sheet:focus {
    outline: none;
}
.accounts {
    margin: 0 0 20px;
    padding: 0;
    list-style: none;
}
.accounts li {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 56px;
    border-bottom: 1px solid var(--border-subtle);
}
.who {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.login {
    font: 12px var(--font-mono);
    color: var(--muted);
}
.foot {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-top: 8px;
}
</style>
