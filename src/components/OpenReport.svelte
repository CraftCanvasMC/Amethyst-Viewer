<script lang="ts">
    import { loadReport, type ParsedReport } from "@/lib/report/report";
    import CircleExclamationPoint from "@lucide/svelte/icons/circle-exclamation-point";
    import ShieldCheck from "@lucide/svelte/icons/shield-check";
    import Upload from "@lucide/svelte/icons/upload";
    import Backdrop from "./layout/Backdrop.svelte";
    import SiteHeader from "./layout/SiteHeader.svelte";

    interface Props {
        onLoaded: (name: string, report: ParsedReport) => void;
    }

    let { onLoaded }: Props = $props();

    type View = { kind: "idle" } | { kind: "loading"; name: string } | { kind: "error"; name: string; message: string };

    let view = $state<View>({ kind: "idle" });
    let dragging = $state(false);

    async function open(file: File) {
        view = { kind: "loading", name: file.name };
        try {
            const report = await loadReport(file);
            view = { kind: "idle" };
            onLoaded(file.name, report);
        } catch (error) {
            view = {
                kind: "error",
                name: file.name,
                message: error instanceof Error ? error.message : String(error),
            };
        }
    }

    function onPick(event: Event) {
        const input = event.currentTarget as HTMLInputElement;
        const file = input.files?.[0];
        input.value = "";
        if (file) open(file);
    }

    function onDrop(event: DragEvent) {
        event.preventDefault();
        dragging = false;
        const file = event.dataTransfer?.files[0];
        if (file) open(file);
    }

    function onDragOver(event: DragEvent) {
        event.preventDefault();
        dragging = true;
    }

    function onDragLeave(event: DragEvent) {
        const label = event.currentTarget as HTMLElement;
        if (!label.contains(event.relatedTarget as Node | null)) dragging = false;
    }
</script>

<svelte:head>
    <title>Amethyst Viewer</title>
</svelte:head>

<Backdrop />
<SiteHeader />

<main class="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
    <section class="flex max-w-3xl flex-col gap-4">
        <span class="inline-flex items-center gap-2 self-start rounded-full border border-tint-line bg-tint/60 px-3 py-1 text-xs font-medium tracking-[0.2em] text-violet-light uppercase">
            <img alt="" class="h-4 w-auto" height="128" src="/crystal.png" width="51" />
            Amethyst viewer
        </span>
        <h1 class="text-5xl font-semibold tracking-tight sm:text-6xl">Open a profile</h1>
        <p class="max-w-2xl text-lg/8 text-muted">
            Grab a <code class="font-mono text-text">.report</code> file from
            <code class="font-mono text-text">profiles/</code> in your server folder and drop it in to see what's lagging your server
        </p>
    </section>

    <div class="flex flex-col gap-5 rounded-2xl border border-line bg-panel/80 p-5 backdrop-blur-sm sm:p-6">
        <label aria-busy={view.kind === "loading"} class="relative flex min-h-100 flex-1 cursor-pointer flex-col items-center justify-center gap-4 rounded-xl border-[1.5px] border-dashed p-8 text-center transition-colors hover:bg-tint-strong has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-violet-light {dragging ? 'border-magenta bg-tint-strong' : 'border-violet bg-tint/70'}" class:pointer-events-none={view.kind === "loading"} ondragleave={onDragLeave} ondragover={onDragOver} ondrop={onDrop}>
            {#if view.kind === "loading"}
                <span aria-hidden="true" class="size-14 animate-spin rounded-full border-2 border-tint-line border-t-violet-light"></span>
                <span class="text-xl font-semibold">Reading report…</span>
                <span class="font-mono text-sm text-muted">{view.name}</span>
            {:else}
                <span class="flex size-16 items-center justify-center rounded-2xl border border-tint-line bg-ground/40">
                    <Upload class="size-8 text-violet-light" strokeWidth={1.6} />
                </span>
                <span class="text-xl font-semibold">
                    {dragging ? "Drop it to open" : "Drop a report in here"}
                </span>
                <span class="text-base text-muted">or</span>
                <span class="inline-flex min-h-12 items-center rounded-lg bg-violet px-6 text-base font-semibold text-ground shadow-[0_8px_30px_-8px] shadow-violet/60">Choose a file</span>
            {/if}
            <input accept=".report" class="sr-only" disabled={view.kind === "loading"} onchange={onPick} type="file" />
        </label>

        {#if view.kind === "error"}
            <div role="alert" class="flex items-start gap-2.5 rounded-xl border border-danger-line bg-danger-bg px-4 py-3.5 text-[0.9375rem] text-danger-text">
                <CircleExclamationPoint class="mt-0.5 size-4.5 flex-none text-danger" />
                <div>
                    <b class="text-danger-strong">{view.message}</b><br />
                    <span class="font-mono text-sm">{view.name}</span>
                </div>
            </div>
        {/if}

        <p class="flex items-center gap-2 text-muted">
            <ShieldCheck class="size-4 flex-none text-violet-light" />
            Everything stays in your browser, the report never gets uploaded anywhere
        </p>
    </div>
</main>
