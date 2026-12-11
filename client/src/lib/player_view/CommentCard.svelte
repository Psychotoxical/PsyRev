<script lang="ts">
    import { flushSync, untrack } from 'svelte';


import { scale, slide } from "svelte/transition";
import { formatRelativeTime } from '@/lib/relativeTime';
import Link from '@lucide/svelte/icons/link';
import { curUserId, curUserIsAdmin, allComments, curSubtitle, curVideo } from '@/stores';
import * as Proto3 from '@clapshot_protobuf/typescript';
import { t, locale } from '@/i18n';


    interface Props {
        indent?: number;
        comment: Proto3.Comment;
        ondisplaycomment?: (event: {timecode: string, drawing?: string, subtitleId?: string}) => void;
        ondeletecomment?: (event: {id: string}) => void;
        onreplytocomment?: (event: {parentId: string, commentText: string, subtitleId?: string}) => void;
        oneditcomment?: (event: {id: string, comment_text: string}) => void;
    }

    let { indent = 0, comment, ondisplaycomment, ondeletecomment, onreplytocomment, oneditcomment }: Props = $props();

let editing = $state(false);
let showActions: boolean = $state(false);

let showReply: boolean = $state(false);
let replyInput: HTMLInputElement | undefined = $state();

let commentText = $state(untrack(() => comment.comment));

$effect(() => {
    commentText = comment.comment;
});

function onTimecodeClick(tc: string) {
    if (ondisplaycomment) ondisplaycomment({
        timecode: tc,
        drawing: comment.drawing,
        subtitleId: comment.subtitleId
    });
}

function onClickDeleteComment() {
    var result = confirm($t("Delete comment?"));
    if (result && ondeletecomment) {
        ondeletecomment({'id': comment.id});
    }
}

function onReplySubmit() {
    if (replyInput && replyInput.value != "" && onreplytocomment)
    {
        onreplytocomment({
            parentId: comment.id,
            commentText: replyInput.value,
            subtitleId: $curSubtitle?.id
        });
        replyInput.value = "";
        showReply = false;
    }
}

function callFocus(elem: HTMLElement) {
    elem.focus();
}

function onEditFieldKeyDown(e: KeyboardEvent) {
    if ((e.key == "Enter" && !e.shiftKey) || e.key == "Escape") {
        e.preventDefault();
        e.stopPropagation();
        flushSync(() => {
            editing = false;
        });
        commentText = commentText.trim();
        if (commentText != "" && oneditcomment) {
            comment.comment = commentText;
            oneditcomment({'id': comment.id, 'comment_text': commentText});
        }
    }
}

function onEditFieldBlur() {
    if (editing) {
        editing = false;
        commentText = commentText.trim();
        comment.comment = commentText;
    }
}

function hasChildren(): boolean {
    return $allComments.filter(c => c.comment.parentId == comment.id).length > 0;
}

function getSubtitleLanguage(subtitleId: string): string {
    let sub = $curVideo?.subtitles.find(s => s.id == subtitleId);
    return sub ? sub.languageCode.toUpperCase() : "";
}

