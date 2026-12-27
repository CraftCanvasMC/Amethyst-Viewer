<script lang="ts">
    import type { SampleKind } from "@/lib/analysis/call-tree";
    import { isModded, sourceShares, sourceThreads, threadGroups, threadTotals } from "@/lib/analysis/source-shares";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { formatBytes, formatNanos } from "@/lib/format";
    import type { Metadata } from "@/lib/report/sections/metadata";
    import type { Samples } from "@/lib/report/sections/samples";
    import { tick } from "svelte";
    import { SvelteSet } from "svelte/reactivity";
    import RangeNote from "../RangeNote.svelte";
    import SourceTree from "./SourceTree.svelte";

    interface Props {
        samples: Samples;
        metadata?: Metadata;
        range?: TimeRange;
        kind: SampleKind;
    }

    let { samples, metadata, range = $bindable(), kind = $bindable() }: Props = $props();

    const kinds: { id: SampleKind; label: string; of: string }[] = [
        { id: "wall", label: "Wall", of: "wall time" },
        { id: "cpu", label: "CPU", of: "cpu time" },
        { id: "allocation", label: "Allocations", of: "allocated memory" },
        { id: "lock", label: "Locks", of: "time blocked on locks" },
    ];
    const MAX_AUTHORS = 3;

    let query = $state("");
    let perTick = $state(false);
    let hideNative = $state(true);
    const openSources = new SvelteSet<number>();
    const openThreads = new SvelteSet<string>();

    const word = $derived(isModded(samples) ? "mod" : "plugin");
    const view = $derived(kinds.find(({ id }) => id === kind)!);
    const shares = $derived(sourceShares(samples, samples[view.id], range));
    const totals = $derived(threadTotals(samples, samples[view.id], range));

    const installed = $derived(
        samples.sources
            .map((source, index) => ({ ...source, index, value: shares.sources[index] }))
            .filter((source) => source.kind !== "internals" && (source.kind !== "library" || source.value > 0))
            .sort((a, b) => a.name.localeCompare(b.name))
    );
    const needle = $derived(query.trim().toLowerCase());
    const listed = $derived(needle ? installed.filter((source) => [source.name, source.version, source.description, ...source.authors].some((text) => text?.toLowerCase().includes(needle))) : installed);
    const sampled = $derived(installed.filter((source) => source.value > 0).sort((a, b) => b.value - a.value));
    const unsampled = $derived(installed.filter((source) => source.value === 0));
    const hottest = $derived(sampled[0]?.value ?? 0);

    const stats = $derived([
        { value: String(installed.filter((source) => source.kind !== "library").length), label: `${word}s installed` },
        { value: String(sampled.length), label: `showed up in this profile` },
        { value: percent(shares.spent), label: `of the ${view.of} goes through ${word}s` },
    ]);

    function percent(value: number) {
        const share = shares.total > 0 ? value / shares.total : 0;
        return share > 0 && share < 0.001 ? "<0.1%" : `${(share * 100).toFixed(1)}%`;
    }

    const ticks = $derived.by(() => {
        const micros = range ? range.to - range.from : (metadata?.durationMicros ?? 0);
        return Math.max(1, Math.round(micros / ((metadata?.tickIntervalNs ?? 50_000_000) / 1000)));
    });

    function amount(value: number, of: number) {
        if (perTick) return `${format(value / ticks)} per tick`;
        return of > 0 ? `${((value / of) * 100).toFixed(1)}%` : "";
    }

    function format(value: number) {
        return view.id === "allocation" ? formatBytes(value) : formatNanos(value);
    }

    function version(value?: string) {
        return value && /^\d/.test(value) ? `v${value}` : value;
    }

    function toggleSource(index: number) {
        if (!openSources.delete(index)) openSources.add(index);
    }

    function toggleThread(key: string) {
        if (!openThreads.delete(key)) openThreads.add(key);
    }

    function threadName(thread: number) {
        return samples.threads[thread]?.name ?? `Thread ${thread}`;
    }

    async function jumpTo(index: number) {
        if (!openSources.has(index)) toggleSource(index);
        await tick();
        document.getElementById(`source-${index}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
</script>

<div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <h2 class="text-xl font-semibold tracking-tight text-text capitalize">{word}s</h2>
        {#if installed.length && kinds.some(({ id }) => samples[id].enabled)}
            <div aria-label="Samples to show" class="flex rounded-md border border-line bg-panel p-0.5 text-[0.8125rem]" role="group">
                {#each kinds.filter(({ id }) => samples[id].enabled) as { id, label } (id)}
                    <button aria-pressed={id === kind} class="cursor-pointer rounded-sm px-3 py-1 font-medium transition-colors {id === kind ? 'bg-violet text-ground' : 'text-muted hover:text-text'}" onclick={() => (kind = id)} type="button">{label}</button>
                {/each}
            </div>
        {/if}
    </div>

    {#if installed.length}
        <dl class="flex flex-wrap gap-2">
            {#each stats as stat (stat.label)}
                <div class="flex min-w-44 flex-1 flex-col-reverse gap-1 rounded-lg border border-line bg-panel px-4 py-3.5">
                    <dt class="text-xs text-muted">{stat.label}</dt>
                    <dd class="text-xl font-semibold tracking-tight text-violet-light tabular-nums">{stat.value}</dd>
                </div>
            {/each}
        </dl>

        <RangeNote bind:range text="Time and shares here only count" />

        <section aria-label="Installed {word}s" class="rounded-lg border border-line bg-panel p-5">
            <div class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
                <h3 class="text-base font-semibold tracking-tight text-text capitalize">{word}s <span class="font-normal text-faint tabular-nums">({listed.length})</span></h3>
                <label class="ml-auto flex w-full max-w-md items-center gap-2.5 rounded-md border border-line bg-card px-3 transition-colors focus-within:border-violet sm:w-auto sm:min-w-80">
                    <span aria-hidden="true" class="icon-[mingcute--search-2-fill] size-4 flex-none text-faint"></span>
                    <input aria-label="Search {word}s" bind:value={query} class="h-9 w-full bg-transparent text-text placeholder:text-faint focus-visible:outline-none" placeholder="Search names, authors and descriptions" spellcheck="false" type="search" />
                </label>
                {#if needle}
                    <span class="text-xs text-muted tabular-nums">{listed.length} of {installed.length} match</span>
                {/if}
            </div>

            {#if listed.length}
                <ul class="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {#each listed as source (source.index)}
                        {@const extra = source.authors.length - MAX_AUTHORS}
                        <li>
                            <button class="flex h-full w-full flex-col gap-1.5 rounded-md bg-card px-3.5 py-3 text-left transition-colors {source.value ? 'cursor-pointer hover:bg-tint' : 'cursor-default opacity-75'}" disabled={!source.value} onclick={() => jumpTo(source.index)} title={source.value ? `Show ${source.name}'s breakdown` : `${source.name} didn't show up in this profile`} type="button">
                                <span class="flex flex-wrap items-baseline gap-x-2">
                                    <span class="font-semibold text-text">{source.name}</span>
                                    {#if source.version}<span class="font-mono text-xs text-faint">{version(source.version)}</span>{/if}
                                    {#if source.kind === "library"}<span class="rounded-sm bg-sky-bg px-1.5 py-0.5 text-xs font-medium text-sky">library</span>{/if}
                                    <span class="ml-auto text-xs tabular-nums {source.value ? 'font-medium text-muted' : 'text-faint'}">{source.value ? percent(source.value) : "not sampled"}</span>
                                </span>
                                {#if source.authors.length}
                                    <span class="text-xs text-muted" title={extra > 0 ? source.authors.join(", ") : undefined}>
                                        <span class="text-faint">by</span>
                                        {source.authors.slice(0, MAX_AUTHORS).join(", ")}{#if extra > 0}<span class="text-faint"> +{extra} more</span>{/if}
                                    </span>
                                {/if}
                                {#if source.description}
                                    <span class="line-clamp-2 text-xs text-faint">{source.description}</span>
                                {/if}
                                {#if source.value}
                                    <span aria-hidden="true" class="mt-auto block h-1.5 w-full overflow-hidden rounded-xs bg-panel">
                                        <span class="block h-full rounded-xs bg-violet" style:width="{hottest ? (source.value / hottest) * 100 : 0}%"></span>
                                    </span>
                                {/if}
                            </button>
                        </li>
                    {/each}
                </ul>
            {:else}
                <p class="text-muted">Nothing matches "{query.trim()}"</p>
            {/if}
        </section>

        <section aria-label="Breakdown by {word}" class="flex flex-col gap-3">
            <div class="flex flex-col gap-1">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <h3 class="text-base font-semibold tracking-tight text-text">Breakdown by {word}</h3>
                    <div class="flex flex-wrap items-center gap-2">
                        <button aria-pressed={hideNative} class="h-8 cursor-pointer rounded-md px-3 text-xs font-medium transition-colors {hideNative ? 'bg-tint-strong text-violet-light' : 'bg-panel text-muted hover:bg-card hover:text-text'}" onclick={() => (hideNative = !hideNative)} title="Native, C++ and kernel frames (libc, JVM stubs) are folded into the Java method that called them" type="button">
                            {hideNative ? "Native frames hidden" : "Hide native frames"}
                        </button>
                        <button aria-pressed={perTick} class="h-8 cursor-pointer rounded-md px-3 text-xs font-medium transition-colors {perTick ? 'bg-tint-strong text-violet-light' : 'bg-panel text-muted hover:bg-card hover:text-text'}" onclick={() => (perTick = !perTick)} title="Show each call's cost per tick over {ticks.toLocaleString()} ticks, instead of its share of the thread" type="button">
                            {kind === "allocation" ? "Bytes per tick" : "ms per tick"}
                        </button>
                    </div>
                </div>
                <p class="text-[0.8125rem] text-muted">A filtered view of the whole profile, broken down by {word} and thread.</p>
            </div>

            {#each sampled as source (source.index)}
                {@const opened = openSources.has(source.index)}
                <div class="scroll-mt-24 overflow-hidden rounded-lg border border-line bg-panel" id="source-{source.index}">
                    <button aria-expanded={opened} class="group flex w-full cursor-pointer flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-card" onclick={() => toggleSource(source.index)} type="button">
                        <span class="flex w-full items-baseline gap-x-3">
                            <span aria-hidden="true" class="icon-[mingcute--right-fill] size-4 flex-none self-center text-faint transition-transform group-hover:text-muted {opened ? 'rotate-90' : ''}"></span>
                            <span class="min-w-0 truncate font-semibold text-text"
                                >{source.name}
                                {#if source.version}<span class="font-mono text-xs font-normal text-faint">({version(source.version)})</span>{/if}</span
                            >
                            <span class="ml-auto flex-none text-[0.8125rem] text-muted tabular-nums">{perTick ? amount(source.value, shares.total) : percent(source.value)} · {format(source.value)}</span>
                        </span>
                        <span aria-hidden="true" class="ml-7 block h-1.5 overflow-hidden rounded-xs bg-card">
                            <span class="block h-full rounded-xs bg-violet" style:width="{hottest ? (source.value / hottest) * 100 : 0}%"></span>
                        </span>
                    </button>

                    {#if opened}
                        {@const groups = threadGroups(samples, sourceThreads(samples, samples[view.id], source.index, range))}
                        <ul class="flex flex-col gap-1 border-t border-line px-3 py-3">
                            {#each groups as group (group.name)}
                                {@const many = group.threads.length > 1}
                                {@const key = `${source.index}:pool:${group.name}`}
                                {@const groupOpen = openThreads.has(key)}
                                {@const groupTotal = group.threads.reduce((sum, { thread }) => sum + totals[thread], 0)}
                                <li>
                                    {@render threadRow(many ? group.name : threadName(group.threads[0].thread), group.value, groupTotal, groupOpen, () => toggleThread(key), many ? group.threads.length : undefined, group.game)}
                                    {#if groupOpen}
                                        <div class="flex flex-col gap-1 py-1 pl-6">
                                            <div class="overflow-x-auto">
                                                <SourceTree {format} {hideNative} {kind} {perTick} {range} {samples} {ticks} source={source.index} of={groupTotal} threads={group.threads.map(({ thread }) => thread)} />
                                            </div>
                                            {#if many}
                                                <p class="mt-2 px-2 text-xs font-medium tracking-wider text-faint uppercase">Each thread</p>
                                                <ul class="flex flex-col gap-1 border-l border-line pl-2">
                                                    {#each group.threads as { thread, value } (thread)}
                                                        {@const threadKey = `${source.index}:${thread}`}
                                                        {@const threadOpen = openThreads.has(threadKey)}
                                                        <li>
                                                            {@render threadRow(threadName(thread), value, totals[thread], threadOpen, () => toggleThread(threadKey))}
                                                            {#if threadOpen}
                                                                <div class="overflow-x-auto py-1 pl-6">
                                                                    <SourceTree {format} {hideNative} {kind} {perTick} {range} {samples} {ticks} of={totals[thread]} source={source.index} threads={[thread]} />
                                                                </div>
                                                            {/if}
                                                        </li>
                                                    {/each}
                                                </ul>
                                            {/if}
                                        </div>
                                    {/if}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                </div>
            {:else}
                <p class="rounded-lg border border-line bg-panel p-5 text-muted">None of the {word}s showed up in this profile{range ? " during this time range" : ""}</p>
            {/each}

            {#if unsampled.length}
                <div class="rounded-lg border border-line bg-panel p-5">
                    <h4 class="font-semibold text-text">Other</h4>
                    <p class="mt-1 text-[0.8125rem] text-muted">These {word}s are installed, but didn't show up in this profile{range ? " during this time range" : ""}.</p>
                    <ul class="mt-3 flex flex-wrap gap-1.5">
                        {#each unsampled as source (source.index)}
                            <li class="rounded-sm bg-card px-2.5 py-1 text-[0.8125rem] text-text">
                                {source.name}
                                {#if source.version}<span class="font-mono text-xs text-faint">({version(source.version)})</span>{/if}
                            </li>
                        {/each}
                    </ul>
                </div>
            {/if}
        </section>
    {:else}
        <p class="rounded-lg border border-line bg-panel p-5 text-muted">This report doesn't list any {word}s</p>
    {/if}
</div>

{#snippet threadRow(name: string, value: number, of: number, expanded: boolean, onclick: () => void, count?: number, game?: boolean)}
    <button aria-expanded={expanded} class="group flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-card" {onclick} type="button">
        <span aria-hidden="true" class="icon-[mingcute--right-fill] size-4 flex-none text-faint transition-transform group-hover:text-muted {expanded ? 'rotate-90' : ''}"></span>
        <span class="min-w-0 truncate text-text">{name}</span>
        {#if count}<span class="flex-none rounded-sm bg-raised px-1.5 py-0.5 text-xs text-muted tabular-nums" title="{count} threads with this name, merged">×{count}</span>{/if}
        {#if game}<span class="flex-none rounded-sm bg-mint-bg px-1.5 py-0.5 text-xs font-medium text-mint">game</span>{/if}
        <span class="ml-auto flex-none text-[0.8125rem] text-muted tabular-nums" title="{format(value)} of this thread's {format(of)}">{perTick ? amount(value, of) : of ? `${amount(value, of)} of thread` : ""} · {format(value)}</span>
        <span aria-hidden="true" class="h-1.5 w-20 flex-none overflow-hidden rounded-xs bg-card">
            <span class="block h-full rounded-xs bg-magenta" style:width="{of ? (value / of) * 100 : 0}%"></span>
        </span>
    </button>
{/snippet}
