<script lang="ts">
    import { buildCallTree, ROOT, type SampleKind } from "@/lib/analysis/call-tree";
    import { regionLabel, regionStats } from "@/lib/analysis/regions";
    import { isModded } from "@/lib/analysis/source-shares";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { findCalls, hotPath, SMALLEST_SHARE, treeRows } from "@/lib/analysis/tree-rows";
    import { formatBytes, formatNanos } from "@/lib/format";
    import type { ParsedReport } from "@/lib/report/report";
    import type { Samples } from "@/lib/report/sections/samples";
    import ChevronRight from "@lucide/svelte/icons/chevron-right";
    import Search from "@lucide/svelte/icons/search";
    import RangeNote from "../RangeNote.svelte";

    interface Props {
        report: ParsedReport;
        samples: Samples;
        range?: TimeRange;
        region?: number;
        plugin?: number;
        kind: SampleKind;
    }

    let { report, samples, range = $bindable(), region = $bindable(), plugin = $bindable(), kind = $bindable() }: Props = $props();

    const kinds: { id: SampleKind; label: string }[] = [
        { id: "wall", label: "Wall" },
        { id: "cpu", label: "CPU" },
        { id: "allocation", label: "Allocations" },
        { id: "lock", label: "Locks" },
    ];
    const limit = 1000;

    let everyThread = $state(false);
    let query = $state("");

    const metadata = $derived(report.sections.metadata);
    const timeline = $derived(report.sections.timeline);
    const regions = $derived(timeline ? regionStats(timeline, (metadata?.tickIntervalNs ?? 50_000_000) / 1000) : []);

    const plugins = $derived(
        samples.sources
            .map(({ name, kind }, index) => ({ name, kind, index }))
            .filter((source) => source.kind !== "internals")
            .sort((a, b) => a.name.localeCompare(b.name))
    );

    const tree = $derived(buildCallTree(samples, { kind, handle: region, fromMicros: range?.from, toMicros: range?.to, gameThreadsOnly: !everyThread && plugin === undefined, source: plugin }));
    const needle = $derived(query.trim().toLowerCase());
    const found = $derived(needle.length > 1 ? findCalls(samples, tree, needle) : undefined);
    let open = $derived(found?.open ?? new Set(hotPath(tree, ROOT)));
    const rows = $derived(treeRows(tree, open));

    function toggle(node: number) {
        open = new Set(open.has(node) ? [...open].filter((other) => other !== node) : [...open, ...hotPath(tree, node)]);
    }

    function format(value: number) {
        return kind === "allocation" ? formatBytes(value) : formatNanos(value);
    }

    function percent(value: number) {
        const share = tree.total > 0 ? value / tree.total : 0;
        return share >= SMALLEST_SHARE ? `${(share * 100).toFixed(1)}%` : "";
    }

    function owner(node: number) {
        const source = samples.sources[samples.frames.source[tree.frame[node]]];
        return source?.kind === "internals" ? undefined : source?.name;
    }

    function name(node: number) {
        const { frames, strings } = samples;
        const frame = tree.frame[node];
        const type = strings[frames.className[frame]] ?? "";
        const method = strings[frames.methodName[frame]] ?? "unknown";
        const nested = type.indexOf("$");
        const dot = type.includes(".so") ? -1 : type.lastIndexOf(".", nested < 0 ? type.length : nested);
        return { pkg: type.slice(0, dot + 1), method: type ? `${type.slice(dot + 1)}.${method}` : method, plugin: owner(node) === owner(tree.parent[node]) ? undefined : owner(node) };
    }
</script>

