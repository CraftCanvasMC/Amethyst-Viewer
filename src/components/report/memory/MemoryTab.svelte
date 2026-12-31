<script lang="ts">
    import { classShares } from "@/lib/analysis/class-shares";
    import { inRange, type TimeRange } from "@/lib/analysis/time-range";
    import { formatBytes, formatClock, formatNanos } from "@/lib/format";
    import type { ParsedReport } from "@/lib/report/report";
    import ClassShareList from "./ClassShareList.svelte";
    import HeapChart from "./HeapChart.svelte";
    import RangeNote from "../RangeNote.svelte";

    interface Props {
        report: ParsedReport;
        range?: TimeRange;
    }

    let { report, range = $bindable() }: Props = $props();

    let selectedGc = $state<number>();

    const server = $derived(report.sections.server);
    const events = $derived(report.sections.gc?.events ?? []);

    const heapMax = $derived.by(() => {
        if (report.sections.system?.jvm?.heapMax !== undefined) return report.sections.system.jvm.heapMax;
        const last = server ? server.heapMax[server.count - 1] : NaN;
        return Number.isFinite(last) ? last : undefined;
    });

    const peakHeap = $derived(Math.max(peak(server?.heapUsed ?? []), peak(events.map((event) => event.heapBefore))));
    const afterLastGc = $derived(events.findLast((event) => event.freed > 0)?.heapAfter);
    const gcMicros = $derived(events.reduce((total, event) => total + event.durationMicros, 0));

    const allocationRate = $derived.by(() => {
        if (!server?.count) return undefined;
        const allocated = server.allocated.reduce((total, bytes) => total + bytes, 0);
        return allocated > 0 ? allocated / (server.timeMicros[server.count - 1] / 1_000_000) : undefined;
    });

    const stats = $derived([peakHeap > 0 && { value: formatBytes(peakHeap), label: heapMax ? `peak heap, of ${formatBytes(heapMax)}` : "peak heap" }, afterLastGc !== undefined && { value: formatBytes(afterLastGc), label: "left after the last gc" }, allocationRate && { value: `${formatBytes(allocationRate)}/s`, label: "allocated" }, { value: String(events.length), label: events.length ? `gc runs, ${ms(gcMicros)} in total` : "gc runs" }].filter((stat) => !!stat));

    const pools = $derived((server?.memoryPools ?? []).map((pool) => ({ name: pool.name, used: peak(pool.used), committed: peak(pool.committed) })).sort((a, b) => b.committed - a.committed));

    const collectors = $derived(
        [...new Set(events.map((event) => event.name))].map((name) => {
            const runs = events.filter((event) => event.name === name).map((event) => event.durationMicros);
            return { name, runs: runs.length, total: runs.reduce((total, micros) => total + micros, 0), longest: peak(runs) };
        })
    );

    const runs = $derived(events.map((event, index) => ({ event, index })).filter(({ event }) => inRange(range, event.startMicros)));
    const longestRun = $derived(peak(runs.map(({ event }) => event.durationMicros)));

    const samples = $derived(report.sections.samples);
    const allocations = $derived(samples?.allocation.enabled ? classShares(samples, samples.allocation, range) : undefined);
    const locks = $derived(samples?.lock.enabled ? classShares(samples, samples.lock, range) : undefined);

    function selectGc(index: number) {
        selectedGc = index;
        document.getElementById(`gc-${index}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function kind(action: string) {
        return action.replace(/^end of /, "").replace(/ GC$/, "");
    }

    function blocked(ns: number) {
        return ns >= 1_000_000_000 ? `${(ns / 1_000_000_000).toFixed(1)} s` : formatNanos(ns);
    }

    function peak(values: Iterable<number>) {
        let max = 0;
        for (const value of values) if (value > max) max = value;
        return max;
    }

    function ms(micros: number) {
        return `${Math.round(micros / 1000)} ms`;
    }

    function share(part: number, whole: number) {
        return `${whole > 0 ? Math.min(100, (part / whole) * 100) : 0}%`;
    }
</script>

<div class="flex flex-col gap-6">
    <h2 class="text-xl font-semibold tracking-tight text-text">Memory & GC</h2>

    <dl class="flex flex-wrap gap-2">
        {#each stats as stat (stat.label)}
            <div class="flex min-w-44 flex-1 flex-col-reverse gap-1 rounded-lg border border-line bg-panel px-4 py-3.5">
                <dt class="text-xs text-muted">{stat.label}</dt>
                <dd class="text-xl font-semibold tracking-tight text-violet-light tabular-nums">{stat.value}</dd>
            </div>
        {/each}
    </dl>

    {#if server?.count}
        <section aria-label="Heap over time" class="rounded-lg border border-line bg-panel p-5">
            <HeapChart durationMicros={report.sections.metadata?.durationMicros ?? 0} {events} {heapMax} onRange={(picked) => (range = picked)} onSelectGc={selectGc} {range} {selectedGc} {server} />
        </section>
    {/if}

    <div class="grid items-start gap-5 lg:grid-cols-2">
        {#if pools.length}
            <section aria-label="Memory pools" class="rounded-lg border border-line bg-panel p-5">
                <h3 class="mb-4 text-xs font-medium tracking-wider text-faint uppercase">Peak use of each memory pool</h3>
                <ul class="flex flex-col gap-3.5">
                    {#each pools as pool (pool.name)}
                        <li class="flex flex-col gap-1.5">
                            <p class="flex flex-wrap justify-between gap-x-4 text-[0.8125rem]">
                                <span class="font-medium text-text">{pool.name}</span>
                                <span class="text-muted tabular-nums">{formatBytes(pool.used)} of {formatBytes(pool.committed)}</span>
                            </p>
                            <div class="h-1.5 overflow-hidden rounded-xs bg-card">
                                <div class="h-full rounded-xs bg-violet" style:width={share(pool.used, pool.committed)}></div>
                            </div>
                        </li>
                    {/each}
                </ul>
            </section>
        {/if}

        <section aria-label="Garbage collectors" class="rounded-lg border border-line bg-panel p-5">
            {#if collectors.length}
                <table class="w-full">
                    <thead class="text-xs font-medium tracking-wider text-faint uppercase">
                        <tr>
                            <th class="pb-2.5 text-left font-medium">Collector</th>
                            <th class="pb-2.5 text-right font-medium">Runs</th>
                            <th class="pb-2.5 text-right font-medium">Total</th>
                            <th class="pb-2.5 text-right font-medium">Longest</th>
                        </tr>
                    </thead>
                    <tbody class="tabular-nums">
                        {#each collectors as collector (collector.name)}
                            <tr class="border-t border-line">
                                <td class="py-2 pr-4 font-medium text-text">{collector.name}</td>
                                <td class="py-2 pl-4 text-right text-muted">{collector.runs}</td>
                                <td class="py-2 pl-4 text-right text-muted">{ms(collector.total)}</td>
                                <td class="py-2 pl-4 text-right text-text">{ms(collector.longest)}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            {:else}
                <p class="text-muted">No GC ran while recording</p>
            {/if}
        </section>
    </div>

    <RangeNote bind:range text="GC runs and classes below only count" />

    {#if events.length}
        <section aria-label="Garbage collections" class="rounded-lg border border-line bg-panel p-5">
            <h3 class="mb-4 flex flex-wrap justify-between gap-x-4 text-xs font-medium tracking-wider text-faint uppercase">
                <span>Every GC run</span>
                {#if range}
                    <span class="font-normal tracking-normal text-mint normal-case tabular-nums">{runs.length} of {events.length} runs in the picked range</span>
                {:else}
                    <span class="font-normal tracking-normal text-faint normal-case">Click one on the chart to find it here</span>
                {/if}
            </h3>
            {#if runs.length}
                <div class="max-h-64 overflow-auto">
                    <table class="w-full">
                        <thead class="sticky top-0 bg-panel text-xs font-medium tracking-wider text-faint uppercase">
                            <tr>
                                <th class="pb-2 pl-2 text-left font-medium">When</th>
                                <th class="pb-2 pl-4 text-left font-medium">Collector</th>
                                <th class="pb-2 pl-4 text-left font-medium">Cause</th>
                                <th class="pb-2 pl-4 text-right font-medium">Pause</th>
                                <th class="pr-2 pb-2 pl-4 text-right font-medium">Freed</th>
                            </tr>
                        </thead>
                        <tbody class="tabular-nums">
                            {#each runs as { event, index } (index)}
                                <tr class="border-t border-line transition-colors hover:bg-card {index === selectedGc ? 'bg-tint' : ''}" id="gc-{index}">
                                    <td class="py-2 pl-2 font-mono text-[0.8125rem] {index === selectedGc ? 'text-violet-light' : 'text-muted'}">{formatClock(event.startMicros, true)}</td>
                                    <td class="py-2 pl-4">{event.name} <span class="text-faint">{kind(event.action)}</span></td>
                                    <td class="py-2 pl-4 text-muted">{event.cause}</td>
                                    <td class="py-2 pl-4 text-right {runs.length > 1 && longestRun > 0 && event.durationMicros === longestRun ? 'font-semibold text-magenta' : ''}">{ms(event.durationMicros)}</td>
                                    <td class="py-2 pr-2 pl-4 text-right">{event.freed > 0 ? formatBytes(event.freed) : "–"}</td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>
            {:else}
                <p class="text-muted">No GC ran in the picked range</p>
            {/if}
        </section>
    {/if}

    {#if samples}
        <div class="grid items-start gap-5 lg:grid-cols-2">
            <ClassShareList bar="bg-violet" empty={allocations ? "Nothing was sampled allocating" : "Allocation sampling was off for this report"} format={formatBytes} shares={allocations} title="Allocated classes, by bytes" />
            <ClassShareList bar="bg-magenta" empty={locks ? "No thread waited on a lock long enough to get sampled" : "Lock sampling was off for this report"} format={blocked} shares={locks} title="Lock contention, by time blocked" />
        </div>
    {/if}
</div>
