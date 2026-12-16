<script lang="ts">
    import { loadReport, type ParsedReport } from "@/lib/report/report";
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
</script>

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
            <code class="font-mono text-text">profiles/</code> in your server folder and drop it in to see whats lagging your server
        </p>
    </section>

    <label class="flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded border-2 border-dashed p-8 text-center" class:bg-gray-100={dragging} ondragleave={() => (dragging = false)} ondragover={onDragOver} ondrop={onDrop}>
        <span>Drop a report here, or click to choose a file</span>
        <input accept=".report" class="sr-only" onchange={onPick} type="file" />
    </label>

    {#if view.kind === "loading"}
        <p>Loading {view.name}…</p>
    {:else if view.kind === "error"}
        <p role="alert" class="rounded border border-red-400 bg-red-50 p-3 text-red-800">
            <b>{view.name}:</b>
            {view.message}
        </p>
    {/if}
</main>
