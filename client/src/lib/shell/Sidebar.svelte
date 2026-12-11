<script lang="ts">
import { t } from '@/i18n';
import { APP_NAME } from '@/lib/brand';
import PanelLeftClose from '@lucide/svelte/icons/panel-left-close';
import PanelLeftOpen from '@lucide/svelte/icons/panel-left-open';
import { navItems, urlForView, isPlainClick, type View } from './nav';

interface Props {
    view: View;
    isAdmin: boolean;
    displayName: string;
    collapsed: boolean;
    onnavigate: (v: View) => void;
    ontogglecollapse: () => void;
}

let { view, isAdmin, displayName, collapsed, onnavigate, ontogglecollapse }: Props = $props();

let items = $derived(navItems(isAdmin));
let mainItems = $derived(items.filter((i) => !i.adminOnly && i.view !== 'account'));
let adminItems = $derived(items.filter((i) => i.adminOnly));
let initial = $derived((displayName.trim()[0] ?? '?').toUpperCase());

function go(e: MouseEvent, v: View) {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    onnavigate(v);
}
</script>

<aside class="sidebar" class:collapsed>
    <div class="head">
        {#if !collapsed}
            <a href="/" class="brand" onclick={(e) => go(e, 'folders')} aria-label={APP_NAME}>
                <span class="wordmark" aria-hidden="true"></span>
            </a>
        {/if}
        <button
            type="button"
            class="icon-btn"
            aria-expanded={!collapsed}
            aria-label={collapsed ? $t('Expand sidebar') : $t('Collapse sidebar')}
            title={collapsed ? $t('Expand sidebar') : $t('Collapse sidebar')}
            onclick={ontogglecollapse}
        >
            {#if collapsed}<PanelLeftOpen size={18} aria-hidden="true" />{:else}<PanelLeftClose size={18} aria-hidden="true" />{/if}
        </button>
    </div>

    <nav aria-label={$t('Main navigation')}>
        <ul>
            {#each mainItems as item (item.view)}
                {@const Icon = item.icon}
                <li>
                    <a
                        href={urlForView(item.view)}
                        class="item"
                        aria-current={view === item.view ? 'page' : undefined}
                        title={collapsed ? $t(item.label) : undefined}
                        onclick={(e) => go(e, item.view)}
                    >
                        <Icon size={18} aria-hidden="true" />
                        <span class="label">{$t(item.label)}</span>
                    </a>
                </li>
            {/each}
        </ul>

        {#if adminItems.length > 0}
            <div class="section" aria-hidden={collapsed}>{collapsed ? '' : $t('Administration')}</div>
            <ul>
                {#each adminItems as item (item.view)}
                    {@const Icon = item.icon}
                    <li>
                        <a
                            href={urlForView(item.view)}
                            class="item"
                            aria-current={view === item.view ? 'page' : undefined}
                            title={collapsed ? $t(item.label) : undefined}
                            onclick={(e) => go(e, item.view)}
                        >
                            <Icon size={18} aria-hidden="true" />
                            <span class="label">{$t(item.label)}</span>
                        </a>
                    </li>
                {/each}
            </ul>
        {/if}

        <a
            href={urlForView('account')}
            class="account"
            aria-current={view === 'account' ? 'page' : undefined}
            title={collapsed ? displayName : undefined}
            onclick={(e) => go(e, 'account')}
        >
            <span class="avatar" aria-hidden="true">{initial}</span>
            <span class="label account-text">
                <span class="name">{displayName}</span>
                <span class="sub">{$t('Account and language')}</span>
            </span>
        </a>
    </nav>
</aside>

<style>
.sidebar {
    display: flex;
    flex-direction: column;
    width: var(--sidebar-width);
    height: 100%;
    background: var(--bg-sidebar);
    border-right: 1px solid var(--border-subtle);
    padding: 16px 12px;
    box-sizing: border-box;
    transition: width var(--transition-base);
}
.sidebar.collapsed {
    width: 72px;
}
.head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 44px;
    padding: 0 4px 0 8px;
    margin-bottom: 20px;
}
.collapsed .head {
    justify-content: center;
    padding: 0;
}
.brand {
    display: block;
    border-radius: var(--radius-xs);
}
.brand .wordmark {
    width: 118px;
    height: 28px;
}
nav {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
}
ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.item {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    padding: 0 12px;
    border-radius: var(--radius-sm);
    color: var(--text-2);
    text-decoration: none;
    font-size: 14px;
    font-weight: 500;
    transition: background var(--transition-fast), color var(--transition-fast);
}
.item:hover {
    background: var(--bg-hover);
    color: var(--text);
}
.item[aria-current='page'] {
    background: var(--accent-dim);
    color: var(--accent);
}
.collapsed .item {
    justify-content: center;
    padding: 0;
}
.collapsed .label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
}
.section {
    margin: 24px 12px 8px;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted);
    min-height: 12px;
}
.account {
    margin-top: auto;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 52px;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    color: var(--text);
    text-decoration: none;
    border-top: 1px solid var(--border-subtle);
}
.account:hover {
    background: var(--bg-hover);
}
.account[aria-current='page'] {
    background: var(--accent-dim);
}
.collapsed .account {
    justify-content: center;
    padding: 8px 0;
}
.avatar {
    flex: none;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--accent-dim);
    color: var(--accent);
    font-weight: 600;
    font-size: 14px;
}
.account-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.name {
    font-size: 14px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.sub {
    font-size: 12px;
    color: var(--muted);
}
.icon-btn {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--muted);
    cursor: pointer;
}
.icon-btn:hover {
    background: var(--bg-hover);
    color: var(--text);
}
</style>
