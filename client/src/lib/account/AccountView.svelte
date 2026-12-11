<script lang="ts">
import type { Snippet } from 'svelte';
import LogOut from '@lucide/svelte/icons/log-out';
import { t, availableLocales, locale, chooseLocale } from '@/i18n';
import { clientConfig } from '@/stores';
import { APP_NAME, SLOGAN } from '@/lib/brand';

interface Props {
    displayName: string;
    /** Profile section (display name, password), filled in once the auth API is available. */
    profile?: Snippet;
}

let { displayName, profile }: Props = $props();

let logoutUrl = $derived($clientConfig?.logout_url || '/htwicket/logout');
const version = process.env.CLAPSHOT_CLIENT_VERSION ?? '';

function onLocaleChange(e: Event) {
    chooseLocale((e.target as HTMLSelectElement).value);
}
</script>

<div class="page">
    <h1>{$t('Account')}</h1>

    {#if profile}
        {@render profile()}
    {/if}

    <section class="card" aria-labelledby="acc-lang">
        <h2 id="acc-lang" class="visually-hidden">{$t('Language')}</h2>
        <label class="row">
            <span>{$t('Language')}</span>
            <select value={$locale} onchange={onLocaleChange}>
                {#each availableLocales as loc (loc.id)}
                    <option value={loc.id}>{loc.label}</option>
                {/each}
            </select>
        </label>
    </section>

    <section class="card">
        <div class="row">
            <span class="signed-in">{$t('Signed in as {name}', { name: displayName })}</span>
            <form method="post" action={logoutUrl}>
                <button type="submit" class="btn">
                    <LogOut size={16} aria-hidden="true" />
                    {$t('Sign out')}
                </button>
            </form>
        </div>
    </section>

    <section class="about" aria-labelledby="acc-about">
        <h2 id="acc-about">{$t('About', { context: 'menu' })}</h2>
        <span class="wordmark" role="img" aria-label={APP_NAME}></span>
        <p class="slogan">{SLOGAN}</p>
        <p class="meta">{$t('Version {version}', { version })}</p>
        <p class="meta">
            {$t('Free software (GPL-2.0), based on')}
            <a href="https://github.com/elonen/clapshot" target="_blank" rel="noopener noreferrer">Clapshot</a>
        </p>
    </section>
</div>

<style>
.page {
    max-width: 640px;
    padding: 32px 24px 48px;
    display: flex;
    flex-direction: column;
    gap: 16px;
}
h1 {
    margin: 0 0 8px;
    font-family: var(--font-display);
    font-size: 28px;
    font-weight: 600;
    letter-spacing: -0.02em;
}
.card {
    background: var(--bg-card);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius);
    padding: 4px 16px;
}
.row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 56px;
}
.signed-in {
    color: var(--text-2);
}
select {
    font: inherit;
    font-size: 16px;
    min-height: 40px;
    padding: 0 12px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    background: var(--bg-app);
    color: var(--text);
}
.btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 16px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    background: transparent;
    color: var(--text);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
}
.btn:hover {
    background: var(--bg-hover);
}
.about {
    margin-top: 24px;
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.about h2 {
    margin: 0 0 10px;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted);
}
.about .wordmark {
    width: 160px;
    height: 38px;
}
.slogan {
    margin: 0 0 8px;
    font-size: 13px;
    color: var(--muted);
}
.meta {
    margin: 0;
    font-size: 13px;
    color: var(--text-2);
}
.meta a {
    color: var(--accent);
}
.visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
}
</style>
