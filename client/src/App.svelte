<script lang="ts">
    import { preventDefault } from 'svelte/legacy';

import {Notifications, acts} from '@tadashi/svelte-notification'
import {fade, slide} from "svelte/transition";

import * as Proto3 from '@clapshot_protobuf/typescript';

import {allComments, curUsername, curUserId, videoIsReady, mediaFileId, curVideo, curPageId, curPageItems, userMessages, latestProgressReports, collabId, userMenuItems, serverDefinedActions, curUserIsAdmin, connectionErrors, curSubtitle, clientConfig, playerHeaderHtml} from './stores';
import {IndentedComment, type UserMenuItem, type StringMap, type MediaProgressReport} from "./types";
import { t, initLocale, locale, currentLocale } from './i18n';

import CommentCard from './lib/player_view/CommentCard.svelte'
import SubtitleCard from './lib/player_view/SubtitleCard.svelte';
import AppShell from './lib/shell/AppShell.svelte';
import VideoHeader from './lib/player_view/VideoHeader.svelte';
import AccountView from './lib/account/AccountView.svelte';
import ProfileCard from './lib/account/ProfileCard.svelte';
import UsersView from './lib/admin/UsersView.svelte';
import ShareSheet from './lib/share/ShareSheet.svelte';
import { grantsFor, canShare } from './lib/share/grants';
import { viewFromUrl, urlForView, showsFolderPage, GRANTED_PAGE_ID, type View } from './lib/shell/nav';
import { APP_NAME } from './lib/brand';
import CommentInput from './lib/player_view/CommentInput.svelte';
import CommentPanel from './lib/player_view/CommentPanel.svelte';
import UserMessage from './lib/UserMessage.svelte';
import FileUpload from './lib/asset_browser/FileUpload.svelte';
import VideoPlayer from './lib/player_view/VideoPlayer.svelte';
import {folderItemsToIDs, type VideoListDefItem} from "@/lib/asset_browser/types";
import FolderListing from './lib/asset_browser/FolderListing.svelte';
import FolderHeader from './lib/asset_browser/FolderHeader.svelte';
import { parseBreadcrumbs, withSharedRoot, SHARED_ROOT_CRUMB_ID } from './lib/asset_browser/folderPage';
import LocalStorageCookies from './cookies';
import RawHtmlItem from './lib/asset_browser/RawHtmlItem.svelte';
import { indentCommentTree, countTimedRootComments, type CommentSortMode } from '@/lib/commentTree';
import { ClientToServerCmd } from '@clapshot_protobuf/typescript/dist/src/client';

let videoPlayer: VideoPlayer | undefined = $state();
let commentInput: CommentInput | undefined = $state();
let debugLayout: boolean = false;
let uiConnectedState: boolean = $state(false); // true if UI should look like we're connected to the server

let commentSortMode: CommentSortMode = $state((LocalStorageCookies.get('comment_sort_mode') as CommentSortMode) ?? 'timecode');

function toggleCommentSort() {
    commentSortMode = commentSortMode === 'timecode' ? 'date' : 'timecode';
    LocalStorageCookies.set('comment_sort_mode', commentSortMode, Number.MAX_SAFE_INTEGER);
    $allComments = indentCommentTree($allComments, commentSortMode);
}

let collabDialogAck = $state(false);  // true if user has clicked "OK" on the collab dialog
let lastCollabControllingUser: string | null = null;    // last user to control the video in a collab session

let forceBadBasicAuth = false;

let wsSocket: WebSocket | undefined;
let sendQueue: any[] = [];


function logAbbrev(...strs: any[]) {
    /*
    const maxLen = 180;
    let abbreviated: string[] = [];
    for (let i = 0; i < strs.length; i++) {
        let str = (typeof strs[i] == "string" || typeof strs[i] == "number" || typeof strs[i] == "boolean")
        ? String(strs[i])
        : JSON.stringify(strs[i]);
        abbreviated[i] = (str.length > maxLen) ? (str.slice(0, maxLen) + " ……") : str;
    }
    console.log(...abbreviated);
    */
    console.log(...strs);
}

// Log JSON object with console.dir, optionally wrapped in a message (op_name)
// If obj is a string, try to parse it as JSON first, then log it. If it fails, log the string as-is.
function richLog(obj: any, op_name: string|undefined = undefined, proto3_cmd: any = undefined) {

    let cmd_name = "";
    if (proto3_cmd) {
        const first_non_nullish_key = (obj: any) => Object.keys(obj).find(key => (obj[key] !== null && obj[key] !== undefined));
        cmd_name = first_non_nullish_key(proto3_cmd) ?? "(unknown cmd)";
    }

    let parsed = null;
    try { parsed = JSON.parse(obj); } catch (e) { parsed = obj; }

    if (op_name || cmd_name) {
        let prefix = (op_name ? ("["+op_name+"]") : "") + (cmd_name ? (" " + cmd_name) : "");
        console.log(prefix, parsed);
    }
    else console.log(parsed);
}


// Show last 5 connection errors and log everything to console
function showConnectionError(msg: string) {
    connectionErrors.update((errs: string[]) => {
        let t = new Date().toLocaleTimeString();
        errs.push(`[${t}] ${msg}`);
        return errs.slice(-10);
    });
    console.error("[CONNECTION ERROR]", msg);
}

// Messages from CommentInput component
function onCommentInputButton(e: any) {

    const PLAYBACK_REQ_SOURCE = "comment_input";
    function resumePlayer() {
        // Only resume if playback was paused by comment input
        if (videoPlayer && videoPlayer.getPlaybackState().request_source == PLAYBACK_REQ_SOURCE) {
            videoPlayer.setPlayback(true, PLAYBACK_REQ_SOURCE);
        }
    }
    function pausePlayer() {
        if (videoPlayer) {
            videoPlayer.setPlayback(false, PLAYBACK_REQ_SOURCE);
        }
    }

    if (e.action == "send")
    {
        if (videoPlayer && (e.comment_text != "" || videoPlayer.hasDrawing()))
        {
            wsEmit({addComment: {
                mediaFileId: $mediaFileId!,
                comment: e.comment_text,
                drawing: videoPlayer ? videoPlayer.getScreenshot() : "",
                timecode: e.is_timed && videoPlayer ? videoPlayer.getCurTimecode() : "",
                subtitleId: $curSubtitle?.id
            }});
        }
        resumePlayer();
    }
    else if (e.action == "text_input") {
        pausePlayer();   // auto-pause when typing a comment
    }
    else if (e.action == "color_select") {
        pausePlayer();
        if (videoPlayer) videoPlayer.onColorSelect(e.color);
    }
    else if (e.action == "draw") {
        if (e.is_draw_mode) { pausePlayer(); }
        if (videoPlayer) videoPlayer.onToggleDraw(e.is_draw_mode);
    }
    else if (e.action == "undo") {
        pausePlayer();
        if (videoPlayer) videoPlayer.onDrawUndo();
    }
    else if (e.action == "redo") {
        pausePlayer();
        if (videoPlayer) videoPlayer.onDrawRedo();
    }
}

