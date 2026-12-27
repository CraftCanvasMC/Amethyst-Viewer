<script lang="ts">
    import { buildCallTree, ROOT, type SampleKind } from "@/lib/analysis/call-tree";
    import { regionLabel } from "@/lib/analysis/regions";
    import { isModded } from "@/lib/analysis/source-shares";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { frameName, TREE_GUIDES, TREE_STEP } from "@/lib/analysis/frame-name";
    import { findCalls, hotPath, SMALLEST_SHARE, treeRows } from "@/lib/analysis/tree-rows";
    import { formatBytes, formatNanos } from "@/lib/format";
    import { heat, HEAT_GRADIENT } from "@/lib/heat";
    import type { ParsedReport } from "@/lib/report/report";
    import type { Samples } from "@/lib/report/sections/samples";
    import { GLOBAL_HANDLE } from "@/lib/report/sections/timeline";
    import Select from "../../ui/Select.svelte";
    import RangeNote from "../RangeNote.svelte";
    import TimelineCharts from "../TimelineCharts.svelte";
    import { timelinePoints } from "@/lib/analysis/timeline-points";
    import FlameGraph from "./FlameGraph.svelte";

    interface Props {
        report: ParsedReport;
        samples: Samples;
        range?: TimeRange;
        region?: number;
        regions?: number[];
        threads?: number[];
        plugin?: number;
        kind: SampleKind;
        embedded?: boolean;
    }

    let { report, samples, range = $bindable(), region = $bindable(), regions, threads, plugin = $bindable(), kind = $bindable(), embedded = false }: Props = $props();

    const kinds: { id: SampleKind; label: string }[] = [
        { id: "wall", label: "Wall" },
        { id: "cpu", label: "CPU" },
        { id: "allocation", label: "Allocations" },
        { id: "lock", label: "Locks" },
    ];
    const limit = 1000;

    let everyThread = $state(false);

    const available = $derived(
        kinds.filter(({ id }) => {
            const set = samples[id];
            if (!set.enabled) return false;
            if (!threads) return true;
            for (let i = 0; i < set.count; i++) if (threads.includes(set.thread[i])) return true;
            return false;
        })
    );

    $effect(() => {
        if (available.length && !available.some(({ id }) => id === kind)) kind = available[0].id;
    });
    let nativeChoice = $state<boolean>();
    const hideNative = $derived(nativeChoice ?? !threads);
    let query = $state("");
    let view = $state<"tree" | "flame">("tree");
    let perTick = $state(false);

    const metadata = $derived(report.sections.metadata);
    const timeline = $derived(report.sections.timeline);
    const durationMicros = $derived(metadata?.durationMicros ?? 0);
    const tickMicros = $derived((metadata?.tickIntervalNs ?? 50_000_000) / 1000);
    const points = $derived(timeline && !embedded && durationMicros > 0 ? timelinePoints(timeline, { from: 0, to: durationMicros }, Math.max(1_000_000, durationMicros / 300), region) : []);
    const hasGlobal = $derived(timeline?.handles.some((handle) => handle.id === GLOBAL_HANDLE) ?? false);

    const plugins = $derived(
        samples.sources
            .map(({ name, kind }, index) => ({ name, kind, index }))
            .filter((source) => source.kind !== "internals")
            .sort((a, b) => a.name.localeCompare(b.name))
    );

    const tree = $derived(buildCallTree(samples, { kind, handle: region, handles: regions, fromMicros: range?.from, toMicros: range?.to, gameThreadsOnly: threads ? false : !everyThread && plugin === undefined, threads, source: plugin, hideNative }));
    const needle = $derived(query.trim().toLowerCase());
    const found = $derived(needle.length > 1 ? findCalls(samples, tree, needle) : undefined);
    let open = $derived(found?.open ?? new Set(hotPath(tree, ROOT)));
    const rows = $derived(treeRows(tree, open));

    const ticks = $derived.by(() => {
        const from = range?.from ?? -Infinity;
        const to = range?.to ?? Infinity;
        const handles = (region !== undefined ? [region] : (regions ?? [])).flatMap((id) => timeline?.handlesById.get(id) ?? []);
        let count = 0;
        for (const handle of handles) for (let i = 0; i < handle.ticks.count; i++) if (handle.ticks.startMicros[i] >= from && handle.ticks.startMicros[i] < to) count++;
        if (count > 0) return count;
        const micros = range ? range.to - range.from : (metadata?.durationMicros ?? 0);
        return Math.max(1, Math.round(micros / ((metadata?.tickIntervalNs ?? 50_000_000) / 1000)));
    });

    let hovered = $state<number>();
    const subtreeEnd = $derived.by(() => {
        if (hovered === undefined || !rows[hovered]) return -1;
        let end = hovered + 1;
        while (end < rows.length && rows[end].depth > rows[hovered].depth) end++;
        return end;
    });

    const step = TREE_STEP;
    const guides = TREE_GUIDES;

    function toggle(node: number) {
        open = new Set(open.has(node) ? [...open].filter((other) => other !== node) : [...open, ...hotPath(tree, node)]);
    }

    function format(value: number) {
        return kind === "allocation" ? formatBytes(value) : formatNanos(value);
    }

    function share(value: number) {
        return tree.total > 0 ? value / tree.total : 0;
    }

    function percent(value: number) {
        const part = share(value);
        return part >= SMALLEST_SHARE ? `${(part * 100).toFixed(1)}%` : "";
    }

    function amount(value: number) {
        if (!perTick) return percent(value);
        return share(value) >= SMALLEST_SHARE ? format(value / ticks) : "";
    }

    function label(node: number) {
        const { type, method } = name(node);
        return type ? `${type}.${method}` : method;
    }

    function details(node: number) {
        const { raw, plugin } = name(node);
        const total = tree.totals[node];
        return [raw, `${format(total)} total (${percent(total) || "<0.1%"}), ${format(total / ticks)} per tick`, `${format(tree.selfs[node])} self`, ...(plugin ? [`From ${plugin}`] : [])];
    }

    function owner(node: number) {
        const source = samples.sources[samples.frames.source[tree.frame[node]]];
        return source?.kind === "internals" ? undefined : source?.name;
    }

    function name(node: number) {
        return { ...frameName(samples, tree.frame[node]), plugin: owner(node) === owner(tree.parent[node]) ? undefined : owner(node) };
    }
