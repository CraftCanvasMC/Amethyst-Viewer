<script lang="ts">
    import { loadReport, type ParsedReport } from "@/lib/report/report";
    import SiteHeader from "./layout/SiteHeader.svelte";

    interface Props {
        onLoaded: (file: File, report: ParsedReport) => void;
    }

    let { onLoaded }: Props = $props();

    type View = { kind: "idle" } | { kind: "loading"; name: string } | { kind: "error"; name: string; message: string };

    const sections = [
        { icon: "icon-[mingcute--information-fill]", tone: "text-sky", label: "System Info", text: "CPU, memory, disk, OS, JVM flags, and recording settings." },
        { icon: "icon-[mingcute--sitemap-fill]", tone: "text-violet-light", label: "Call Tree", text: "Wall, CPU, allocation, and lock stacks with a flame graph." },
        { icon: "icon-[mingcute--map-pin-fill]", tone: "text-mint", label: "Regions", text: "Per-region TPS, tick percentiles, timelines, and block lookup." },
        { icon: "icon-[mingcute--memory-stick-fill]", tone: "text-violet-light", label: "Memory & GC", text: "Heap usage over time, memory pools, and GC pause history." },
        { icon: "icon-[mingcute--chart-network-fill]", tone: "text-sky", label: "Network", text: "Bandwidth over time, per-region traffic, and top packet counts." },
        { icon: "icon-[mingcute--plugin-2-fill]", tone: "text-orange", label: "Plugins & Mods", text: "Time and allocation shares broken down by source and thread." },
        { icon: "icon-[mingcute--chip-fill]", tone: "text-amber", label: "Threads", text: "Tick vs. task utilization and per-thread call trees." },
        { icon: "icon-[mingcute--file-code-fill]", tone: "text-magenta", label: "Configs", text: "Searchable tree view of packaged server configuration files." },
    ];

    let view = $state<View>({ kind: "idle" });
    let dragging = $state(false);

    async function open(file: File) {
        view = { kind: "loading", name: file.name };
        try {
            const report = await loadReport(file);
            view = { kind: "idle" };
            onLoaded(file, report);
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

<SiteHeader />

<main class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
    <section class="flex max-w-2xl flex-col gap-2.5">
        <p class="font-mono text-xs font-medium tracking-[0.12em] text-violet-light uppercase">Amethyst Profiler Viewer</p>
        <h1 class="text-3xl font-semibold tracking-tight text-text sm:text-4xl">Open a profile</h1>
        <p class="text-[0.9375rem]/relaxed text-muted">
            Grab a <code class="rounded-sm bg-card px-1.5 py-0.5 font-mono text-[0.875em] text-text">.report</code> file from
            <code class="rounded-sm bg-card px-1.5 py-0.5 font-mono text-[0.875em] text-text">profiles/</code> in your server folder and drop it in to inspect what is slowing down your server.
        </p>
    </section>

    <div class="flex flex-col gap-3">
        <label aria-busy={view.kind === "loading"} class="relative flex min-h-60 cursor-pointer flex-col items-center justify-center gap-3.5 rounded-lg border border-dashed p-8 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-violet-light {dragging ? 'border-violet bg-tint' : 'border-line-strong bg-panel hover:bg-card'}" class:pointer-events-none={view.kind === "loading"} ondragleave={onDragLeave} ondragover={onDragOver} ondrop={onDrop}>
            {#if view.kind === "loading"}
                <span aria-hidden="true" class="size-11 animate-spin rounded-full border-2 border-line-strong border-t-violet"></span>
                <span class="text-lg font-semibold tracking-tight text-text">Reading report…</span>
                <span class="font-mono text-xs text-muted">{view.name}</span>
            {:else}
                <span aria-hidden="true" class="icon-[mingcute--file-upload-fill] size-12 text-violet-light"></span>
                <div class="flex flex-col gap-1">
                    <span class="text-lg font-semibold tracking-tight text-text">
                        {dragging ? "Drop file to open" : "Drop a .report file here"}
                    </span>
                    <span class="text-sm text-muted">or select one from your computer</span>
                </div>
                <span class="mt-1 inline-flex h-10 items-center rounded-md bg-violet px-5 text-sm font-semibold text-ground transition-colors hover:bg-violet-hover">Choose a file</span>
            {/if}
            <input accept=".report" class="sr-only" disabled={view.kind === "loading"} onchange={onPick} type="file" />
        </label>

        {#if view.kind === "error"}
            <div role="alert" class="flex items-start gap-2.5 rounded-lg bg-danger-bg px-4 py-3 text-sm text-danger-text">
                <span aria-hidden="true" class="icon-[mingcute--alert-fill] mt-0.5 size-4 flex-none text-danger"></span>
                <div>
                    <b class="font-semibold text-danger-strong">{view.message}</b><br />
                    <span class="font-mono text-xs">{view.name}</span>
                </div>
            </div>
        {/if}

        <p class="flex items-center gap-2 text-xs text-faint">
            <span aria-hidden="true" class="icon-[mingcute--safety-certificate-fill] size-4 flex-none text-violet-light"></span>
            Everything stays in your browser, the report never gets uploaded anywhere
        </p>
    </div>

    <section aria-label="What is inside a report" class="flex flex-col gap-3">
        <h2 class="text-xs font-medium tracking-wider text-faint uppercase">What's inside a report</h2>
        <ul class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {#each sections as item (item.label)}
                <li class="flex flex-col gap-2.5 rounded-lg border border-line bg-panel p-4">
                    <span aria-hidden="true" class="{item.icon} size-7 {item.tone}"></span>
                    <div class="flex flex-col gap-1">
                        <span class="font-semibold text-text">{item.label}</span>
                        <p class="text-xs/relaxed text-muted">{item.text}</p>
                    </div>
                </li>
            {/each}
        </ul>
    </section>
</main>
