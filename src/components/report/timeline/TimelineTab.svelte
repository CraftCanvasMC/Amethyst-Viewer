<script lang="ts">
    import { regionStats } from "@/lib/analysis/regions";
    import { slowestTicks, tickBuckets, type SlowTick } from "@/lib/analysis/ticks";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { formatClock } from "@/lib/format";
    import type { ParsedReport } from "@/lib/report/report";
    import type { Timeline } from "@/lib/report/sections/timeline";
    import RangeNote from "../RangeNote.svelte";
    import RegionName from "../RegionName.svelte";
    import TimeChart from "../TimeChart.svelte";
    import { tick } from "svelte";

    interface Props {
        report: ParsedReport;
        timeline: Timeline;
        range?: TimeRange;
        region?: number;
    }

    let { report, timeline, range = $bindable(), region = $bindable() }: Props = $props();

    const views = ["average", "longest"] as const;

    let view = $state<(typeof views)[number]>("average");

    const metadata = $derived(report.sections.metadata);
    const durationMicros = $derived(metadata?.durationMicros ?? 0);
    const tickMicros = $derived((metadata?.tickIntervalNs ?? 50_000_000) / 1000);

    const cellMicros = $derived(Math.max(tickMicros, durationMicros / 150));
    const lanes = $derived(
        regionStats(timeline, tickMicros)
            .map(({ handle }) => timeline.handlesById.get(handle)!)
            .map((handle) => ({ handle: handle.id, cells: tickBuckets(handle, cellMicros) }))
    );
    const selected = $derived(region !== undefined && lanes.some((lane) => lane.handle === region) ? region : lanes[0]?.handle);
    const points = $derived(selected === undefined ? [] : tickBuckets(timeline.handlesById.get(selected)!, Math.max(tickMicros, durationMicros / 400)));
    const slowest = $derived(slowestTicks(timeline.handles, report.sections.gc?.events ?? [], 50));

    async function show(handle: number) {
        region = handle;
        await tick();
        document.getElementById("tick-chart")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function pick(slow: SlowTick) {
        range = { from: slow.start, to: slow.start + slow.duration };
        show(slow.handle);
    }

    function ms(micros: number) {
        return `${(micros / 1000).toFixed(1)} ms`;
    }
</script>

<div class="flex flex-col gap-8">
    <h2 class="-mb-4 pl-1 text-2xl font-semibold tracking-tight">Timeline</h2>

    {#if selected !== undefined}
        <RangeNote bind:range text="The other tabs only count" />

        <section aria-label="Tick times" class="scroll-mt-20 rounded-2xl border border-line bg-panel/70 p-6" id="tick-chart">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 text-[0.8125rem] text-muted">
                <p class="flex flex-wrap items-center gap-x-5 gap-y-1">
                    <span class="text-text"><RegionName handle={selected} {timeline} /></span>
                    <span class="flex items-center gap-2"><span class="w-4 border-t-2 border-dotted border-magenta"></span>{tickMicros / 1000} ms, the time a tick has</span>
                    <span class="text-faint">Drag across the chart to pick a time range</span>
                </p>
                <div aria-label="Tick time to show" class="flex rounded-lg border border-line bg-card p-0.5" role="group">
                    {#each views as label (label)}
                        <button aria-pressed={label === view} class="cursor-pointer rounded-md px-3 py-1 capitalize transition-colors {label === view ? 'bg-tint-strong text-text' : 'text-muted hover:text-text'}" onclick={() => (view = label)} type="button">{label}</button>
                    {/each}
                </div>
            </div>
            <TimeChart {durationMicros} format={(value) => `${value} ms`} label="{view} tick" line={tickMicros / 1000} onRange={(picked) => (range = picked)} {points} {range} smallestStep={0.125} startMicros={0} value={(point) => point[view] / 1000}>
                {#snippet tooltip(point)}
                    <p class="font-semibold text-text">{ms(point.average)} average tick</p>
                    <p class="text-muted">{ms(point.longest)} at the longest</p>
                {/snippet}
            </TimeChart>
        </section>

        <section aria-label="Every region" class="rounded-2xl border border-line bg-panel/70 p-6">
            <h3 class="mb-4 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                <span>Every region, brighter is slower and <span class="text-magenta">pink</span> is over {tickMicros / 1000} ms on average</span>
                <span class="text-faint">Click one to see it above</span>
            </h3>
            <div class="-mx-3 flex max-h-112 flex-col overflow-y-auto">
                {#each lanes as lane (lane.handle)}
                    <button aria-pressed={lane.handle === selected} class="flex cursor-pointer items-center gap-4 rounded-lg px-3 py-1.5 text-left transition-colors {lane.handle === selected ? 'bg-tint' : 'hover:bg-card'}" onclick={() => show(lane.handle)} type="button">
                        <span class="w-40 flex-none truncate max-sm:w-28"><RegionName handle={lane.handle} {timeline} /></span>
                        <svg aria-hidden="true" class="h-5 min-w-0 flex-1 rounded-sm bg-line/50" preserveAspectRatio="none" viewBox="0 0 {durationMicros / cellMicros} 1">
                            {#each lane.cells as cell (cell.time)}
                                <rect class={cell.average > tickMicros ? "fill-magenta" : "fill-violet"} height="1" opacity={0.15 + 0.85 * Math.min(1, cell.average / tickMicros)} width="1" x={cell.time / cellMicros} />
                            {/each}
                        </svg>
                    </button>
                {/each}
            </div>
        </section>

        <section aria-label="Slowest ticks" class="rounded-2xl border border-line bg-panel/70 p-6">
            <h3 class="mb-4 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                <span>The {slowest.length} slowest ticks</span>
                <span class="text-faint">Click one, then open the call tree to see what it was doing</span>
            </h3>
            <div class="max-h-112 overflow-auto">
                <table class="w-full whitespace-nowrap">
                    <thead class="sticky top-0 z-10 bg-panel text-[0.8125rem] text-muted">
                        <tr>
                            <th class="pb-2 pl-2 text-left font-normal">When</th>
                            <th class="pb-2 pl-4 text-left font-normal">Region</th>
                            <th class="pb-2 pl-4 text-right font-normal">Took</th>
                            <th class="pr-2 pb-2 pl-4 text-right font-normal">Of that, GC</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each slowest as slow (`${slow.handle}:${slow.start}`)}
                            {@const picked = slow.handle === region && slow.start === range?.from}
                            <tr class="relative border-t border-line {picked ? 'bg-tint' : 'transition-colors hover:bg-card'}">
                                <td class="py-2 pl-2"><button class="cursor-pointer font-mono text-[0.8125rem] text-muted after:absolute after:inset-0" onclick={() => pick(slow)} type="button">{formatClock(slow.start, true)}</button></td>
                                <td class="py-2 pl-4"><RegionName handle={slow.handle} {timeline} /></td>
                                <td class="py-2 pl-4 text-right {slow.duration > tickMicros ? 'text-magenta' : ''}">{ms(slow.duration)}</td>
                                <td class="py-2 pr-2 pl-4 text-right {slow.gc ? 'text-sky' : 'text-faint'}">{slow.gc ? ms(slow.gc) : "–"}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </section>
    {:else}
        <p class="rounded-2xl border border-line bg-panel/70 p-6 text-muted">Nothing ticked while recording</p>
    {/if}
</div>