function onClickShare() {
    // Build a simple fragment link to this comment
    try {
        const base = window.location.href.split('#')[0];
        const url = `${base}#comment_${comment.id}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(() => {
                alert($t("Link copied to clipboard"));
            }).catch(() => { alert($t("Copy link") + ": " + url); });
        } else { alert($t("Copy link") + ": " + url); }
    } catch (e) {
        console.error('Failed to copy link', e);
    }
}

</script>

<!-- Card is focusable so Enter jumps to its timecode; its buttons stay separate controls. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<article transition:scale
    id="comment_card_{comment.id}"
    class="comment-card"
    class:has-tc={!!comment.timecode}
    style="margin-left: {indent * 16}px"
    tabindex="0"
    aria-label={comment.usernameIfnull}
    onfocus={() => showActions=true}
    onmouseenter={() => showActions=true}
    onmouseleave={() => showActions=false}
    onclick={() => {if (comment.timecode) onTimecodeClick(comment.timecode);}}
    onkeydown={(e) => {
        if (e.key == "Escape") { editing = false; }
        else if (e.key == "Enter" && e.target === e.currentTarget) { if (comment.timecode) onTimecodeClick(comment.timecode); }
    }}
>
    <div class="head">
        <span class="who">{comment.usernameIfnull}</span>
        <span class="when">{formatRelativeTime(comment.created, $locale)}</span>
        <span class="spacer"></span>
        {#if comment.subtitleId}
            <span class="sub-lang">{getSubtitleLanguage(comment.subtitleId)}</span>
        {:else if comment.subtitleFilenameIfnull}
            <span class="sub-lang gone" title={comment.subtitleFilenameIfnull}>{comment.subtitleFilenameIfnull}</span>
        {/if}
        {#if comment.timecode}
            <button type="button" class="tc" tabindex="-1" onclick={(e) => { e.stopPropagation(); onTimecodeClick(comment.timecode!); }}>{comment.timecode}</button>
        {/if}
    </div>

    <div class="body" lang="en">
        {#if editing}
            <textarea class="edit" rows=3 use:callFocus bind:value={commentText} onkeydown={onEditFieldKeyDown} onblur={onEditFieldBlur}></textarea>
        {:else}
            <p class="text hyphenate">
                {comment.comment}
                {#if comment.edited}
                    <span class="edited"> {$t("(edited)")}</span>
                {/if}
            </p>
        {/if}
    </div>

    {#if showActions}
    <div class="actions" transition:slide="{{ duration: 200 }}">
        <button class="act" onclick={(e) => { e.stopPropagation(); showReply=true; }}>{$t("Reply", { context: "comment", comment: "button to reply to a comment (verb, not the noun 'a reply')" })}</button>
        {#if comment.userId == $curUserId || $curUserIsAdmin}
            <button class="act" onclick={(e) => { e.stopPropagation(); editing=true; }}>{$t("Edit", { context: "comment" })}</button>
            {#if !hasChildren()}
            <button class="act danger" onclick={(e) => { e.stopPropagation(); onClickDeleteComment(); }}>{$t("Del", { context: "comment", comment: "short label for the Delete button (abbreviation of 'Delete')" })}</button>
            {/if}
        {/if}
        <span class="spacer"></span>
        <button
            class="icon"
            title={$t("Copy link")}
            aria-label={$t("Copy link")}
            onclick={(e) => { e.stopPropagation(); onClickShare(); }}
        ><Link size={15} aria-hidden="true"/></button>
    </div>
    {/if}

    {#if showReply}
    <form class="reply" onsubmit={(e) => {e.preventDefault(); onReplySubmit();}}>
        <input
            type="text" placeholder={$t("Your reply...")}
            aria-label={$t("Reply", { context: "comment" })}
            use:callFocus
            bind:this={replyInput}
            onclick={(e) => e.stopPropagation()}
            onblur={()=>showReply=false} />
    </form>
    {/if}
</article>


<style>
.comment-card {
    display: block;
    background: var(--bg-sidebar);
    border-radius: 12px;
    padding: 12px 14px;
    box-shadow: inset 0 0 0 1px var(--border-subtle);
    color: var(--text);
    transition: background var(--transition-fast), box-shadow var(--transition-fast);
}
.comment-card.has-tc {
    cursor: pointer;
}
@media (hover: hover) {
    .comment-card.has-tc:hover {
        background: var(--bg-card);
    }
}
.comment-card:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
}
:global(.comment-card.highlighted_comment) {
    background: var(--accent-dim);
    box-shadow: inset 0 0 0 1px var(--accent-glow);
}
.head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;
    min-width: 0;
}
.who {
    font-weight: 600;
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.when {
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
}
.spacer {
    flex: 1;
}
.sub-lang {
    font-size: 12px;
    color: var(--muted);
}
.sub-lang.gone {
    text-decoration: line-through;
}
.tc {
    flex: none;
    border: 0;
    border-radius: 999px;
    padding: 3px 10px;
    background: var(--accent-dim);
    color: var(--accent);
    font: 500 12px var(--font-mono);
    cursor: pointer;
}
.text {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
}
.edited {
    font-size: 12px;
    color: var(--muted);
}
.edit {
    width: 100%;
    font: inherit;
    font-size: 16px;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--accent);
    background: var(--bg-deep);
    color: var(--text);
}
.actions {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 8px;
}
.act {
    min-height: 32px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-xs);
    background: transparent;
    color: var(--text-2);
    font: 500 13px var(--font-ui);
    cursor: pointer;
}
.act:hover {
    background: var(--bg-hover);
    color: var(--text);
}
.act.danger {
    color: var(--danger);
}
.icon {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: var(--radius-xs);
    background: transparent;
    color: var(--muted);
    cursor: pointer;
}
.icon:hover {
    background: var(--bg-hover);
    color: var(--text);
}
.reply {
    margin-top: 8px;
}
.reply input {
    width: 100%;
    height: 40px;
    padding: 0 12px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    background: var(--bg-deep);
    color: var(--text);
    font: 16px var(--font-ui);
}
.hyphenate {
    hyphens: auto;
    word-break: break-word;
}
</style>
