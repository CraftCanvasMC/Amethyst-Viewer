<script lang="ts">
    import { threadPools, threadUse, type ThreadPool, type ThreadUse } from "@/lib/analysis/threads";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { formatBytes, formatNanos } from "@/lib/format";
    import type { ParsedReport } from "@/lib/report/report";
    import type { Samples } from "@/lib/report/sections/samples";
    import type { SampleKind } from "@/lib/analysis/call-tree";
    import CallTreeTab from "../call-tree/CallTreeTab.svelte";
    import RangeNote from "../RangeNote.svelte";

    interface Props {
        report: ParsedReport;
        samples: Samples;
        range?: TimeRange;
    }

    let { report, samples, range = $bindable() }: Props = $props();

    let open = $state<string>();
    let openTick = $state<string>();
    let picked = $state<{ pool: string; thread?: number }>();
    let kind = $state<SampleKind>("cpu");

    const metadata = $derived(report.sections.metadata);
    const length = $derived((range ? range.to - range.from : (metadata?.durationMicros ?? 0)) * 1000);
    const threads = $derived(threadUse(samples, range));
    const pools = $derived(threadPools(threads));
    const tickGroups = $derived(
        threadPools(threads.filter((thread) => thread.game))
            .map((pool) => ({ ...pool, threads: pool.threads.toSorted((a, b) => b.ticks + b.tasks - a.ticks - a.tasks), ticks: sum(pool.threads, (thread) => thread.ticks), tasks: sum(pool.threads, (thread) => thread.tasks) }))
            .sort((a, b) => b.ticks + b.tasks - a.ticks - a.tasks)
    );

    const isGame = (pool: ThreadPool) => pool.threads.some((thread) => thread.game);
    const selected = $derived.by(() => {
        const pool = pools.find((pool) => pool.name === picked?.pool && !isGame(pool));
        if (!pool) return undefined;
        const thread = pool.threads.find((thread) => thread.index === picked?.thread);
        return { pool, thread, threads: thread ? [thread.index] : pool.threads.map((thread) => thread.index) };
    });

    function pick(pool: ThreadPool, thread?: ThreadUse) {
        picked = picked?.pool === pool.name && picked.thread === thread?.index ? undefined : { pool: pool.name, thread: thread?.index };
    }

    const seconds = $derived(length / 1e9);
    const allocated = $derived(sum(threads, (thread) => thread.allocated));
    const blocked = $derived(pools.filter((pool) => pool.blocked > 0).sort((a, b) => b.blocked - a.blocked));

    const stats = $derived(
        [
            { value: seconds > 0 ? `${formatBytes(allocated / seconds)}/s` : "–", label: "Allocated across all threads", tone: "text-sky", hidden: !samples.allocation.enabled },
            { value: blocked.length ? formatNanos(sum(blocked, (pool) => pool.blocked)) : "–", label: blocked.length ? `Waiting on locks, most in ${blocked[0].name}` : "Waiting on locks", tone: "text-amber", hidden: !samples.lock.enabled },
        ].filter((stat) => !stat.hidden)
    );

    function sum<T>(items: T[], value: (item: T) => number) {
        return items.reduce((total, item) => total + value(item), 0);
    }

    function percent(ns: number) {
        const share = length > 0 ? ns / length : 0;
        return share > 0 && share < 0.001 ? "<0.1%" : `${(share * 100).toFixed(1)}%`;
    }
</script>

