<script lang="ts">
    import { buildCallTree, ROOT, type SampleKind } from "@/lib/analysis/call-tree";
    import { regionLabel } from "@/lib/analysis/regions";
    import { isModded } from "@/lib/analysis/source-shares";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { findCalls, hotPath, SMALLEST_SHARE, treeRows } from "@/lib/analysis/tree-rows";
    import { formatBytes, formatNanos } from "@/lib/format";
    import { heat, HEAT_GRADIENT } from "@/lib/heat";
    import type { ParsedReport } from "@/lib/report/report";
    import type { Samples } from "@/lib/report/sections/samples";
    import { GLOBAL_HANDLE } from "@/lib/report/sections/timeline";
    import ChevronRight from "@lucide/svelte/icons/chevron-right";
    import Search from "@lucide/svelte/icons/search";
    import X from "@lucide/svelte/icons/x";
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
    let hideNative = $state(true);
    let query = $state("");

    const metadata = $derived(report.sections.metadata);
    const timeline = $derived(report.sections.timeline);
    const hasGlobal = $derived(timeline?.handles.some((handle) => handle.id === GLOBAL_HANDLE) ?? false);

    const plugins = $derived(
        samples.sources
            .map(({ name, kind }, index) => ({ name, kind, index }))
            .filter((source) => source.kind !== "internals")
            .sort((a, b) => a.name.localeCompare(b.name))
    );

    const tree = $derived(buildCallTree(samples, { kind, handle: region, fromMicros: range?.from, toMicros: range?.to, gameThreadsOnly: !everyThread && plugin === undefined, source: plugin, hideNative }));
    const needle = $derived(query.trim().toLowerCase());
    const found = $derived(needle.length > 1 ? findCalls(samples, tree, needle) : undefined);
    let open = $derived(found?.open ?? new Set(hotPath(tree, ROOT)));
    const rows = $derived(treeRows(tree, open));

    let hovered = $state<number>();
    const subtreeEnd = $derived.by(() => {
        if (hovered === undefined || !rows[hovered]) return -1;
        let end = hovered + 1;
        while (end < rows.length && rows[end].depth > rows[hovered].depth) end++;
        return end;
    });

    const step = 0.875;
    const guideColors = ["#9b5cff", "#6cb6ff", "#5ee0b0", "#f0b37a", "#ff9e5e", "#ec7cff"];
    const guides = `repeating-linear-gradient(to right, ${guideColors.map((color, i) => `color-mix(in srgb, ${color} 45%, transparent) ${i * step}rem calc(${i * step}rem + 1px), transparent calc(${i * step}rem + 1px) ${(i + 1) * step}rem`).join(", ")})`;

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
        const pretty = readable(type ? type.slice(dot + 1) : "", method);
        return { pkg: type.slice(0, dot + 1), raw: `${type}${type ? "." : ""}${method}`, ...pretty, plugin: owner(node) === owner(tree.parent[node]) ? undefined : owner(node) };
    }

    function readable(type: string, method: string) {
        const wrapper = /\$\$Lambda(?:[$./].*)?$/.exec(type);
        const body = /^lambda\$(.+)\$\d+$/.exec(method);
        let enclosing = body ? (body[1].split("$").filter(Boolean).at(-1) ?? method) : method;
        if (body && enclosing === "new") enclosing = "<init>";
        if (body && enclosing === "static") enclosing = "<clinit>";
        return {
            type: (wrapper ? type.slice(0, wrapper.index) : type).replace(/\$(?=[A-Za-z_])/g, "."),
            method: enclosing,
            lambda: wrapper ? ("wrapper" as const) : body ? ("body" as const) : undefined,
        };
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
            {#if hasGlobal}
                <label class="flex cursor-pointer items-center gap-2"><input checked={region === GLOBAL_HANDLE} class="accent-violet" onchange={(event) => (region = event.currentTarget.checked ? GLOBAL_HANDLE : undefined)} type="checkbox" />Global tick only</label>
            {/if}
            {#if region !== undefined && region !== GLOBAL_HANDLE}
                <button class="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-tint-line bg-tint-strong px-3 text-text" onclick={() => (region = undefined)} title="Show every region again" type="button">{regionLabel(timeline, region)} only<X class="size-3.5 text-muted" /></button>
            {/if}
            {#if plugins.length}
                <select aria-label={isModded(samples) ? "Mod" : "Plugin"} bind:value={plugin} class="h-9 cursor-pointer rounded-lg border border-line bg-card px-3 text-text">
                    <option value={undefined}>Everything</option>
                    {#each plugins as { name, index } (index)}
                        <option value={index}>{name}</option>
                    {/each}
                </select>
            {/if}
            <button aria-pressed={hideNative} class="h-9 cursor-pointer rounded-lg border px-3 transition-colors {hideNative ? 'border-tint-line bg-tint-strong text-text' : 'border-line bg-card text-muted hover:text-text'}" onclick={() => (hideNative = !hideNative)} title="Native, C++ and kernel frames (libc, JVM stubs) are folded into the Java method that called them" type="button">
                {hideNative ? "Native frames hidden" : "Hide native frames"}
            </button>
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
                <span class="flex items-center gap-2 text-faint">
                    <span>0.1%</span>
                    <span aria-hidden="true" class="h-1.5 w-24 rounded-full" style:background={HEAT_GRADIENT}></span>
                    <span>100%</span>
                    <span class="ml-2">Calls under 0.1% are left out</span>
                </span>
            </p>
            <div class="overflow-x-auto font-mono text-[0.8125rem] whitespace-nowrap">
                <p class="flex gap-3 border-b border-line px-2 pb-2 font-sans text-xs tracking-wide text-faint uppercase">
                    <span class="w-14 text-right">Total</span>
                    <span class="w-16"></span>
                    <span class="pl-4.5">Method</span>
                </p>
                <ul class="min-w-max pt-1">
                    {#each rows.slice(0, limit) as { node, depth, leaf }, index (node)}
                        {@const { pkg, raw, type, method, lambda, plugin } = name(node)}
                        {@const total = share(tree.totals[node])}
                        <li class={hovered !== undefined && index > hovered && index < subtreeEnd ? "bg-tint/60" : ""}>
                            <button aria-expanded={leaf ? undefined : open.has(node)} class="group flex w-full items-center gap-3 rounded-md px-2 text-left transition-colors hover:bg-tint-strong {leaf ? '' : 'cursor-pointer'}" onblur={() => (hovered = undefined)} onclick={() => !leaf && toggle(node)} onfocus={() => (hovered = index)} onmouseenter={() => (hovered = index)} onmouseleave={() => (hovered = undefined)} title="{raw}&#10;{format(tree.totals[node])} total, {format(tree.selfs[node])} self{percent(tree.selfs[node]) ? ` (${percent(tree.selfs[node])})` : ''}" type="button">
                                <span class="w-14 py-1 text-right font-medium tabular-nums" style:color={heat(total)}>{percent(tree.totals[node])}</span>
                                <span aria-hidden="true" class="h-1.5 w-16 flex-none overflow-hidden rounded-full bg-line">
                                    <span class="block h-full rounded-full" style:background={heat(total, 0.85)} style:width="{Math.max(total * 100, 1.5)}%"></span>
                                </span>
                                <span class="flex items-center self-stretch">
                                    {#if depth}
                                        <span aria-hidden="true" class="flex-none self-stretch" style:background={guides} style:background-position="{step / 2}rem 0" style:width="{depth * step}rem"></span>
                                    {/if}
                                    <ChevronRight class="mr-1 size-3.5 flex-none text-faint transition-transform group-hover:text-muted {leaf ? 'invisible' : open.has(node) ? 'rotate-90' : ''}" />
                                    <span class="py-1 {found?.matches.has(node) ? 'rounded-xs bg-violet/40' : ''}">
                                        <span class="text-faint/70">{pkg}</span>{#if type}<span class="text-text">{type}</span>{#if lambda !== "wrapper"}<span class="text-faint">.</span>{/if}{/if}{#if lambda === "wrapper"}<span class="mx-1 rounded-sm bg-magenta/15 px-1 font-sans text-xs text-magenta" title="Lambda: the generated class that runs it">λ</span>{/if}<span class="text-violet-light">{method}</span>{#if lambda === "body"}<span class="ml-1 rounded-sm bg-magenta/15 px-1 font-sans text-xs text-magenta" title="Lambda body inside this method">λ</span>{/if}
                                    </span>
                                    {#if plugin}
                                        <span class="ml-2 rounded-full bg-orange/15 px-2 font-sans text-xs text-orange">{plugin}</span>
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
