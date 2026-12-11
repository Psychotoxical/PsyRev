<script lang="ts">
import LocalStorageCookies from "@/cookies";
import Dropzone from "svelte-file-dropzone"
import { t } from "@/i18n";

let dragActive: boolean = $state(false);
let files = {
    accepted: [] as File[],
    rejected: [] as File[]
};


    interface Props {
        postUrl: string;
        // Passed to HTTP POST request:
        listingData: Object;
        mediaFileAddedAction: string|undefined;
        children?: import('svelte').Snippet;
    }

    let {
        postUrl,
        listingData,
        mediaFileAddedAction,
        children
    }: Props = $props();


let progressBar: HTMLProgressElement | undefined = $state();
let statusTxt: string = $state("");
let uploadingNow: boolean = $state(false);
let form: HTMLFormElement | undefined;
let inputElement: HTMLInputElement | undefined = $state();
let percent: number = $state(0);

/** Opens the system file picker (the drop area itself does not react to clicks). */
export function openPicker() {
    inputElement?.click();
}

function afterUpload()
{
    // Delay for 3 secs to allow user to see the progress bar
    setTimeout(() => {
        statusTxt = "";
        uploadingNow = false;
        if (form) { form.reset(); }
        if (progressBar) progressBar.value = 0;
    }, 3000);
}

function progressHandler(event: ProgressEvent<XMLHttpRequestEventTarget>)
{
    uploadingNow = true;
    // loaded_total = "Uploaded " + event.loaded + " bytes of " + event.total;
    percent = Math.round((event.loaded / event.total) * 100);
    if (progressBar) progressBar.value = percent;
    statusTxt = $t("Uploading · {percent} %", { percent });
}

function completeHandler(event: ProgressEvent<XMLHttpRequestEventTarget>) {
    const ok = (event.target as XMLHttpRequest).status < 400;
    statusTxt = ok ? $t("Uploaded. Processing starts shortly.") : $t("Upload failed. Try again.");
    percent = 100;
    if (progressBar) progressBar.value = 100;
    afterUpload();
}

function errorHandler(_event: ProgressEvent<XMLHttpRequestEventTarget>) {
    statusTxt = $t("Upload failed. Try again.");
    afterUpload();
}

function abortHandler(_event: ProgressEvent<XMLHttpRequestEventTarget>) {
    statusTxt = $t("Upload cancelled");
    afterUpload();
}

function upload() {
    for (let i=0; i<files.accepted.length; i++) {
        var file = files.accepted[i];
        var formdata = new FormData();
        formdata.append("fileupload", file);
        var ajax = new XMLHttpRequest();
        statusTxt = $t("Uploading: {filename}...", { filename: file.name });
        ajax.upload.addEventListener("progress", progressHandler, false);
        ajax.addEventListener("load", completeHandler, false);
        ajax.addEventListener("error", errorHandler, false) ;
        ajax.addEventListener("abort", abortHandler, false);
        ajax.open("POST", postUrl);
        ajax.setRequestHeader("X-FILE-NAME", encodeURIComponent(file.name));

        let upload_cookies = { ...LocalStorageCookies.getAllNonExpired() };
        if (mediaFileAddedAction)
            upload_cookies["media_file_added_action"] = mediaFileAddedAction;
        upload_cookies["listing_data_json"] = JSON.stringify(listingData);
        ajax.setRequestHeader("X-CLAPSHOT-COOKIES", JSON.stringify(upload_cookies));

        ajax.send(formdata);
    }
    files.accepted = [];
    files.rejected = [];
}

function onDropFiles(e: any) {
    dragActive = false;
    files.accepted = e.detail.acceptedFiles || [];
    files.rejected = e.detail.fileRejections || [];
    if (files.rejected.length > 0 && files.accepted.length == 0) {
        alert($t("Drop rejected. Only video, audio and image files are allowed."));
    }
    upload();
}
</script>

<div class="upload-area">
    <Dropzone
        accept={['video/*', 'image/*', 'audio/*']}
        disableDefaultStyles={true}
        noClick={true}
        noKeyboard={true}
        bind:inputElement
        containerClasses="custom-dropzone {dragActive ? 'drag-active' : ''}"
        on:drop={onDropFiles}
        on:dragenter={() => { dragActive = true; }}
        on:dragleave={() => { dragActive = false; }}
    >
        {#if uploadingNow}
            <div class="status" role="status">
                <span>{statusTxt}</span>
                <progress bind:this={progressBar} value={percent} max="100" aria-label={$t("Upload progress")}></progress>
            </div>
        {/if}
        {@render children?.()}
        {#if dragActive}
            <div class="drop-hint" aria-hidden="true">{$t("Drop to upload")}</div>
        {/if}
    </Dropzone>
</div>

<style>
.upload-area {
    position: relative;
}
:global(.custom-dropzone) {
    position: relative;
    min-height: 160px;
    border-radius: var(--radius);
    outline: none;
}
:global(.custom-dropzone.drag-active) {
    box-shadow: 0 0 0 2px var(--accent);
    background: var(--accent-dim);
}
.drop-hint {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font: 600 16px var(--font-ui);
    color: var(--accent);
    pointer-events: none;
}
.status {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
    padding: 10px 16px;
    border-radius: var(--radius-sm);
    background: var(--bg-card);
    font-size: 14px;
    color: var(--text-2);
}
progress {
    flex: 1;
    height: 6px;
    appearance: none;
    border: 0;
    border-radius: 999px;
    overflow: hidden;
    background: var(--bg-hover);
}
progress::-webkit-progress-bar {
    background: var(--bg-hover);
}
progress::-webkit-progress-value {
    background: var(--accent);
}
progress::-moz-progress-bar {
    background: var(--accent);
}
</style>