<div class="flex flex-col gap-6">
    <h2 class="text-xl font-semibold tracking-tight text-text">Threads</h2>

    {#if threads.length}
        {#if stats.length}
            <dl class="flex flex-wrap gap-2">
                {#each stats as stat (stat.label)}
                    <div class="flex min-w-44 flex-1 flex-col-reverse justify-end gap-1 rounded-lg border border-line bg-panel px-4 py-3.5">
                        <dt class="truncate text-xs text-muted" title={stat.label}>{stat.label}</dt>
                        <dd class="truncate text-xl font-semibold tracking-tight tabular-nums {stat.tone}">{stat.value}</dd>
                    </div>
                {/each}
            </dl>
        {/if}

        <RangeNote bind:range text="Everything here only counts" />

        {#if tickGroups.length}
            <section aria-label="Tick threads" class="rounded-lg border border-line bg-panel p-5">
                <h3 class="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-muted">
                    <span class="flex items-center gap-2"><span class="size-2.5 rounded-xs bg-violet"></span>Ticking</span>
                    <span class="flex items-center gap-2"><span class="size-2.5 rounded-xs bg-sky"></span>Running tasks</span>
                    <span class="text-faint">{metadata?.mode === "all" ? "The rest is idle" : "Only counts what was profiled, the rest isn't always idle"}</span>
                </h3>
                <ul class="-mr-2 flex max-h-112 flex-col gap-3 overflow-y-auto pr-2">
                    {#each tickGroups as group (group.name)}
                        {@const many = group.threads.length > 1}
                        {@const expanded = openTick === group.name}
                        <li class="flex flex-col gap-3">
                            {@render bar(many ? group.name : group.threads[0].name, group.ticks, group.tasks, many ? group.threads.length : undefined, many ? expanded : undefined, () => (openTick = expanded ? undefined : group.name))}
                            {#if many && expanded}
                                <ul class="ml-2 flex flex-col gap-3 border-l border-line pl-4">
                                    {#each group.threads as thread (thread.index)}
                                        <li>{@render bar(thread.name, thread.ticks, thread.tasks)}</li>
                                    {/each}
                                </ul>
                            {/if}
                        </li>
                    {/each}
                </ul>
            </section>
        {/if}

        <section aria-label="All threads" class="rounded-lg border border-line bg-panel p-5">
            <h3 class="mb-4 flex flex-wrap justify-between gap-x-4 text-xs font-medium tracking-wider text-faint uppercase">
                <span>{metadata?.settings.sampling?.everything ? "Every thread" : "Only tick threads were recorded"}</span>
                <span class="font-normal tracking-normal text-faint normal-case">Click a thread or group to see its call tree, 100% cpu is one full core</span>
            </h3>
            <div class="overflow-x-auto">
                <table class="w-full whitespace-nowrap">
                    <thead class="text-xs font-medium tracking-wider text-faint uppercase">
                        <tr>
                            <th class="pb-2.5 text-left font-medium">Thread</th>
                            <th class="pb-2.5 pl-4 text-right font-medium" colspan="2">CPU</th>
                            <th class="pb-2.5 pl-4 text-right font-medium">Allocated</th>
                            <th class="pb-2.5 pl-4 text-right font-medium">Blocked on locks</th>
                        </tr>
                    </thead>
                    <tbody class="tabular-nums">
                        {#each pools as pool (pool.name)}
                            {@const game = isGame(pool)}
                            {@const active = selected?.pool === pool && !selected.thread}
                            <tr class="border-t border-line transition-colors hover:bg-card {active ? 'bg-tint' : ''}">
                                <td class="py-1.5 pl-1">
                                    <span class="flex items-center gap-1">
                                        {#if pool.threads.length > 1}
                                            <button aria-expanded={open === pool.name} aria-label="Show each {pool.name} thread" class="flex size-5 flex-none cursor-pointer items-center justify-center rounded-sm text-faint hover:bg-raised hover:text-text" onclick={() => (open = open === pool.name ? undefined : pool.name)} type="button">
                                                <span aria-hidden="true" class="icon-[mingcute--right-fill] size-4 transition-transform {open === pool.name ? 'rotate-90' : ''}"></span>
                                            </button>
                                        {:else}
                                            <span class="w-5 flex-none"></span>
                                        {/if}
                                        {#if game}
                                            <span class="text-muted" title="Game threads are in the Call tree tab"
                                                >{pool.name}{#if pool.threads.length > 1}{@render count(pool.threads.length)}{/if}<span class="ml-2 rounded-sm bg-tint px-1.5 py-0.5 text-xs font-medium text-violet-light">game</span></span
                                            >
                                        {:else}
                                            <button aria-pressed={active} class="cursor-pointer rounded-sm text-left font-medium {active ? 'text-violet-light' : 'text-text hover:text-violet-light'}" onclick={() => pick(pool)} title="Show the call tree for {pool.name}" type="button"
                                                >{pool.threads.length > 1 ? pool.name : pool.threads[0].name}{#if pool.threads.length > 1}{@render count(pool.threads.length)}{/if}</button
                                            >
                                        {/if}
                                    </span>
                                </td>
                                {@render use(pool)}
                            </tr>
                            {#if open === pool.name}
                                {#each pool.threads as thread (thread.index)}
                                    {@const activeThread = selected?.thread === thread}
                                    <tr class="text-[0.8125rem] text-muted transition-colors hover:bg-card {activeThread ? 'bg-tint' : ''}">
                                        <td class="py-1 pl-7">
                                            {#if game}
                                                {thread.name}
                                            {:else}
                                                <button aria-pressed={activeThread} class="cursor-pointer text-left {activeThread ? 'text-violet-light' : 'hover:text-violet-light'}" onclick={() => pick(pool, thread)} title="Show the call tree for {thread.name}" type="button">{thread.name}</button>
                                            {/if}
                                        </td>
                                        {@render use(thread)}
                                    </tr>
                                    {#if activeThread}{@render tree()}{/if}
                                {/each}
                            {/if}
                            {#if active}{@render tree()}{/if}
                        {/each}
                    </tbody>
                </table>
            </div>
        </section>
    {:else}
        <p class="rounded-lg border border-line bg-panel p-5 text-muted">No threads were sampled</p>
    {/if}
</div>

{#snippet tree()}
    {#if selected}
        <tr>
            <td class="pt-2 pb-5 whitespace-normal" colspan="5">
                <div class="contain-inline-size">
                    <p class="mb-3 pl-1 text-[0.8125rem] text-muted">
                        Call tree for <span class="text-text">{selected.thread?.name ?? selected.pool.name}</span>{#if !selected.thread && selected.pool.threads.length > 1}<span class="ml-1 text-faint">({selected.pool.threads.length} threads merged)</span>{/if}
                    </p>
                    {#key selected.threads.join()}
                        <CallTreeTab bind:kind bind:range embedded {report} {samples} threads={selected.threads} />
                    {/key}
                </div>
            </td>
        </tr>
    {/if}
{/snippet}

{#snippet use(row: ThreadPool | ThreadUse)}
    <td class="pl-4 text-right">{row.cpu ? percent(row.cpu) : "–"}</td>
    <td class="pl-4 text-right text-muted">{row.cpu ? formatNanos(row.cpu) : ""}</td>
    <td class="pl-4 text-right">{row.allocated ? formatBytes(row.allocated) : "–"}</td>
    <td class="pl-4 text-right">{row.blocked ? formatNanos(row.blocked) : "–"}</td>
{/snippet}

{#snippet count(value: number)}
    <span class="ml-1.5 rounded-sm bg-mint-bg px-1.5 py-0.5 text-xs font-medium text-mint tabular-nums">{value}</span>
{/snippet}

{#snippet bar(name: string, ticks: number, tasks: number, threadCount?: number, expanded?: boolean, toggle?: () => void)}
    <div class="flex flex-col gap-1.5">
        <p class="flex flex-wrap items-center justify-between gap-x-4 text-[0.8125rem]">
            {#if toggle && expanded !== undefined}
                <button aria-expanded={expanded} class="flex cursor-pointer items-center gap-1 text-left font-medium text-text hover:text-violet-light" onclick={toggle} type="button">
                    <span aria-hidden="true" class="icon-[mingcute--right-fill] size-4 text-faint transition-transform {expanded ? 'rotate-90' : ''}"></span>{name}{#if threadCount}{@render count(threadCount)}{/if}
                </button>
            {:else}
                <span class="font-medium text-text">{name}</span>
            {/if}
            <span class="text-muted tabular-nums">{percent(ticks + tasks)} · {formatNanos(ticks + tasks)}</span>
        </p>
        <div class="flex h-1.5 overflow-hidden rounded-xs bg-card">
            <div class="bg-violet" style:width="{(ticks / (length * (threadCount ?? 1))) * 100}%"></div>
            <div class="bg-sky" style:width="{(tasks / (length * (threadCount ?? 1))) * 100}%"></div>
        </div>
    </div>
{/snippet}
