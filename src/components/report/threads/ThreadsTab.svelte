<script lang="ts">
    import { threadPools, threadUse, type ThreadPool, type ThreadUse } from "@/lib/analysis/threads";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { formatBytes, formatNanos } from "@/lib/format";
    import type { ParsedReport } from "@/lib/report/report";
    import type { Samples } from "@/lib/report/sections/samples";
    import ChevronRight from "@lucide/svelte/icons/chevron-right";
    import RangeNote from "../RangeNote.svelte";

    interface Props {
        report: ParsedReport;
        samples: Samples;
        range?: TimeRange;
    }

    let { report, samples, range = $bindable() }: Props = $props();

    let open = $state<string>();

    const metadata = $derived(report.sections.metadata);
    const length = $derived((range ? range.to - range.from : (metadata?.durationMicros ?? 0)) * 1000);
    const threads = $derived(threadUse(samples, range));
    const pools = $derived(threadPools(threads));
    const tickThreads = $derived(threads.filter((thread) => thread.game).sort((a, b) => b.ticks + b.tasks - a.ticks - a.tasks));

    const stats = $derived([
        { value: String(threads.length), label: "threads" },
        { value: (length > 0 ? threads.reduce((total, thread) => total + thread.cpu, 0) / length : 0).toFixed(1), label: "cores busy on average" },
        { value: percent(threads[0]?.cpu ?? 0), label: `of a core on ${threads[0]?.name}` },
    ]);

    function percent(ns: number) {
        const share = length > 0 ? ns / length : 0;
        return share > 0 && share < 0.001 ? "<0.1%" : `${(share * 100).toFixed(1)}%`;
    }
</script>

<div class="flex flex-col gap-8">
    <h2 class="-mb-4 pl-1 text-2xl font-semibold tracking-tight">Threads</h2>

    {#if threads.length}
        <dl class="flex flex-wrap gap-px overflow-hidden rounded-xl border border-line bg-line">
            {#each stats as stat (stat.label)}
                <div class="flex min-w-40 flex-1 flex-col-reverse justify-end gap-1 bg-panel px-4 py-3.5">
                    <dt class="text-muted">{stat.label}</dt>
                    <dd class="text-xl font-semibold tracking-tight text-violet-light">{stat.value}</dd>
                </div>
            {/each}
        </dl>

        <RangeNote bind:range text="Everything here only counts" />

        {#if tickThreads.length}
            <section aria-label="Tick threads" class="rounded-2xl border border-line bg-panel/70 p-6">
                <h3 class="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-muted">
                    <span class="flex items-center gap-2"><span class="size-2.5 rounded-[3px] bg-violet"></span>Ticking</span>
                    <span class="flex items-center gap-2"><span class="size-2.5 rounded-[3px] bg-sky"></span>Running tasks</span>
                    <span class="text-faint">{metadata?.mode === "all" ? "The rest is idle" : "Only counts what was profiled, the rest isn't always idle"}</span>
                </h3>
                <ul class="-mr-2 flex max-h-112 flex-col gap-4 overflow-y-auto pr-2">
                    {#each tickThreads as thread, i (i)}
                        <li class="flex flex-col gap-1.5">
                            <p class="flex flex-wrap justify-between gap-x-4">
                                <span class="text-text">{thread.name}</span>
                                <span class="text-muted">{percent(thread.ticks + thread.tasks)} · {formatNanos(thread.ticks + thread.tasks)}</span>
                            </p>
                            <div class="flex h-2 overflow-hidden rounded-full bg-line">
                                <div class="bg-violet" style:width="{(thread.ticks / length) * 100}%"></div>
                                <div class="bg-sky" style:width="{(thread.tasks / length) * 100}%"></div>
                            </div>
                        </li>
                    {/each}
                </ul>
            </section>
        {/if}

        <section aria-label="All threads" class="rounded-2xl border border-line bg-panel/70 p-6">
            <h3 class="mb-4 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                <span>{metadata?.settings.sampling?.everything ? "Every thread" : "Only tick threads were recorded"}</span>
                <span class="text-faint">100% cpu is one full core</span>
            </h3>
            <div class="max-h-160 overflow-auto">
                <table class="w-full whitespace-nowrap">
                    <thead class="sticky top-0 bg-panel text-[0.8125rem] text-muted">
                        <tr>
                            <th class="pb-2 text-left font-normal">Thread</th>
                            <th class="pb-2 pl-4 text-right font-normal" colspan="2">CPU</th>
                            <th class="pb-2 pl-4 text-right font-normal">Allocated</th>
                            <th class="pb-2 pl-4 text-right font-normal">Blocked on locks</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each pools as pool (pool.name)}
                            <tr class="border-t border-line">
                                <td class="py-2">
                                    {#if pool.threads.length > 1}
                                        <button aria-expanded={open === pool.name} class="flex cursor-pointer items-center gap-1 hover:text-violet-light" onclick={() => (open = open === pool.name ? undefined : pool.name)} type="button">
                                            <ChevronRight class="size-3.5 text-faint transition-transform {open === pool.name ? 'rotate-90' : ''}" />
                                            {pool.name} <span class="text-faint">×{pool.threads.length}</span>
                                        </button>
                                    {:else}
                                        <span class="pl-4.5">{pool.threads[0].name}</span>
                                    {/if}
                                </td>
                                {@render use(pool)}
                            </tr>
                            {#if open === pool.name}
                                {#each pool.threads as thread, i (i)}
                                    <tr class="text-[0.8125rem] text-muted">
                                        <td class="py-1 pl-4.5">{thread.name}</td>
                                        {@render use(thread)}
                                    </tr>
                                {/each}
                            {/if}
                        {/each}
                    </tbody>
                </table>
            </div>
        </section>
    {:else}
        <p class="rounded-2xl border border-line bg-panel/70 p-6 text-muted">No threads were sampled</p>
    {/if}
</div>

{#snippet use(row: ThreadPool | ThreadUse)}
    <td class="pl-4 text-right">{row.cpu ? percent(row.cpu) : "–"}</td>
    <td class="pl-4 text-right text-muted">{row.cpu ? formatNanos(row.cpu) : ""}</td>
    <td class="pl-4 text-right">{row.allocated ? formatBytes(row.allocated) : "–"}</td>
    <td class="pl-4 text-right">{row.blocked ? formatNanos(row.blocked) : "–"}</td>
{/snippet}
