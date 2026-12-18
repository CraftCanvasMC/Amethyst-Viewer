<script lang="ts">
    import { classShares } from "@/lib/analysis/class-shares";
    import { inRange, type TimeRange } from "@/lib/analysis/time-range";
    import { formatBytes, formatClock, formatNanos } from "@/lib/format";
    import type { ParsedReport } from "@/lib/report/report";
    import ClassShareList from "./ClassShareList.svelte";
    import HeapChart from "./HeapChart.svelte";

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

<div class="flex flex-col gap-8">
    <h2 class="-mb-4 pl-1 text-2xl font-semibold tracking-tight">Memory & GC</h2>

    <dl class="flex flex-wrap gap-px overflow-hidden rounded-xl border border-line bg-line">
        {#each stats as stat (stat.label)}
            <div class="flex min-w-40 flex-1 flex-col-reverse gap-1 bg-panel px-4 py-3.5">
                <dt class="text-muted">{stat.label}</dt>
                <dd class="text-xl font-semibold tracking-tight text-violet-light">{stat.value}</dd>
            </div>
        {/each}
    </dl>

    {#if server?.count}
        <section aria-label="Heap over time" class="rounded-2xl border border-line bg-panel/70 p-6">
            <HeapChart durationMicros={report.sections.metadata?.durationMicros ?? 0} {events} {heapMax} onRange={(picked) => (range = picked)} onSelectGc={selectGc} {range} {selectedGc} {server} />
        </section>
    {/if}

    <div class="grid items-start gap-6 lg:grid-cols-2">
        {#if pools.length}
            <section aria-label="Memory pools" class="rounded-2xl border border-line bg-panel/70 p-6">
                <h3 class="mb-4 text-[0.8125rem] text-muted">Peak use of each memory pool</h3>
                <ul class="flex flex-col gap-4">
                    {#each pools as pool (pool.name)}
                        <li class="flex flex-col gap-1.5">
                            <p class="flex flex-wrap justify-between gap-x-4">
                                <span class="text-text">{pool.name}</span>
                                <span class="text-muted">{formatBytes(pool.used)} of {formatBytes(pool.committed)}</span>
                            </p>
                            <div class="h-2 overflow-hidden rounded-full bg-line">
                                <div class="h-full rounded-full bg-violet" style:width={share(pool.used, pool.committed)}></div>
                            </div>
                        </li>
                    {/each}
                </ul>
            </section>
        {/if}

        <section aria-label="Garbage collectors" class="rounded-2xl border border-line bg-panel/70 p-6">
            {#if collectors.length}
                <table class="w-full">
                    <thead class="text-[0.8125rem] text-muted">
                        <tr>
                            <th class="pb-2 text-left font-normal">Collector</th>
                            <th class="pb-2 text-right font-normal">Runs</th>
                            <th class="pb-2 text-right font-normal">Total</th>
                            <th class="pb-2 text-right font-normal">Longest</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each collectors as collector (collector.name)}
                            <tr class="border-t border-line">
                                <td class="py-2 pr-4">{collector.name}</td>
                                <td class="py-2 pl-4 text-right">{collector.runs}</td>
                                <td class="py-2 pl-4 text-right">{ms(collector.total)}</td>
                                <td class="py-2 pl-4 text-right">{ms(collector.longest)}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            {:else}
                <p class="text-muted">No GC ran while recording</p>
            {/if}
        </section>
    </div>

    {#if range}
        <div class="-mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-mint/30 bg-mint/5 px-4 py-2.5">
            <p>GC runs and classes below only count <span class="font-mono text-mint">{formatClock(range.from)} – {formatClock(range.to)}</span> of the profile</p>
            <button class="cursor-pointer rounded-md border border-mint/30 px-3 py-1 text-[0.8125rem] text-muted transition-colors hover:bg-mint/10 hover:text-text" onclick={() => (range = undefined)} type="button">Whole profile</button>
        </div>
    {/if}

    {#if events.length}
        <section aria-label="Garbage collections" class="rounded-2xl border border-line bg-panel/70 p-6">
            <h3 class="mb-4 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                <span>Every GC run</span>
                {#if range}
                    <span class="text-mint">{runs.length} of {events.length} runs in the picked range</span>
                {:else}
                    <span class="text-faint">Click one on the chart to find it here</span>
                {/if}
            </h3>
            {#if runs.length}
                <div class="max-h-64 overflow-auto">
                    <table class="w-full">
                        <thead class="sticky top-0 bg-panel text-[0.8125rem] text-muted">
                            <tr>
                                <th class="pb-2 pl-2 text-left font-normal">When</th>
                                <th class="pb-2 pl-4 text-left font-normal">Collector</th>
                                <th class="pb-2 pl-4 text-left font-normal">Cause</th>
                                <th class="pb-2 pl-4 text-right font-normal">Pause</th>
                                <th class="pr-2 pb-2 pl-4 text-right font-normal">Freed</th>
                            </tr>
                        </thead>
                        <tbody>
                            {#each runs as { event, index } (index)}
                                <tr class="border-t border-line {index === selectedGc ? 'bg-tint' : ''}" id="gc-{index}">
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
        <div class="grid items-start gap-6 lg:grid-cols-2">
            <ClassShareList bar="bg-violet" empty={allocations ? "Nothing was sampled allocating" : "Allocation sampling was off for this report"} format={formatBytes} shares={allocations} title="Allocated classes, by bytes" />
            <ClassShareList bar="bg-magenta" empty={locks ? "No thread waited on a lock long enough to get sampled" : "Lock sampling was off for this report"} format={blocked} shares={locks} title="Lock contention, by time blocked" />
        </div>
    {/if}
</div>