function onDisplayComment(e: any) {
    if (!$curVideo) { throw Error("No video loaded"); }
    if (videoPlayer && e.timecode) videoPlayer.seekToSMPTE(e.timecode);
    // Close draw mode while showing (drawing from a saved) comment
    if (videoPlayer && e.drawing) { videoPlayer.setDrawing(e.drawing); }
    if (e.subtitleId) { $curSubtitle = $curVideo.subtitles.find((s) => s.id == e.subtitleId) ?? null; }
    if ($collabId) {
        logAbbrev("Collab: onDisplayComment. collab_id: '" + $collabId + "'");
        wsEmit({collabReport: {
            paused: true,
            loop: videoPlayer ? videoPlayer.isLooping() : false,
            seekTimeSec: videoPlayer ? videoPlayer.getCurTime() : 0,
            drawing: e.drawing,
            subtitleId: $curSubtitle?.id
        }});
    }
    if (videoPlayer) videoPlayer.onToggleDraw(false);
    if (commentInput) commentInput.forceDrawMode(false);
}

function onDeleteComment(e: any) {
    wsEmit({delComment: { commentId: e.id }});
}

function onReplyComment(e: { parentId: string; commentText: string, subtitleId?: string }) {
    console.log("onReplyComment: ", e);
    wsEmit({addComment: {
        mediaFileId: $mediaFileId!,
        parentId: e.parentId,
        comment: e.commentText,
        subtitleId: e.subtitleId,
    }});
}

function onEditComment(e: any) {
    wsEmit({editComment: {
        commentId: e.id,
        newComment: e.comment_text,
    }});
}

function onAddCommentsBulk(comments: Proto3.Comment[]) {
    for (let c of comments) {
        wsEmit({addComment: {
            mediaFileId: $mediaFileId!,
            comment: c.comment,
            drawing: c.drawing,
            timecode: c.timecode,
            subtitleId: c.subtitleId,
        }});
    }
}

function closePlayerIfOpen() {
    console.debug("closePlayerIfOpen()");
    wsEmit({leaveCollab: {}});
    $collabId = null;
    $mediaFileId = null;
    $curVideo = null;
    $allComments = [];
    $videoIsReady = false;
}

function onPlayerSeeked() {
    if (commentInput) commentInput.forceDrawMode(false);  // Close draw mode when video frame is changed
}

function onCollabReport(e: { report: Proto3.client.ClientToServerCmd_CollabReport; }) {
    if ($collabId) {
        wsEmit({collabReport: e.report});
    }
}

function activateComment(e: any) {
    // Unified comment activation function - handles both timecoded and non-timecoded comments
    // Called from: pin clicks, URL hash, and potentially other sources
    let commentId = e.id;
    let c = $allComments.find((c: { comment: { id: any; }; }) => c.comment.id == commentId);

    if (!c) {
        console.warn("Comment not found:", commentId);
        acts.add({mode: 'warning', message: 'Comment not found', lifetime: 3});
        return;
    }

    // Showing a comment: pause playback and leave fullscreen so the comment panel is visible
    if (videoPlayer) {
        videoPlayer.setPlayback(false, "comment_activate");
        videoPlayer.exitFullscreen();
    }

    // If comment has a timecode, activate it on the timeline (seek, set loop points)
    if (c.comment.timecode && videoPlayer) {
        videoPlayer.activateCommentOnTimeline(commentId);
    }

    // Handle all the display logic (drawing, subtitle, collab, etc.)
    onDisplayComment({
        timecode: c.comment.timecode,
        drawing: c.comment.drawing,
        subtitleId: c.comment.subtitleId
    });

    // Scroll to comment card and highlight it
    let card = document.getElementById("comment_card_" + commentId);
    if (card) {
        card.scrollIntoView({behavior: "smooth", block: "center", inline: "nearest"});
        setTimeout(() => { card?.classList.add("highlighted_comment"); }, 500);
        setTimeout(() => { card?.classList.remove("highlighted_comment"); }, 3000);
    }
}

function onSubtitleChange(e: any) {
    const sub_id = e.id;
    if (!$curVideo) { throw Error("No video loaded"); }
    console.debug("onSubtitleChange, id:", sub_id, "allSubtitles:", $curVideo.subtitles);
    if ($curSubtitle?.id == sub_id) {
        $curSubtitle = null;
    } else {
        $curSubtitle = $curVideo.subtitles.find((s) => s.id == sub_id) ?? null;
        if ($curSubtitle == null && sub_id != null) {
            console.error("Subtitle not found: ", sub_id);
            acts.add({mode: 'error', message: "Subtitle not found. See log.", lifetime: 5});
        }
    }
    if ($collabId) {
        wsEmit({collabReport: {
            paused: videoPlayer ? videoPlayer.isPaused() : true,
            loop: videoPlayer ? videoPlayer.isLooping() : false,
            seekTimeSec: videoPlayer ? videoPlayer.getCurTime() : 0,
            drawing: videoPlayer ? videoPlayer.getScreenshot() : "",
            subtitleId: $curSubtitle?.id,
        }});
    }
    console.debug("Subtitle URL changed to: ", $curSubtitle?.playbackUrl);
}

// User clicked on subtitle upload icon
async function onUploadSubtitles() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.srt, .vtt, .ssa, .ass';
    input.click();

    input.onchange = async () => {
        if (!input.files?.length) {
            console.log('No subtitle file selected. Skipping upload.');
            return;
        }
        for (let file of input.files) {
            const reader = new FileReader();
            reader.onload = function(event) {
                try {
                    if (!event.target?.result) { throw new Error('No file contents read'); }
                    const dataUrl = event.target.result as string;
                    const [_, contentsBase64] = dataUrl.split(',');
                    wsEmit({ addSubtitle : {
                        mediaFileId: $mediaFileId!,
                        fileName: file.name,
                        contentsBase64
                    }});
                } catch (e) {
                    console.error('Error adding subtitle file:', e);
                    acts.add({mode: 'error', message: 'Error adding subtitle file. See log.', lifetime: 5});
                }
            };
            reader.readAsDataURL(file);
        }
    };
}

function onSubtitleDelete(e: any) {
    const sub_id = e.id;
    if (window.confirm($t("Are you sure you want to delete this subtitle?"))) {
        if ($curSubtitle?.id == sub_id) { $curSubtitle = null; }
        wsEmit({ delSubtitle: { id: sub_id } });
    }
}

/*
export interface ClientToServerCmd_EditSubtitleInfo {
    id: string;
    title?: string | undefined;
    languageCode?: string | undefined;
    timeOffset?: number | undefined;
    _unknownFields?: {
        [key: number]: Uint8Array[];
    } | undefined;
}
*/

async function onSubtitleUpdate(e: any) {
    const sub = e.sub;
    const isDefault = e.isDefault;
    if (isNaN(sub.timeOffset)) {
        console.error("Invalid time offset: ", sub.timeOffset);
        acts.add({mode: 'error', message: $t("Invalid time offset: {offset}", { offset: sub.timeOffset }), lifetime: 5});
        return;
    }
    wsEmit({ editSubtitleInfo: {
        id: sub.id,
        title: sub.title,
        languageCode: sub.languageCode,
        timeOffset: sub.timeOffset,
        isDefault,
    }});
}

