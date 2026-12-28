<script lang="ts">
    import { loadReport, type ParsedReport } from "@/lib/report/report";
    import { links } from "./layout/links";
    import SiteHeader from "./layout/SiteHeader.svelte";

    interface Props {
        onLoaded: (file: File, report: ParsedReport) => void;
    }

    let { onLoaded }: Props = $props();

    type View = { kind: "idle" } | { kind: "loading"; name: string } | { kind: "error"; name: string; message: string };

    const features = [
        { icon: "icon-[mingcute--sitemap-fill]", tone: "text-violet-light", title: "Profiler & Flame Graph", text: "Diagnose lag with wall, CPU, allocation, and lock call trees plus an interactive flame graph." },
        { icon: "icon-[mingcute--map-pin-fill]", tone: "text-mint", title: "Regions & Threads", text: "Inspect per-region TPS, tick percentiles, timelines, block lookups, and thread utilization." },
        { icon: "icon-[mingcute--memory-stick-fill]", tone: "text-sky", title: "Memory & GC", text: "Track heap usage over time, memory pools, garbage collection pauses, and top allocating classes." },
        { icon: "icon-[mingcute--plugin-2-fill]", tone: "text-orange", title: "Network, Plugins & Configs", text: "Review traffic and packet counts, attribute load by plugin or mod, and search packaged configs." },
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

<main class="mx-auto flex w-full max-w-5xl flex-col gap-7 px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
    <section class="flex max-w-2xl flex-col gap-2">
        <h1 class="text-3xl font-semibold tracking-tight text-text sm:text-4xl">Open a profile</h1>
        <p class="text-[0.9375rem]/relaxed text-muted">
            Grab a <code class="rounded-sm bg-card px-1.5 py-0.5 font-mono text-[0.875em] text-text">.report</code> file from
            <code class="rounded-sm bg-card px-1.5 py-0.5 font-mono text-[0.875em] text-text">profiles/</code> in your server folder and drop it in to see what's lagging your server.
        </p>
    </section>

    <section aria-label="Open a profile" class="flex flex-col gap-3">
        <label aria-busy={view.kind === "loading"} class="relative flex min-h-52 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-7 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-violet-light {dragging ? 'border-violet bg-tint' : 'border-line-strong bg-panel hover:bg-card'}" class:pointer-events-none={view.kind === "loading"} ondragleave={onDragLeave} ondragover={onDragOver} ondrop={onDrop}>
            {#if view.kind === "loading"}
                <span aria-hidden="true" class="size-10 animate-spin rounded-full border-2 border-line-strong border-t-violet"></span>
                <span class="text-base font-semibold tracking-tight text-text">Reading report…</span>
                <span class="font-mono text-xs text-muted">{view.name}</span>
            {:else}
                <span aria-hidden="true" class="icon-[mingcute--file-upload-fill] size-10 text-violet-light"></span>
                <div class="flex flex-col gap-0.5">
                    <span class="text-base font-semibold tracking-tight text-text">
                        {dragging ? "Drop file to open" : "Drop a .report file here"}
                    </span>
                    <span class="text-[0.8125rem] text-muted">or select one from your computer</span>
                </div>
                <span class="mt-1 inline-flex h-9 items-center rounded-md bg-violet px-4.5 text-sm font-semibold text-ground transition-colors hover:bg-violet-hover">Choose a file</span>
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
    </section>

    <section aria-label="Features">
        <ul class="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
            {#each features as feature (feature.title)}
                <li class="flex items-center gap-4">
                    <span aria-hidden="true" class="{feature.icon} size-11 flex-none {feature.tone}"></span>
                    <div class="flex flex-col gap-1">
                        <h2 class="font-semibold text-text">{feature.title}</h2>
                        <p class="text-[0.8125rem]/relaxed text-muted">{feature.text}</p>
                    </div>
                </li>
            {/each}
        </ul>
    </section>

    <footer class="flex flex-col gap-1 border-t border-line pt-5 text-center text-xs/relaxed text-faint">
        <p>
            <a class="text-muted underline decoration-line-strong underline-offset-3 transition-colors hover:text-text" href={links.amethystGithub} rel="noopener" target="_blank">Amethyst</a>
            and
            <a class="text-muted underline decoration-line-strong underline-offset-3 transition-colors hover:text-text" href={links.github} rel="noopener" target="_blank">Amethyst Viewer</a>
            are open source and available on GitHub.
        </p>
        <p>Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.</p>
    </footer>
</main>