</script>

<div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        {#if embedded}
            <h3 class="text-base font-semibold tracking-tight text-text">Call tree</h3>
        {:else}
            <h2 class="text-xl font-semibold tracking-tight text-text">Call tree</h2>
        {/if}
        <div class="flex flex-wrap items-center gap-2.5">
            <div aria-label="View" class="flex rounded-md border border-line bg-panel p-0.5 text-[0.8125rem]" role="group">
                {#each [{ id: "tree", label: "Tree" }, { id: "flame", label: "Flame graph" }] as const as { id, label } (id)}
                    <button aria-pressed={id === view} class="cursor-pointer rounded-sm px-3 py-1 font-medium transition-colors {id === view ? 'bg-violet text-ground' : 'text-muted hover:text-text'}" onclick={() => (view = id)} type="button">{label}</button>
                {/each}
            </div>
            <div aria-label="Samples to show" class="flex rounded-md border border-line bg-panel p-0.5 text-[0.8125rem]" role="group">
                {#each available as { id, label } (id)}
                    <button aria-pressed={id === kind} class="cursor-pointer rounded-sm px-3 py-1 font-medium transition-colors {id === kind ? 'bg-violet text-ground' : 'text-muted hover:text-text'}" onclick={() => (kind = id)} type="button">{label}</button>
                {/each}
            </div>
        </div>
    </div>

    {#if !embedded}
        <RangeNote bind:range text="The tree only counts" />
    {/if}

    <section aria-label="Call tree" class="rounded-lg border border-line bg-panel p-5">
        <div class="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2.5 text-[0.8125rem] text-muted">
            <label class="flex min-w-60 flex-1 items-center gap-2.5 rounded-md border border-line bg-card px-3 transition-colors focus-within:border-violet">
                <span aria-hidden="true" class="icon-[mingcute--search-2-fill] size-4 flex-none text-faint"></span>
                <input aria-label="Search the call tree" bind:value={query} class="h-9 w-full bg-transparent text-text placeholder:text-faint focus-visible:outline-none" placeholder="Search classes and methods" type="search" />
            </label>
            {#if hasGlobal && !embedded}
                <div aria-label="Threads to show" class="flex h-9 items-center rounded-md border border-line bg-card p-0.5" role="group">
                    {#each [{ id: undefined, label: "Game Threads", title: "Every region and the global tick" }, { id: GLOBAL_HANDLE, label: "Global Tick", title: "Only work that isn't tied to one region" }] as { id, label, title } (label)}
                        <button aria-pressed={region === id} class="h-full cursor-pointer rounded-sm px-3 font-medium transition-colors {region === id ? 'bg-violet text-ground' : 'text-muted hover:text-text'}" onclick={() => (region = id)} {title} type="button">{label}</button>
                    {/each}
                </div>
            {/if}
            {#if region !== undefined && region !== GLOBAL_HANDLE && !embedded}
                <button class="flex h-9 cursor-pointer items-center gap-2 rounded-md bg-tint-strong px-3 font-medium text-violet-light transition-colors hover:bg-tint" onclick={() => (region = undefined)} title="Show every region again" type="button">{regionLabel(timeline, region)} only<span aria-hidden="true" class="icon-[mingcute--close-fill] size-3.5"></span></button>
            {/if}
            {#if plugins.length}
                <Select bind:value={plugin} class="min-w-44" label={isModded(samples) ? "Mod" : "Plugin"} options={[{ value: undefined, label: isModded(samples) ? "Every mod" : "Every plugin" }, ...plugins.map(({ name, index }) => ({ value: index as number | undefined, label: name }))]} />
            {/if}
            <button aria-pressed={hideNative} class="h-9 cursor-pointer rounded-md px-3 font-medium transition-colors {hideNative ? 'bg-tint-strong text-violet-light' : 'bg-card text-muted hover:bg-raised hover:text-text'}" onclick={() => (nativeChoice = !hideNative)} title="Native, C++ and kernel frames (libc, JVM stubs) are folded into the Java method that called them" type="button">
                {hideNative ? "Native frames hidden" : "Hide native frames"}
            </button>
            {#if !threads}
                <button aria-pressed={perTick} class="h-9 cursor-pointer rounded-md px-3 font-medium transition-colors {perTick ? 'bg-tint-strong text-violet-light' : 'bg-card text-muted hover:bg-raised hover:text-text'}" onclick={() => (perTick = !perTick)} title="Show each call's cost per tick over {ticks.toLocaleString()} ticks, instead of its share of the total" type="button">
                    {kind === "allocation" ? "Bytes per tick" : "ms per tick"}
                </button>
            {/if}
            {#if !threads && metadata?.settings.sampling?.everything && region === undefined && plugin === undefined && kind !== "wall"}
                <button aria-pressed={everyThread} class="h-9 cursor-pointer rounded-md px-3 font-medium transition-colors {everyThread ? 'bg-tint-strong text-violet-light' : 'bg-card text-muted hover:bg-raised hover:text-text'}" onclick={() => (everyThread = !everyThread)} type="button">
                    {everyThread ? "Other threads included" : "Include other threads"}
                </button>
            {/if}
        </div>

        {#if rows.length}
            <p class="mb-3 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                {#if found}
                    <span class="tabular-nums">{found.matches.size.toLocaleString()} {found.matches.size === 1 ? "match" : "matches"}, {percent(found.value) || "0%"} of {format(tree.total)}</span>
                {:else}
                    <span class="tabular-nums"
                        >{format(tree.total)} from {tree.samples.toLocaleString()} samples{#if !threads}, {format(tree.total / ticks)} per tick over {ticks.toLocaleString()} ticks{/if}</span
                    >
                {/if}
                <span class="flex items-center gap-2 text-xs text-faint tabular-nums">
                    <span>0.1%</span>
                    <span aria-hidden="true" class="h-1.5 w-24 rounded-xs" style:background={HEAT_GRADIENT}></span>
                    <span>100%</span>
                    <span class="ml-2">Calls under 0.1% are left out</span>
                </span>
            </p>
            {#if view === "flame"}
                <FlameGraph color={(node) => heat(share(tree.totals[node]))} {details} {label} matches={found?.matches} {tree} />
            {:else}
                <div class="overflow-x-auto font-mono text-[0.8125rem] whitespace-nowrap">
                    <p class="flex gap-3 border-b border-line px-2 pb-2 font-sans text-xs font-medium tracking-wider text-faint uppercase">
                        <span class="{perTick ? 'w-20' : 'w-14'} text-right">{perTick ? "Per tick" : "Total"}</span>
                        <span class="w-16"></span>
                        <span class="pl-4.5">Method</span>
                    </p>
                    <ul class="min-w-max pt-1">
                        {#each rows.slice(0, limit) as { node, depth, leaf }, index (node)}
                            {@const { pkg, raw, type, method, lambda, plugin } = name(node)}
                            {@const total = share(tree.totals[node])}
                            <li class={hovered !== undefined && index > hovered && index < subtreeEnd ? "bg-tint" : ""}>
                                <button aria-expanded={leaf ? undefined : open.has(node)} class="group flex w-full items-center gap-3 rounded-sm px-2 text-left transition-colors hover:bg-card {leaf ? '' : 'cursor-pointer'}" onblur={() => (hovered = undefined)} onclick={() => !leaf && toggle(node)} onfocus={() => (hovered = index)} onmouseenter={() => (hovered = index)} onmouseleave={() => (hovered = undefined)} title="{raw}&#10;{format(tree.totals[node])} total, {format(tree.selfs[node])} self{percent(tree.selfs[node]) ? ` (${percent(tree.selfs[node])})` : ''}" type="button">
                                    <span class="{perTick ? 'w-20' : 'w-14'} py-1 text-right font-medium tabular-nums" style:color={heat(total)}>{amount(tree.totals[node])}</span>
                                    <span aria-hidden="true" class="h-1.5 w-16 flex-none overflow-hidden rounded-xs bg-card">
                                        <span class="block h-full rounded-xs" style:background={heat(total, 0.9)} style:width="{Math.max(total * 100, 1.5)}%"></span>
                                    </span>
                                    <span class="flex items-center self-stretch">
                                        {#if depth}
                                            <span aria-hidden="true" class="flex-none self-stretch" style:background={guides} style:background-position="{step / 2}rem 0" style:width="{depth * step}rem"></span>
                                        {/if}
                                        <span aria-hidden="true" class="icon-[mingcute--right-fill] mr-1 size-4 flex-none text-faint transition-transform group-hover:text-muted {leaf ? 'invisible' : open.has(node) ? 'rotate-90' : ''}"></span>
                                        <span class="py-1 {found?.matches.has(node) ? 'rounded-xs bg-tint-strong px-0.5' : ''}">
                                            <span class="text-faint">{pkg}</span>{#if type}<span class="text-text">{type}</span>{#if lambda !== "wrapper"}<span class="text-faint">.</span>{/if}{/if}{#if lambda === "wrapper"}<span class="mx-1 rounded-xs bg-magenta-bg px-1 font-sans text-xs text-magenta" title="Lambda: the generated class that runs it">λ</span>{/if}<span class="text-violet-light">{method}</span>{#if lambda === "body"}<span class="ml-1 rounded-xs bg-magenta-bg px-1 font-sans text-xs text-magenta" title="Lambda body inside this method">λ</span>{/if}
                                        </span>
                                        {#if plugin}
                                            <span class="ml-2 rounded-sm bg-orange-bg px-2 py-0.5 font-sans text-xs font-medium text-orange">{plugin}</span>
                                        {/if}
                                    </span>
                                </button>
                            </li>
                        {/each}
                    </ul>
                </div>
                {#if rows.length > limit}
                    <p class="mt-3 text-[0.8125rem] text-faint">Only the first {limit.toLocaleString()} of {rows.length.toLocaleString()} lines are shown, search for something more specific to see the rest</p>
                {/if}
            {/if}
        {:else}
            <p class="text-muted">Nothing was sampled here</p>
        {/if}
    </section>

    {#if points.length}
        <section aria-label="Timeline" class="rounded-lg border border-line bg-panel p-5">
            <p class="mb-2 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                <span>Drag across the charts to pick a time range</span>
            </p>
            <TimelineCharts {durationMicros} onRange={(picked) => (range = picked)} {points} {range} {tickMicros} />
        </section>
    {/if}
</div>