<div class="flex flex-col gap-8">
    <div class="-mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <h2 class="pl-1 text-2xl font-semibold tracking-tight">Call tree</h2>
        <div aria-label="Samples to show" class="flex rounded-lg border border-line bg-card p-0.5 text-[0.8125rem]" role="group">
            {#each kinds.filter(({ id }) => samples[id].enabled) as { id, label } (id)}
                <button aria-pressed={id === kind} class="cursor-pointer rounded-md px-3 py-1 transition-colors {id === kind ? 'bg-tint-strong text-text' : 'text-muted hover:text-text'}" onclick={() => (kind = id)} type="button">{label}</button>
            {/each}
        </div>
    </div>

    <RangeNote bind:range text="The tree only counts" />

    <section aria-label="Call tree" class="rounded-2xl border border-line bg-panel/70 p-6">
        <div class="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-[0.8125rem] text-muted">
            <label class="flex min-w-60 flex-1 items-center gap-2.5 rounded-lg border border-line bg-card px-3 transition-colors focus-within:border-tint-line">
                <Search class="size-4 flex-none text-faint" />
                <input aria-label="Search the call tree" bind:value={query} class="h-9 w-full bg-transparent text-text placeholder:text-faint focus-visible:outline-none" placeholder="Search classes and methods" type="search" />
            </label>
            {#if regions.length}
                <select aria-label="Region" bind:value={region} class="h-9 cursor-pointer rounded-lg border border-line bg-card px-3 text-text">
                    <option value={undefined}>All regions</option>
                    {#each regions as { handle } (handle)}
                        <option value={handle}>{regionLabel(timeline, handle)}</option>
                    {/each}
                </select>
            {/if}
            {#if plugins.length}
                <select aria-label={isModded(samples) ? "Mod" : "Plugin"} bind:value={plugin} class="h-9 cursor-pointer rounded-lg border border-line bg-card px-3 text-text">
                    <option value={undefined}>Everything</option>
                    {#each plugins as { name, index } (index)}
                        <option value={index}>{name}</option>
                    {/each}
                </select>
            {/if}
            {#if metadata?.settings.sampling?.everything && region === undefined && plugin === undefined && kind !== "wall"}
                <label class="flex cursor-pointer items-center gap-2"><input bind:checked={everyThread} class="accent-violet" type="checkbox" />Include other threads</label>
            {/if}
        </div>

        {#if rows.length}
            <p class="mb-3 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                {#if found}
                    <span>{found.matches.size.toLocaleString()} {found.matches.size === 1 ? "match" : "matches"}, {percent(found.value) || "0%"} of {format(tree.total)}</span>
                {:else}
                    <span>{format(tree.total)} from {tree.samples.toLocaleString()} samples</span>
                {/if}
                <span class="text-faint">Calls under 0.1% are left out</span>
            </p>
            <div class="overflow-x-auto font-mono text-[0.8125rem] whitespace-nowrap">
                <p class="flex gap-3 border-b border-line px-2 pb-2 font-sans text-muted">
                    <span class="w-12 text-right">Total</span>
                    <span class="w-12 text-right">Self</span>
                    <span class="pl-4.5">Method</span>
                </p>
                <ul class="min-w-max pt-1">
                    {#each rows.slice(0, limit) as { node, depth, leaf } (node)}
                        {@const { pkg, method, plugin } = name(node)}
                        <li>
                            <button aria-expanded={leaf ? undefined : open.has(node)} class="flex w-full items-center gap-3 rounded-md px-2 py-1 text-left hover:bg-card {leaf ? '' : 'cursor-pointer'}" onclick={() => !leaf && toggle(node)} title="{pkg}{method}&#10;{format(tree.totals[node])} total, {format(tree.selfs[node])} self" type="button">
                                <span class="w-12 text-right text-violet-light">{percent(tree.totals[node])}</span>
                                <span class="w-12 text-right text-faint">{percent(tree.selfs[node])}</span>
                                <span class="flex items-center" style:padding-left="{depth * 0.875}rem">
                                    <ChevronRight class="mr-1 size-3.5 text-faint transition-transform {leaf ? 'invisible' : open.has(node) ? 'rotate-90' : ''}" />
                                    <span class="text-faint">{pkg}</span><span class={found?.matches.has(node) ? "rounded-xs bg-violet/40" : ""}>{method}</span>
                                    {#if plugin}
                                        <span class="ml-2 rounded-xs bg-orange/15 px-1.5 font-sans text-xs text-orange">{plugin}</span>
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
        {:else}
            <p class="text-muted">Nothing was sampled here</p>
        {/if}
    </section>
</div>