function popHistoryState(e: PopStateEvent) {
    console.debug("popHistoryState called. e.state=", e.state);

    curView = viewFromUrl(window.location.search);
    if (curView === 'users' || curView === 'account') {
        closePlayerIfOpen();
        return;
    }

    // If state is present, use it
    if (e.state) {
        if (e.state.mediaFileId) {
            console.debug("popHistoryState: Opening video: ", e.state.mediaFileId);
            wsEmit({ openMediaFile: { mediaFileId: e.state.mediaFileId } });
            return;
        } else if (e.state.pageId) {
            console.debug("popHistoryState: Opening page: ", e.state.pageId);
            wsEmit({openNavigationPage: {pageId: e.state.pageId ?? undefined}});
            return;
        }
    }

    // State might be empty if URL was pasted directly - check URL parameters
    const currentParams = new URLSearchParams(window.location.search);
    const vidParam = currentParams.get('vid');
    const pageParam = currentParams.get('p');

    if (vidParam) {
        console.debug("popHistoryState: Empty state but found vid param, opening video:", vidParam);
        wsEmit({ openMediaFile: { mediaFileId: vidParam } });
        return;
    } else if (pageParam) {
        console.debug("popHistoryState: Empty state but found page param, opening page:", pageParam);
        wsEmit({openNavigationPage: {pageId: decodeURIComponent(pageParam)}});
        return;
    }

    console.debug("popHistoryState: Resetting UI view due to empty state and no URL params");
    closePlayerIfOpen();
    wsEmit({openNavigationPage: {pageId: undefined}});
}

// On full page load, parse URL parameters to see if we have a
// video or page ID to open directly.
const prevCollabId = $collabId;

const urlParams = new URLSearchParams(window.location.search);
urlParams.forEach((value, key) => {
    if (key != "vid" && key != "collab" && key != "p" && key != "view") {
        console.error("Got UNKNOWN URL parameter: '" + key + "'. Value= " + value);
        acts.add({mode: 'warn', message: "Unknown URL parameter: '" + key + "'", lifetime: 5});
    }
});

console.debug("Parsing URL params: ", urlParams);

$mediaFileId = urlParams.get('vid');
$collabId = urlParams.get('collab');

const encodedPageParm = urlParams.get('p');
$curPageId = encodedPageParm ? decodeURIComponent(encodedPageParm) : null;

