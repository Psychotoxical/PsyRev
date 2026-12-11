<script lang="ts">
import ChevronLeft from '@lucide/svelte/icons/chevron-left';
import { t } from '@/i18n';
import {
    createUser, updateUser, deleteUser, errorMessage, changedFields, type UserRow,
} from '@/lib/api/auth';

interface Props {
    /** Account to edit; null adds a new one. */
    user: UserRow | null;
    isSelf: boolean;
    onsaved: (row: UserRow) => void;
    ondeleted: (username: string) => void;
    onclose: () => void;
}

let { user, isSelf, onsaved, ondeleted, onclose }: Props = $props();

const blank: UserRow = { username: '', display_name: '', is_admin: false, is_admin_locked: false, can_upload: true };
// The editor is keyed by account in UsersView, so the initial copy is all it needs.
// svelte-ignore state_referenced_locally
let draft = $state<UserRow>({ ...(user ?? blank) });
let password = $state('');
// svelte-ignore state_referenced_locally
let showPassword = $state(user === null);
let confirmDelete = $state(false);
let busy = $state(false);
let error = $state('');
let saved = $state(false);

let isNew = $derived(user === null);
let heading = $derived(isNew ? $t('Add user') : user!.display_name || user!.username);

function toggle(field: 'can_upload' | 'is_admin') {
    draft[field] = !draft[field];
}

async function save(e: SubmitEvent) {
    e.preventDefault();
    error = '';
    saved = false;
    busy = true;
    try {
        let row: UserRow;
        if (isNew) {
            row = await createUser({
                username: draft.username.trim(),
                password,
                display_name: draft.display_name.trim(),
                is_admin: draft.is_admin,
                can_upload: draft.can_upload,
            });
        } else {
            const patch = { ...changedFields(user!, draft), ...(password ? { password } : {}) };
            row = Object.keys(patch).length ? await updateUser(user!.username, patch) : user!;
        }
        password = '';
        showPassword = false;
        saved = true;
        onsaved(row);
    } catch (err) {
        error = errorMessage(err);
    } finally {
        busy = false;
    }
}

async function remove() {
    error = '';
    busy = true;
    try {
        await deleteUser(user!.username);
        ondeleted(user!.username);
    } catch (err) {
        error = errorMessage(err);
        confirmDelete = false;
    } finally {
        busy = false;
    }
}
</script>

<form class="editor" aria-label={heading} onsubmit={save}>
    <header>
        <button type="button" class="back" aria-label={$t('Back')} onclick={onclose}>
            <ChevronLeft size={24} aria-hidden="true" />
        </button>
        <h2>{heading}</h2>
    </header>

    <div class="field">
        <label class="lbl" for="ue-name">{$t('Display name')}</label>
        <input id="ue-name" class="ui-input" bind:value={draft.display_name} autocomplete="off" aria-describedby="ue-name-note" />
        <span class="note" id="ue-name-note">{$t('Shown on comments')}</span>
    </div>

    <div class="field">
        <label class="lbl" for="ue-login">{$t('Username')}</label>
        <input
            id="ue-login"
            class="ui-input mono"
            bind:value={draft.username}
            readonly={!isNew}
            required
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
        />
    </div>

    {#if showPassword}
        <div class="field">
            <label class="lbl" for="ue-pw">{isNew ? $t('Password') : $t('New password')}</label>
            <input id="ue-pw" class="ui-input" type="password" bind:value={password} required={isNew} autocomplete="new-password" />
        </div>
    {/if}

    <div class="switch-row">
        <span class="text"><span class="lbl" id="ue-upload">{$t('Can upload')}</span></span>
        <button
            type="button" class="ui-switch" role="switch" aria-labelledby="ue-upload"
            aria-checked={draft.can_upload ? 'true' : 'false'} onclick={() => toggle('can_upload')}
        ><span class="ui-switch__knob"></span></button>
    </div>

    <div class="switch-row">
        <span class="text">
            <span class="lbl" id="ue-admin">{$t('Administrator')}</span>
            <span class="note" id="ue-admin-note">
                {draft.is_admin_locked ? $t('Fixed by the server setup') : $t('Manages users and sees all folders')}
            </span>
        </span>
        <button
            type="button" class="ui-switch" role="switch" aria-labelledby="ue-admin" aria-describedby="ue-admin-note"
            aria-checked={draft.is_admin ? 'true' : 'false'} disabled={draft.is_admin_locked}
            onclick={() => toggle('is_admin')}
        ><span class="ui-switch__knob"></span></button>
    </div>

    {#if error}<p class="ui-error" role="alert">{error}</p>{/if}
    {#if saved && !error}<p class="ok" role="status">{$t('Saved.')}</p>{/if}

    {#if confirmDelete}
        <div class="confirm" role="group" aria-label={$t('Delete {name}?', { name: heading })}>
            <p>{$t('Delete {name}?', { name: heading })} {$t('Videos and comments stay.')}</p>
            <div class="actions">
                <button type="button" class="ui-btn" onclick={() => (confirmDelete = false)}>{$t('Cancel')}</button>
                <button
                    type="button" class="ui-btn ui-btn--danger" disabled={busy}
                    aria-label={$t('Delete {name}', { name: heading })} onclick={remove}
                >{$t('Delete')}</button>
            </div>
        </div>
    {:else}
        <div class="actions">
            {#if !isNew && !showPassword}
                <button type="button" class="ui-btn" onclick={() => (showPassword = true)}>{$t('Reset password')}</button>
            {/if}
            {#if !isNew && !isSelf}
                <button type="button" class="ui-btn ui-btn--danger" onclick={() => (confirmDelete = true)}>{$t('Delete')}</button>
            {/if}
            <span class="spacer"></span>
            <button type="submit" class="ui-btn ui-btn--primary" disabled={busy}>{$t('Save')}</button>
        </div>
    {/if}
</form>

<style>
.editor {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 24px;
    border-radius: var(--radius);
    background: var(--bg-card);
}
header {
    display: flex;
    align-items: center;
    gap: 8px;
}
h2 {
    margin: 0;
    font: 600 20px var(--font-display);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.back {
    display: none;
    width: 44px;
    height: 44px;
    margin-left: -12px;
    border: 0;
    background: transparent;
    color: var(--text);
    cursor: pointer;
}
.field {
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.lbl {
    font-size: 14px;
    font-weight: 600;
}
.note {
    font-size: 13px;
    color: var(--muted);
}
.mono {
    font-family: var(--font-mono);
}
.switch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 48px;
}
.switch-row .text {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.ok {
    margin: 0;
    font-size: 14px;
    color: var(--ok);
}
.actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}
.spacer {
    flex: 1;
}
.confirm p {
    margin: 0 0 12px;
}
@media (max-width: 767px) {
    .editor {
        padding: 16px;
        border-radius: 0;
        background: transparent;
    }
    .back {
        display: inline-grid;
        place-items: center;
    }
}
</style>
