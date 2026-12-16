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

<main class="mx-auto flex max-w-2xl flex-col gap-6 p-8">
    <h1 class="text-2xl font-semibold">Open a profile</h1>
    <p>
        Load an Amethyst <code>report</code> file. It's read in this browser and never uploaded.
    </p>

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
