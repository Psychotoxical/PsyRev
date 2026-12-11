<script lang="ts">
import { onMount } from 'svelte';
import UserPlus from '@lucide/svelte/icons/user-plus';
import { t } from '@/i18n';
import Initials from '@/lib/Initials.svelte';
import UserEditor from './UserEditor.svelte';
import { listUsers, errorMessage, type UserRow } from '@/lib/api/auth';

interface Props {
    /** Signed-in account; it can't delete itself. */
    meUsername: string;
    /** After an account is deleted, e.g. to drop the folders shared with it. */
    onaccountdeleted?: (username: string) => void;
}
let { meUsername, onaccountdeleted }: Props = $props();

let users = $state<UserRow[] | null>(null);
let error = $state('');
/** Username being edited, '' for a new account, null for none. */
let editing = $state<string | null>(null);
/** Bumped on every explicit selection; saving a new account keeps the open editor (and its message). */
let editKey = $state(0);

function select(name: string | null) {
    editing = name;
    editKey++;
}

let current = $derived(users?.find((u) => u.username === editing) ?? null);
const nameOf = (u: UserRow) => u.display_name || u.username;

onMount(() => {
    listUsers()
        .then((list) => (users = list))
        .catch((e) => (error = errorMessage(e)));
});

function onsaved(row: UserRow) {
    if (!users) return;
    const i = users.findIndex((u) => u.username === row.username);
    if (i >= 0) users[i] = row;
    else users = [...users, row].sort((a, b) => a.username.localeCompare(b.username));
    editing = row.username;
}

function ondeleted(name: string) {
    users = users?.filter((u) => u.username !== name) ?? null;
    editing = null;
    onaccountdeleted?.(name);
}
</script>

<div class="page" class:editing={editing !== null}>
    <div class="list">
        <header>
            <h1>{$t('Users')}</h1>
            <button type="button" class="ui-btn ui-btn--primary" onclick={() => select('')}>
                <UserPlus size={18} aria-hidden="true" />{$t('Add user')}
            </button>
        </header>

        {#if error}
            <p class="ui-error" role="alert">{error}</p>
        {:else if users === null}
            <p class="hint" role="status">{$t('Loading…')}</p>
        {:else}
            <div class="cols" aria-hidden="true">
                <span>{$t('Name')}</span><span>{$t('Role')}</span><span>{$t('Upload')}</span>
            </div>
            <ul>
                {#each users as u (u.username)}
                    <li>
                        <button
                            type="button"
                            class="row"
                            aria-current={editing === u.username ? 'true' : undefined}
                            onclick={() => select(u.username)}
                        >
                            <span class="who">
                                <Initials name={nameOf(u)} />
                                <span class="names">
                                    <span class="name">{nameOf(u)}</span>
                                    <span class="login">{u.username}</span>
                                </span>
                            </span>
                            <span class="role" class:admin={u.is_admin}>{u.is_admin ? $t('Admin') : $t('Member')}</span>
                            <span class="upload">{u.can_upload ? $t('Yes') : $t('No')}</span>
                        </button>
                    </li>
                {/each}
            </ul>
        {/if}
    </div>

    {#if editing !== null && users}
        <div class="panel">
            {#key editKey}
                <UserEditor
                    user={current}
                    isSelf={editing === meUsername}
                    {onsaved}
                    {ondeleted}
                    onclose={() => select(null)}
                />
            {/key}
        </div>
    {/if}
</div>

<style>
.page {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
    padding: 32px 24px 48px;
    max-width: 1100px;
}
.page.editing {
    grid-template-columns: minmax(0, 1fr) 380px;
}
header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
}
h1 {
    margin: 0;
    font: 600 28px var(--font-display);
    letter-spacing: -0.02em;
}
.hint {
    color: var(--muted);
}
.cols,
.row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 96px 80px;
    align-items: center;
    gap: 12px;
    padding: 0 12px;
}
.cols {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
    padding-bottom: 8px;
}
ul {
    margin: 0;
    padding: 0;
    list-style: none;
}
.row {
    width: 100%;
    min-height: 60px;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
}
.row:hover {
    background: var(--bg-hover);
}
.row[aria-current='true'] {
    background: var(--accent-dim);
}
.row:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
}
.who {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
}
.names {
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
.role {
    justify-self: start;
    padding: 2px 10px;
    border-radius: 999px;
    background: var(--bg-card);
    color: var(--text-2);
    font-size: 12px;
    font-weight: 600;
}
.role.admin {
    background: var(--accent-dim);
    color: var(--accent);
}
.upload {
    color: var(--text-2);
}
@media (max-width: 767px) {
    .page,
    .page.editing {
        grid-template-columns: minmax(0, 1fr);
        padding: 16px 12px 32px;
    }
    .page.editing .list {
        display: none;
    }
    .panel {
        margin: -16px -12px 0;
    }
    .cols {
        display: none;
    }
    .row {
        grid-template-columns: minmax(0, 1fr) auto;
    }
    .upload {
        display: none;
    }
}
</style>
