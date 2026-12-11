<script lang="ts">
import { onMount } from 'svelte';
import { t } from '@/i18n';
import { me, updateMe, errorMessage, type Profile } from '@/lib/api/auth';

/** Own display name and password. Hidden when the sign-in service is not reachable. */
let profile = $state<Profile | null>(null);
let name = $state('');
let oldPw = $state('');
let newPw = $state('');
let busy = $state(false);
let nameMsg = $state<{ ok: boolean; text: string } | null>(null);
let pwMsg = $state<{ ok: boolean; text: string } | null>(null);

onMount(() => {
    me().then((p) => {
        profile = p;
        name = p.display_name;
    }).catch(() => (profile = null));
});

async function saveName(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    nameMsg = null;
    try {
        await updateMe({ display_name: name.trim() });
        nameMsg = { ok: true, text: $t('Saved.') };
    } catch (err) {
        nameMsg = { ok: false, text: errorMessage(err) };
    } finally {
        busy = false;
    }
}

async function changePassword(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    pwMsg = null;
    try {
        await updateMe({ old_password: oldPw, new_password: newPw });
        oldPw = '';
        newPw = '';
        pwMsg = { ok: true, text: $t('Password changed.') };
    } catch (err) {
        pwMsg = { ok: false, text: errorMessage(err) };
    } finally {
        busy = false;
    }
}
</script>

{#if profile}
    <section class="card" aria-labelledby="pc-title">
        <h2 id="pc-title">{$t('Profile')}</h2>
        <form onsubmit={saveName}>
            <label for="pc-name">{$t('Display name')}</label>
            <div class="inline">
                <input id="pc-name" class="ui-input" bind:value={name} autocomplete="name" aria-describedby="pc-name-note" />
                <button type="submit" class="ui-btn" disabled={busy} aria-label={$t('Save name')}>{$t('Save')}</button>
            </div>
            <span class="note" id="pc-name-note">{$t('Shown on comments')}</span>
            {#if nameMsg}
                <p class={nameMsg.ok ? 'ok' : 'ui-error'} role={nameMsg.ok ? 'status' : 'alert'}>{nameMsg.text}</p>
            {/if}
        </form>

        <form onsubmit={changePassword}>
            <label for="pc-old">{$t('Current password')}</label>
            <input id="pc-old" class="ui-input" type="password" bind:value={oldPw} required autocomplete="current-password" />
            <label for="pc-new">{$t('New password')}</label>
            <input id="pc-new" class="ui-input" type="password" bind:value={newPw} required autocomplete="new-password" />
            <div class="end">
                <button type="submit" class="ui-btn" disabled={busy}>{$t('Change password')}</button>
            </div>
            {#if pwMsg}
                <p class={pwMsg.ok ? 'ok' : 'ui-error'} role={pwMsg.ok ? 'status' : 'alert'}>{pwMsg.text}</p>
            {/if}
        </form>
    </section>
{/if}

<style>
.card {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 16px;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius);
    background: var(--bg-card);
}
h2 {
    margin: 0;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
}
form {
    display: flex;
    flex-direction: column;
    gap: 6px;
}
label {
    font-size: 14px;
    font-weight: 600;
}
label:not(:first-child) {
    margin-top: 8px;
}
.inline {
    display: flex;
    gap: 8px;
}
.note {
    font-size: 13px;
    color: var(--muted);
}
.end {
    display: flex;
    justify-content: flex-end;
    margin-top: 8px;
}
.ok {
    margin: 0;
    font-size: 14px;
    color: var(--ok);
}
</style>