// Parse URL hash for direct comment links (#comment_{id})
const urlHash = window.location.hash;
const commentHashMatch = urlHash.match(/^#comment_(.+)$/);
const commentIdFromHash = commentHashMatch ? commentHashMatch[1] : null;

// Track whether we've activated the hash comment yet
let hashCommentActivated = false;

// Helper function to try activating comment from URL hash
function tryActivateHashComment() {
    if (hashCommentActivated || !commentIdFromHash) {
        return;
    }

    if ($videoIsReady && $allComments.length > 0) {
        hashCommentActivated = true;
        setTimeout(() => {
            activateComment({id: commentIdFromHash});
            // Clear hash after activation to avoid confusion on refresh/reshare
            history.replaceState(history.state, '', window.location.href.split('#')[0]);
        }, 1000);
    }
}

// Watch for video ready state changes to try activating hash comment
$effect(() => {
    if ($videoIsReady) {
        tryActivateHashComment();
    }
});

// Top-level place of the app shell (folders, shared with me, users, account)
const initialView: View = viewFromUrl(window.location.search);
let curView: View = $state(initialView);

// Folder whose account access is being edited in the share sheet
let shareTarget = $state<{ folderId: number; title: string; granted: string[] } | null>(null);

function openShareSheet(folderId: number, title: string, listingData: Record<string, string> | undefined) {
    shareTarget = { folderId, title, granted: grantsFor(listingData, folderId) };
}

// Folder popup "Share with accounts" (organizer action) opens the same sheet
function onShareAccountsEvent(e: Event) {
    const d = (e as CustomEvent).detail ?? {};
    if (typeof d.folderId === 'number') openShareSheet(d.folderId, String(d.title ?? ''), d.listingData);
}
$effect(() => {
    window.addEventListener('psyrev:share-accounts', onShareAccountsEvent);
    return () => window.removeEventListener('psyrev:share-accounts', onShareAccountsEvent);
});
// Folder page to return to when the player is closed
let lastPageId: string | null = $curPageId;

function onNavigate(v: View) {
    closePlayerIfOpen();
    curView = v;
    if (v === 'users' || v === 'account') {
        history.pushState({view: v}, '', urlForView(v));
        document.title = APP_NAME;
        return;
    }
    const pageId = v === 'granted' ? GRANTED_PAGE_ID : null;
    history.pushState({pageId}, '', urlForView(v));
    $curPageId = pageId;
    wsEmit({openNavigationPage: {pageId: pageId ?? undefined}});
}

function closeVideo() {
    closePlayerIfOpen();
    const pageId = lastPageId;
    history.pushState({pageId}, '', pageId ? `/?p=${encodeURIComponent(pageId)}` : '/');
    $curPageId = pageId;
    wsEmit({openNavigationPage: {pageId: pageId ?? undefined}});
}

if (initialView === 'users' || initialView === 'account')
    history.replaceState({view: initialView}, '', urlForView(initialView));
else if ($mediaFileId && $collabId)
    history.replaceState({mediaFileId: $mediaFileId}, '', `/?vid=${$mediaFileId}&collab=${$collabId}${urlHash}`);
else if ($mediaFileId)
    history.replaceState({mediaFileId: $mediaFileId}, '', `/?vid=${$mediaFileId}${urlHash}`);
else if ($curPageId)
    history.replaceState({pageId: $curPageId}, '', `/?p=${encodeURIComponent($curPageId)}`);
else
    history.replaceState({}, '', './');


let uploadUrl: string = $state("");
let curPageTitle: string = $state("");
let uploaders: Record<number, { openPicker: () => void }> = $state({});

function openFolderById(id: number) {
    if (id === SHARED_ROOT_CRUMB_ID) { onNavigate('granted'); return; }
    wsEmit({ organizerCmd: { cmd: "open_folder", args: JSON.stringify({ id }) } });
}

function runListAction(actionId: string, listingData: StringMap) {
    const action = $serverDefinedActions[actionId];
    if (!action) { console.error("List action not defined:", actionId); return; }
    onMediaFileListPopupAction({ detail: { action, items: [], listingData } });
}


// -------------------------------------------------------------
// Websocket messaging
// -------------------------------------------------------------

// Read config from HTTP server first
const CONF_FILE = "clapshot_client.conf.json";
function handleErrors(response: any) {
    if (!response.ok)
        throw Error("HTTP error: " + response.status);
    return response;
}
fetch(CONF_FILE)
.then(handleErrors)
.then(response => response.json())
.then(json => {
    // Check that we have all the expected config lines
    const expected = ["ws_url", "upload_url", "user_menu_extra_items", "user_menu_show_basic_auth_logout"];
    for (let key of expected) {
        if (!(key in json))
            throw Error("Missing key '" + key + "' in client config file '" + CONF_FILE + "'");
    }
    console.log("Config file '" + CONF_FILE + "' parsed: ", json);
    uploadUrl = json.upload_url;

    $clientConfig = json;
    initLocale(json.default_locale, json.supported_locales ?? null);

    console.log("Connecting to WS API at: " + json.ws_url);
    connectWebsocket(json.ws_url);

    $userMenuItems = json.user_menu_extra_items;
    if (json.user_menu_show_basic_auth_logout) {
        $userMenuItems = [...$userMenuItems, {label: "Logout", type: "logout-basic-auth"} as UserMenuItem];
    }
    $userMenuItems = [...$userMenuItems, {label: "About", type: "about"} as UserMenuItem];
})
.catch(error => {
    showConnectionError(`Failed to read config file '${CONF_FILE}': ${error}`);
});


let videoListRefreshScheduled = false;
function refreshMyMediaFiles()
{
    if (!videoListRefreshScheduled) {
        videoListRefreshScheduled = true;
        setTimeout(() => {
            videoListRefreshScheduled = false;
            if (!$mediaFileId) {
                console.debug("refreshMyMediaFiles timer fired, no mediaFileId. Requesting openNavigationPage.");
                wsEmit({openNavigationPage: {pageId: $curPageId ?? undefined}});
            } else {
                console.debug("refreshMyMediaFiles timer fired, mediaFileId present. Ignoring.");
            }
        }, 500);
    }
}


function isConnected() {
    return wsSocket && wsSocket.readyState == wsSocket.OPEN;
}

function disconnect() {
    closePlayerIfOpen();
    $curPageId = null;
    if (wsSocket) {
        wsSocket.close();
    }
    uiConnectedState = false;
}

function basicAuthLogout() {
    forceBadBasicAuth = true;
    disconnect();
}


// Send message to server. If not connected, queue it.
function wsEmit(cmd: ClientToServerCmd)
{
    let cookies = LocalStorageCookies.getAllNonExpired();
    let raw_msg = JSON.stringify({ ...cmd, cookies });

    if (isConnected()) {
        richLog(raw_msg, "SEND", cmd);
        wsSocket?.send(raw_msg);
    }
    else {
        richLog(raw_msg, "SEND (disconnected, so queuing)", cmd);
        sendQueue.push(raw_msg);
    }
}


// Infinite loop that sends messages from the queue.
// This only ever sends anything if ws_emit() queues messages due to temporary disconnection.
function sendQueueLoop()
{
    while (wsSocket && sendQueue.length > 0) {
        let raw_msg = sendQueue.shift();
        wsSocket.send(raw_msg);
    }
    setTimeout(sendQueueLoop, 500);
}
setTimeout(sendQueueLoop, 500); // Start the loop


// When the user switches UI language (after initial load), tell the server and re-render the
// current navigation page so Organizer-rendered text re-localizes. The initial send happens in
// the websocket "open" handler; this only fires on subsequent changes.
let localeSyncReady = false;
locale.subscribe((loc) => {
    if (!localeSyncReady) { localeSyncReady = true; return; }  // skip the initial subscribe fire
    if (!isConnected()) return;
    wsEmit({ setLanguage: { language: loc } });
    if (!$mediaFileId) { wsEmit({ openNavigationPage: { pageId: $curPageId ?? undefined } }); }
});


let reconnectDelay = 100;  // for exponential backoff


function connectWebsocket(wsUrl: string) {
    const http_health_url = wsUrl.replace(/^wss:/, "https:").replace(/^ws:/, "http:").replace(/\/api\/.*$/, "/api/health");

    let headers = new Headers({
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Clapshot-Cookies': JSON.stringify(LocalStorageCookies.getAllNonExpired()),
    });

    if (forceBadBasicAuth) {
        // Health should always return 200, which might trick some browsers to keep the bad basic auth credentials, effectively logging out the user.
        const nonce = Math.random().toString(36).substring(2, 15);
        headers.set('Authorization', 'Basic ' + btoa('logout_user__'+nonce+':bad_pass__'+nonce));
    }

    let req_init: RequestInit = { method: 'GET', headers };

    function scheduleReconnect() {
        reconnectDelay = Math.round(Math.min(reconnectDelay * 1.5, 30_000)) + Math.random() * 1000;
        console.log("API reconnecting in " + reconnectDelay + " ms");
        setTimeout(() => { connectWebsocket(wsUrl); }, reconnectDelay);
        setTimeout(() => { if (!isConnected()) uiConnectedState = false; }, 3000);
    }

    try {
        return fetch(http_health_url, {
            ...req_init,
            redirect: 'manual', // don’t auto-follow 302→login so we detect “not authenticated”
            credentials: 'same-origin'
        }).then(response => {
            if (response.ok) {
                console.log("Authentication check OK. Connecting to WS API");
                return connectWebsocketAfterAuthCheck(wsUrl);
            } else {
                if (response.status === 401 || response.status === 403 ||
                    response.status === 301 || response.status === 302)
                {
                    if (reconnectDelay > 1500) {   // don't reload too often
                        console.warn("Got auth error or redirect from API endpoint. Reloading page to show login screen.");
                        window.location.reload()
                    } else {
                        scheduleReconnect();
                    }
                }
                showConnectionError(`API connect returned '${http_health_url}': ${response.status} - ${response.statusText}`);
            }
        })
        .catch(error => {
            if (error.name === 'TypeError' && error.message == 'Failed to fetch') {
            showConnectionError(`Network error fetching '${http_health_url}'`);
            } else {
                showConnectionError(`Failed to fetch '${http_health_url}': ${error}`);
            }
            scheduleReconnect();
        });
    } catch (error) {
        showConnectionError(`Connect to '${wsUrl}' failed: ${error}`);
        scheduleReconnect();
    }
}


// Sets a temporary progress bar / message for a media file.
// This is used to show transcoding progress.
function addMediaProgressReport(mediaFileId?: String, msg?: String, progress?: number)
{
    let report = { mediaFileId, msg, progress, received_ts: Date.now() } as MediaProgressReport

    // Filter out any old reports for this media file
    $latestProgressReports = $latestProgressReports.filter((r: MediaProgressReport) => r.mediaFileId != report.mediaFileId);
    if (report.progress !== undefined && report.progress < 1.0) {  // Hide progress bar immediately when done
        $latestProgressReports = [...$latestProgressReports, report];
    }

    // Schedule a cleanup of expired reports
    setTimeout(() => {
        $latestProgressReports = $latestProgressReports.filter((r: MediaProgressReport) => r.received_ts > (Date.now() - 6000));
        $latestProgressReports = [...$latestProgressReports];   // force svelte to re-render
    }, 1000);
}


// Called after we get the API URL from the server.
function connectWebsocketAfterAuthCheck(ws_url: string)
{
    if (!ws_url) throw Error("API URL not specified in config file");

    console.log("...CONNECTING to WS API: " + ws_url);
    wsSocket = new WebSocket(ws_url);


    // Handle connection opening
    wsSocket.addEventListener("open", function (_event) {
        reconnectDelay = 100;
        uiConnectedState = true;
        connectionErrors.set([]);

        // Tell the server our UI locale before requesting any page or media
        wsEmit({ setLanguage: { language: currentLocale() } });

        if ($mediaFileId) {
            console.debug(`Socket connected, mediaFileId=${mediaFileId}. Requesting openMediaFile`);
            wsEmit({openMediaFile: { mediaFileId: $mediaFileId }});
        } else {
            console.debug("Socket connected, no mediaFileId. Requesting openNavigationPage");
            wsEmit({openNavigationPage: {pageId: $curPageId ?? undefined}});
            wsEmit({listMyMessages: {}});
        }
    });

    function handleWithErrors(func: { (): any; }): any {
        try {
            return func();
        } catch (e: any) {
            // log message, fileName, lineNumber
            console.error("Exception in Websocket handler: ", e);
            console.log(e.stack);
            acts.add({mode: 'danger', message: 'Client error: ' + e, lifetime: 5});
        }
    }

    // Reconnect if closed, with exponential+random backoff
    wsSocket.addEventListener("close", function (_event) {
        reconnectDelay = Math.round(Math.min(reconnectDelay * 1.5, 5000));
        console.log("API reconnecting in " + reconnectDelay + " ms");
        setTimeout(() => { connectWebsocket(ws_url); }, reconnectDelay);
        setTimeout(() => { if (!isConnected()) uiConnectedState = false; }, 3000);
    });

    if (prevCollabId != $collabId) {
        // We have a new collab id. Close old and open new one.
        if (prevCollabId)
            wsEmit({leaveCollab: {}});
        if ($collabId)
            wsEmit({joinCollab: { collabId: $collabId, mediaFileId: $mediaFileId! }});
    }

    // Incoming messages
    wsSocket.addEventListener("message", function (event)
    {
        let cmd = null;
        try {
            const msgJson = JSON.parse(event.data);
            cmd = Proto3.client.ServerToClientCmd.fromJSON(JSON.parse(event.data));
            if (!cmd) {
                console.error("Got INVALID message: ", msgJson);
                return;
            }
        } catch (e) {
            console.error("Error parsing incoming message: ", e);
            console.error("Message data: ", event.data);
            return;
        }

        richLog(event.data, "RECV", cmd);
        handleWithErrors(() =>
        {
            // welcome
            if (cmd.welcome) {
                if (!cmd.welcome.hasOwnProperty("serverVersion") || (process.env.CLAPSHOT_MIN_SERVER_VERSION && cmd.welcome.serverVersion < process.env.CLAPSHOT_MIN_SERVER_VERSION)) {
                    const msg = $t("Server version too old (v{version}). Please update server.", { version: cmd.welcome.serverVersion });
                    console.error(msg);
                    window.alert(msg);
                    return;
                }
                console.log("Connected to server v" + cmd.welcome.serverVersion);
                if (process.env.CLAPSHOT_MAX_SERVER_VERSION && cmd.welcome.serverVersion > process.env.CLAPSHOT_MAX_SERVER_VERSION) {
                    const msg = $t("Client version too old (client v{clientVersion} for server v{serverVersion}). Please update client.", { clientVersion: process.env.CLAPSHOT_CLIENT_VERSION ?? "", serverVersion: cmd.welcome.serverVersion });
                    console.error(msg);
                    window.alert(msg);
                    return;
                }

                if (!cmd.welcome.user) {
                    console.error("No user in welcome message");
                    acts.add({mode: 'danger', message: 'No user in welcome message', lifetime: 5});
                    return;
                }
                $curUsername = cmd.welcome.user.name ?? cmd.welcome.user.id;
                $curUserId = cmd.welcome.user.id;
                $curUserIsAdmin = cmd.welcome.isAdmin;
                // (UI locale is sent in the websocket "open" handler, before the first page request.)
            }
            // error
            else if (cmd.error) {
                console.error("[SERVER ERROR]: ", cmd.error);
                acts.add({mode: 'danger', message: cmd.error.msg, lifetime: 5});
            }
            // showPage
            else if (cmd.showPage) {
                // Empty showPage (no pageItems, no pageId) = refresh hint: folder contents may have changed
                if (!cmd.showPage.pageItems?.length && !cmd.showPage.pageId) {
                    if (!$mediaFileId) {
                        wsEmit({openNavigationPage: {pageId: $curPageId ?? undefined}});
                    }
                    return;
                }
                const newPageId = cmd.showPage.pageId ?? null;  // turn undefined into null
                console.debug("showPage. newPageId=", newPageId, "$curPageId=", $curPageId);

                // Record page ID in browser history (not while users or account is shown)
                const followPage = showsFolderPage(curView);
                if (followPage && newPageId !== $curPageId) {   // Changed id looks like a new page to user
                    if (newPageId !== null) {
                        console.debug("[Browser history] Pushing new page state: ", newPageId);
                        history.pushState({pageId: newPageId}, '', `/?p=${encodeURIComponent(newPageId)}`);
                    } else {
                        console.debug("[Browser history] Pushing empty state (default page)");
                        history.pushState({pageId: null}, '', './');
                    }
                }
                if (followPage)
                    document.title = cmd.showPage.pageTitle ? `${APP_NAME} – ${cmd.showPage.pageTitle}` : APP_NAME;

                $curPageId = newPageId;
                lastPageId = newPageId;
                curPageTitle = cmd.showPage.pageTitle ?? "";
                if (curView === 'folders' || curView === 'granted')
                    curView = newPageId && viewFromUrl(`?p=${newPageId}`) === 'granted' ? 'granted' : 'folders';
                $playerHeaderHtml = null;  // showing a folder view => drop any player header HTML
                closePlayerIfOpen();  // No-op if no video is open
                $curPageItems = [...cmd.showPage.pageItems];  // force svelte to re-render
            }
            // defineActions
            else if (cmd.defineActions) {
                for (var name in cmd.defineActions.actions)
                    $serverDefinedActions[name] = cmd.defineActions.actions[name];
            }
            // messages
            else if (cmd.showMessages) {
                for (const msg of cmd.showMessages.msgs) {
                    if ( msg.type === Proto3.UserMessage_Type.PROGRESS ) {
                        addMediaProgressReport(msg.refs?.mediaFileId, msg.message, msg.progress);
                    }
                    else if ( msg.type === Proto3.UserMessage_Type.MEDIA_FILE_UPDATED ) {
                        refreshMyMediaFiles();
                    }
                    else if ( msg.type === Proto3.UserMessage_Type.MEDIA_FILE_ADDED ) {
                        console.log("Handling MEDIA_FILE_ADDED: ", msg);
                        if (!msg.refs?.mediaFileId) { console.error("MEDIA_FILE_ADDED message with no mediaFileId. This is a bug."); }

                        // Parse details and extract JSON data (added by FileUpload) from msg
                        const uploadCookies = JSON.parse(msg.details ?? '{}');
                        const listingData = JSON.parse(uploadCookies.listing_data_json ?? '{}');
                        const addedAction = uploadCookies.media_file_added_action;

                        // Call organizer script if defined, otherwise refresh video list
                        if (addedAction) {
                            const action = $serverDefinedActions[addedAction];
                            if (!action) {
                                const errorMsg = `Undefined media_file_added_action: '${addedAction}'`;
                                acts.add({ mode: 'error', message: errorMsg, lifetime: 5 });
                                console.error(errorMsg);
                            } else {
                                callOrganizerScript(action.action, {
                                    media_file_id: msg.refs?.mediaFileId,
                                    listing_data: listingData,
                                });
                            }
                        } else {
                            refreshMyMediaFiles();
                        }
                    }
                    else {
                        $userMessages = $userMessages.filter((m) => m.id != msg.id);
                        if (msg.created) { $userMessages.push(msg); }
                        if (!msg.seen) {
                            const severity = (msg.type == Proto3.UserMessage_Type.ERROR) ? 'danger' : 'info';
                            let fileinfo = msg.refs?.mediaFileId ? (msg.refs.mediaFileId + " – ") : "";
                            acts.add({mode: severity, message: fileinfo + msg.message, lifetime: 5});
                            if (severity == 'info') {
                                refreshMyMediaFiles();    // hack, rename and other such actions send info notifications
                            }
                        };
                        $userMessages = [...$userMessages];  // force svelte to re-render

                        // Some "normal" messages can also set progress bars (e.g. "Transcoding done")
                        if (msg.progress !== undefined && msg.refs?.mediaFileId) {
                            addMediaProgressReport(msg.refs?.mediaFileId, msg.message, msg.progress);
                        }
                    }
                }
            }
            // openMediaFile
            else if (cmd.openMediaFile) {
                try {
                    const v: Proto3.MediaFile = cmd.openMediaFile.mediaFile!;
                    if (!v.playbackUrl) throw Error("No playback URL");
                    if (!v.duration) throw Error("No duration");
                    if (!v.title) throw Error("No title");

                    $curPageId = null;  // Clear the current page ID, so popHistoryState will know to reopen it if needed

                    if ($mediaFileId != v.id) {
                        // Push a new history entry only when first ENTERING the player.
                        // If video is changing inside the player, replace the current history entry instead.
                        const enteringPlayer = ($mediaFileId == null);
                        if (enteringPlayer) {
                            console.debug("[Browser history] Entering player, pushing media file state: ", v.id);
                            history.pushState({mediaFileId: v.id}, '', `/?vid=${v.id}`);
                        } else {
                            console.debug("[Browser history] In-player switch, replacing media file state: ", v.id);
                            history.replaceState({mediaFileId: v.id}, '', `/?vid=${v.id}`);
                        }
                        document.title = `${APP_NAME} – ${v.title ?? v.id}`;
                    }

                    $mediaFileId = v.id;
                    $curVideo = v;
                    $allComments = [];

                    if (v.defaultSubtitleId) {
                        $curSubtitle = $curVideo.subtitles.find((s) => s.id == v.defaultSubtitleId) ?? null;
                    } else {
                        let old_id = $curSubtitle?.id;
                        $curSubtitle = $curVideo.subtitles.find((s) => s.id == old_id) ?? null;
                    }

                    if ($collabId)
                        wsEmit({joinCollab: { collabId: $collabId, mediaFileId: $mediaFileId! }});

                } catch(error) {
                    acts.add({mode: 'danger', message: $t('Bad video open request. See log.'), lifetime: 5});
                    console.error("Invalid video open request. Error: ", error);
                }
            }
            // addComments
            else if (cmd.addComments) {

                // Add/replace the new comments
                for (const newComment of cmd.addComments.comments) {
                    if (newComment.mediaFileId != $mediaFileId) {
                        console.warn("Comment not for current video. Ignoring.");
                        continue;
                    }
                    $allComments = $allComments.filter((c: { comment: { id: string; }; }) => c.comment.id !== newComment.id);
                    $allComments.push({
                        comment: newComment,
                        indent: 0
                    });
                }

                // Re-sort / turn updated comment tree into an indented, ordered list for UI
                $allComments = indentCommentTree($allComments, commentSortMode);

                // Try to activate comment from URL hash if conditions are met
                tryActivateHashComment();
            }
            // delComment
            else if (cmd.delComment) {
                $allComments = $allComments.filter((c: { comment: { id: string; }; }) => c.comment.id != cmd.delComment!.commentId);
            }
            // collabEvent
            else if (cmd.collabEvent) {
                const evt = cmd.collabEvent;
                if (evt.subtitleId != $curSubtitle?.id) {
                    $curSubtitle = $curVideo?.subtitles.find((s) => s.id == evt.subtitleId) ?? null;
                }
                if (videoPlayer) {
                    if (!evt.paused) {
                        videoPlayer.collabPlay(evt.seekTimeSec, evt.loop);
                    } else {
                        videoPlayer.collabPause(evt.seekTimeSec, evt.loop, evt.drawing);
                    }
                }
                if (lastCollabControllingUser != evt.fromUser) {
                    lastCollabControllingUser = evt.fromUser;
                    acts.add({mode: 'info', message: lastCollabControllingUser + " is controlling", lifetime: 5});
                }
            }
            // setCookies
            else if (cmd.setCookies) {
                let cookie_dict = cmd.setCookies.cookies;
                if (!cookie_dict) {
                    console.error("[SERVER] setCookies command with no cookies. Cmd:", cmd);
                } else {
                    let expireTimestamp = cmd.setCookies.expireTime?.getTime() ?? null;
                    for (const [key, value] of Object.entries(cookie_dict)) {
                        LocalStorageCookies.set(key, value, expireTimestamp);
                    }
                }
            }
            else {
                console.error("[SERVER] UNKNOWN command from server:", cmd);
            }
        });
    });
}

function onMoveItemsToFolder(e: {detail: {dstFolderId: string; ids: Proto3.FolderItemID[], listingData: StringMap}}) {
    let {dstFolderId, ids, listingData} = e.detail;
    wsEmit({moveToFolder: { dstFolderId, ids, listingData }});
}

function onReorderItems(e: {detail: {ids: Proto3.FolderItemID[], listingData: StringMap}}) {
    let {ids, listingData} = e.detail;
    wsEmit({reorderItems: { listingData, ids }});
}

function openMediaFileListItem(e: { detail: { item: Proto3.PageItem_FolderListing_Item, listingData: StringMap }}): void {
    let {item, listingData} = e.detail;
    if (item.openAction) {
        callOrganizerScript(item.openAction, {
            listing_data: listingData,
            item_to_open: item
        });
    } else {
        console.error("No openAction script for item: " + item);
        acts.add({mode: 'error', message: "No open action for item. See log.", lifetime: 5});
    }
}

// ------------

// Expose some API functions to browser JS (=scripts from Server and Organizer)

(window as any).clapshot = {
    openMediaFile: (mediaFileId: string, opts?: { headerHtml?: string, keepHTML?: boolean, preserveTime?: boolean }) => {
        // Player header HTML: keep it (switching within a header), set it, or clear it (plain open).
        if (!opts?.keepHTML) { playerHeaderHtml.set(opts?.headerHtml ?? null); }
        // Optionally resume the current timecode + play state in the newly opened media.
        const time = (opts?.preserveTime && videoPlayer) ? videoPlayer.getCurTime() : 0;
        const wasPlaying = (opts?.preserveTime && videoPlayer) ? !videoPlayer.isPaused() : false;
        wsEmit({ openMediaFile: { mediaFileId } });
        if (opts?.preserveTime && videoPlayer) { videoPlayer.queueSeekOnLoad(time, wasPlaying); }
    },
    renameMediaFile: (mediaFileId: string, newName: string) => { wsEmit({ renameMediaFile: { mediaFileId, newName } }) },
    delMediaFile: (mediaFileId: string) => { wsEmit({ delMediaFile: { mediaFileId } }) },

    callOrganizer: (cmd: string, args: Object) => { wsEmit({ organizerCmd: { cmd, args: JSON.stringify(args) } }) },
    itemsToIDs: (items: Proto3.PageItem_FolderListing_Item[]): Proto3.FolderItemID[] => { return folderItemsToIDs(items) },
    moveToFolder: (
        dstFolderId: string,
        ids: Proto3.FolderItemID[],
        listingData: StringMap) => { wsEmit({ moveToFolder: { dstFolderId, ids, listingData } }) },
    reorderItems: (
        ids: Proto3.FolderItemID[],
        listingData: StringMap) => { wsEmit({ reorderItems: { ids, listingData } }) },
};

/// Evalute a string as Javascript from Organizer (or Server)
function callOrganizerScript(script: Proto3.ScriptCall|undefined, action_args: Object): void {
    if (!script || !script.code ) {
        console.log("callOrganizerScript called with empty code. Ignoring.");
        return;
    }
    if (script.lang != Proto3.ScriptCall_Lang.JAVASCRIPT ) {
        console.error("BUG: Unsupported Organizer script language: " + script.lang);
        acts.add({mode: 'error', message: "BUG: Unsupported script lang. See log.", lifetime: 5});
        return;
    }
    const Function = function () {}.constructor;
    // @ts-ignore
    let scriptFn = new Function("_action_args", script.code);
    console.log("Calling organizer script:", {action_args, code: script.code});
    try {
        scriptFn(action_args);
    } catch (e: any) {
        console.error("Error in organizer script:", e);
        acts.add({mode: 'error', message: "Organizer script error. See log.", lifetime: 5});
    }
}

function onMediaFileListPopupAction(e: { detail: { action: Proto3.ActionDef, items: VideoListDefItem[], listingData: StringMap }})
{
    let {action, items, listingData} = e.detail;
    let itemsObjs = items.map((it) => it.obj);
    console.log("onMediaFileListPopupAction():", {action, itemsObjs, listingData});
    callOrganizerScript(action.action, {
                listing_data: listingData,
                selected_items: itemsObjs
            });
}
</script>


<svelte:window onpopstate={popHistoryState}/>

<span id="popup-container"></span>
<AppShell
    view={curView}
    isAdmin={$curUserIsAdmin}
    displayName={$curUsername ?? ''}
    onnavigate={onNavigate}
    immersive={curView !== 'account' && curView !== 'users' && !!($mediaFileId && $curVideo)}
>
    <div class="flex flex-col h-full w-full {debugLayout?'border-2 border-cyan-300':''}">
            <Notifications />

        {#if curView === 'account'}

        <AccountView displayName={$curUsername ?? ''}>
            {#snippet profile()}<ProfileCard />{/snippet}
        </AccountView>

        {:else if curView === 'users'}

        <UsersView meUsername={$curUserId ?? ''} onaccountdeleted={(user_id) => wsEmit({ organizerCmd: { cmd: 'drop_account_grants', args: JSON.stringify({ user_id }) } })} />

        {:else if !uiConnectedState}

        <!-- ========== "connecting" state ============= -->
        <div class="connecting" role="status">
            <span class="connecting-dot" aria-hidden="true"></span>
            <p>{$t("Connecting...")}</p>
            {#if $connectionErrors.length > 0}
                <details class="connection-errors">
                    <summary>{$t("Details")}</summary>
                    <ul>
                        {#each $connectionErrors as ce}
                        <li><code>{ce}</code></li>
                        {/each}
                    </ul>
                </details>
            {/if}
        </div>

        {:else if $mediaFileId && $curVideo && $curVideo.playbackUrl}

        <!-- ========== video review widgets ============= -->
        <VideoHeader onback={closeVideo} onaddcomments={onAddCommentsBulk} />
        <div class="review">
            <div class="stage">
                <VideoPlayer
                    bind:this={videoPlayer} src={$curVideo.playbackUrl}
                    onseeked={onPlayerSeeked}
                    oncollabreport={onCollabReport}
                    oncommentpinclicked={activateComment}
                    onuploadsubtitles={onUploadSubtitles}
                    onchangesubtitle={onSubtitleChange}
                />
            </div>

            <CommentPanel
                count={$allComments.length}
                sortLabel={commentSortMode === 'timecode' ? $t("By time") : $t("By date")}
                onsort={countTimedRootComments($allComments) >= 2 ? toggleCommentSort : undefined}
            >
                {#each $allComments as it}
                    <CommentCard
                        indent={it.indent}
                        comment={it.comment}
                        ondisplaycomment={onDisplayComment}
                        ondeletecomment={onDeleteComment}
                        onreplytocomment={onReplyComment}
                        oneditcomment={onEditComment}
                    />
                {:else}
                    <p class="no-comments">{$t("No comments yet")}</p>
                {/each}

                {#snippet footer()}
                    {#if $curVideo?.subtitles?.length}
                        <div class="subs-head">
                            <h3>{$t("Subtitles")}</h3>
                            <button class="subs-add" title={$t("Upload subtitles")} aria-label={$t("Upload subtitles")} onclick={onUploadSubtitles}>+</button>
                        </div>
                        {#each $curVideo.subtitles as sub}
                            <SubtitleCard
                                sub={sub}
                                isDefault={$curVideo.defaultSubtitleId == sub.id}
                                onchangesubtitle={onSubtitleChange}
                                ondeletesubtitle={onSubtitleDelete}
                                onupdatesubtitle={onSubtitleUpdate}
                            />
                        {/each}
                    {/if}
                {/snippet}

                {#snippet composer()}
                    <CommentInput bind:this={commentInput} onbuttonclicked={onCommentInputButton} />
                {/snippet}
            </CommentPanel>
        </div>

        {#if $collabId && !collabDialogAck}
        <div class="fixed top-0 left-0 w-full h-full flex justify-center items-center">
            <div class="bg-gray-900 text-white p-4 rounded-md shadow-lg text-center leading-loose">
                <p class="text-xl text-green-500">{$t("Collaborative viewing session active.", { context: "collab" })}</p>
                <p class="">{$t("Session ID is {id}", { context: "collab", id: $collabId })}</p>
                <p class="">{$t("Actions like seek, play and draw are mirrored to all participants.", { context: "collab" })}</p>
                <p class="">{$t("To invite people, copy browser URL and send it to them.", { context: "collab" })}</p>
                <p class="">{$t("Exit by clicking the green icon in header.", { context: "collab" })}</p>
                <button class="bg-gray-800 hover:bg-gray-700 text-green m-2 p-2 rounded-md shadow-lg" onclick={preventDefault(()=>collabDialogAck=true)}>{$t("Understood", { context: "collab", "comment": "button to acknowledge" })}</button>
            </div>
        </div>
        {/if}

        {:else}

            <!-- ========== page components ============= -->
            <div class="organizer_page">
                {#each $curPageItems as pit, pitIdx}
                    {#if pit.html}
                        <div class="page-html">
                            <RawHtmlItem html={pit.html} />
                        </div>
                    {:else if pit.folderListing}
                        {@const fl = pit.folderListing}
                        {@const ld = fl.listingData ?? {}}
                        {@const crumbs = withSharedRoot(parseBreadcrumbs(ld), $curPageId, $t('Shared with me'))}
                        <section class="listing">
                            {#if crumbs.length > 0 || pitIdx === $curPageItems.findIndex((x) => x.folderListing)}
                                <FolderHeader
                                    title={crumbs.at(-1)?.title ?? curPageTitle}
                                    {crumbs}
                                    meta={ld.folder_meta ?? ''}
                                    onopenfolder={openFolderById}
                                    onshare={canShare(ld) && crumbs.length > 0
                                        ? () => openShareSheet(crumbs.at(-1)!.id, crumbs.at(-1)!.title, ld)
                                        : undefined}
                                    oncreatefolder={fl.popupActions.includes('new_folder') ? () => runListAction('new_folder', ld) : undefined}
                                    onupload={fl.allowUpload ? () => uploaders[pitIdx]?.openPicker() : undefined}
                                />
                            {/if}
                            {#snippet listing()}
                                <FolderListing
                                    listingData={fl.listingData}
                                    items={fl.items.map((it)=>({
                                        id: (it.mediaFile?.id ?? it.folder?.id ?? "[BUG: BAD ITEM TYPE]"),
                                        obj: it }))}
                                    dragDisabled = {fl.allowReordering ? false : true}
                                    listPopupActions = {fl.popupActions}
                                    onopenitem = {(d) => openMediaFileListItem({ detail: d })}
                                    on:reorder-items = {onReorderItems}
                                    on:move-to-folder = {onMoveItemsToFolder}
                                    on:refresh-listing = {() => wsEmit({openNavigationPage: {pageId: $curPageId ?? undefined}})}
                                    on:popup-action = {onMediaFileListPopupAction}
                                />
                            {/snippet}
                            {#if fl.allowUpload}
                                <FileUpload
                                    bind:this={uploaders[pitIdx]}
                                    postUrl={uploadUrl}
                                    listingData={ld}
                                    mediaFileAddedAction={fl.mediaFileAddedAction}
                                >
                                    {@render listing()}
                                </FileUpload>
                            {:else}
                                {@render listing()}
                            {/if}
                        </section>
                    {/if}
                {/each}
            </div>


            <div>
                {#if $userMessages.length>0}
                <h1 class="text-2xl m-6 mt-12 text-slate-500">
                    {$t("Latest messages")}
                </h1>
                <div class="gap-4 max-h-56 overflow-y-auto border-l px-2 border-gray-900" role="log">
                    {#each $userMessages as msg}
                    <UserMessage {msg} />
                    {/each}
                </div>
                {/if}
            </div>

            {/if}
    </div>
</AppShell>

{#if shareTarget}
    <ShareSheet
        {...shareTarget}
        meUsername={$curUserId ?? ''}
        callOrganizer={(cmd, args) => wsEmit({ organizerCmd: { cmd, args: JSON.stringify(args) } })}
        onclose={() => (shareTarget = null)}
    />
{/if}


<style>
    .review {
        display: flex;
        flex: 1;
        min-height: 0;
        width: 100%;
    }
    .stage {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        padding: 24px;
        background: var(--bg-app);
    }
    .no-comments {
        margin: 24px 0;
        text-align: center;
        font-size: 14px;
        color: var(--muted);
    }
    .subs-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-top: 8px;
        padding-top: 12px;
        border-top: 1px solid var(--border-subtle);
        color: var(--muted);
        font-size: 13px;
    }
    .subs-head h3 { margin: 0; font: 600 13px var(--font-ui); }
    .subs-add {
        width: 32px;
        height: 32px;
        border: 0;
        border-radius: var(--radius-xs);
        background: transparent;
        color: var(--text-2);
        font-size: 18px;
        cursor: pointer;
    }
    .subs-add:hover { background: var(--bg-hover); }
    @media (max-width: 899px) {
        .review { flex-direction: column; }
        .stage { flex: none; padding: 0; }
    }

    .connecting {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 16px;
        padding: 96px 24px;
        color: var(--muted);
        font-size: 15px;
    }
    .connecting p { margin: 0; }
    .connecting-dot {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: var(--accent);
        animation: pulse 1.2s ease-in-out infinite;
    }
    @keyframes pulse {
        0%, 100% { opacity: 0.25; transform: scale(0.8); }
        50% { opacity: 1; transform: scale(1); }
    }
    .connection-errors {
        max-width: 640px;
        font-size: 12px;
        color: var(--muted);
    }
    .connection-errors summary { cursor: pointer; text-align: center; }
    .connection-errors ul { margin-top: 8px; padding: 0; list-style: none; }

    /* Remove ugly <video><track> background from captions and make font slightly smaller than default */
    :global(::cue) {
        background: transparent;
        font-size: 90%;
    }

    /* Folder pages */
    :global(div.organizer_page){
        padding: 28px 40px 48px;
    }
    :global(.organizer_page .listing + .listing) {
        margin-top: 40px;
    }
    :global(.organizer_page .page-html) {
        color: var(--text-2);
        font-size: 14px;
        margin-bottom: 12px;
    }
    /* Empty-state line the organizer sends below an empty listing */
    :global(.organizer_page .empty-note) {
        margin-top: 24px;
        padding: 32px 16px;
        border: 1px dashed var(--border);
        border-radius: var(--radius);
        color: var(--muted);
        text-align: center;
    }
    /* Admin-only cleanup action below the list of all users' folders */
    :global(.organizer_page .admin-cleanup) {
        margin-top: 24px;
    }
    @media (max-width: 599px) {
        :global(div.organizer_page){
            padding: 12px 16px 24px;
        }
    }

    :global(.organizer_page h1){
        font-size: 2.5rem;
        line-height: 3rem;
        font-weight: 700;
    }

    :global(.organizer_page h2){
        font-size: 2.5rem;
        line-height: 3rem;
    }

    :global(.organizer_page h3){
        font-size: 1.5rem;
        line-height: 2rem;
    }

</style>
