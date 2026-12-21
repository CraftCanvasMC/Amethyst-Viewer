<script lang="ts">
    import { regionStats } from "@/lib/analysis/regions";
    import { inRange, type TimeRange } from "@/lib/analysis/time-range";
    import type { ParsedReport } from "@/lib/report/report";
    import { GLOBAL_HANDLE, type Timeline } from "@/lib/report/sections/timeline";
    import RangeNote from "../RangeNote.svelte";
    import RegionName from "../RegionName.svelte";
    import RegionMap from "./RegionMap.svelte";

    interface Props {
        report: ParsedReport;
        timeline: Timeline;
        range?: TimeRange;
    }

    let { report, timeline, range = $bindable() }: Props = $props();

    let picked = $state<number>();
    let at = $state<number>();

    const tickMicros = $derived((report.sections.metadata?.tickIntervalNs ?? 50_000_000) / 1000);
    const stats = $derived(regionStats(timeline, tickMicros, range));
    const regions = $derived(stats.filter((region) => region.handle !== GLOBAL_HANDLE));
    const selected = $derived(regions.find((region) => region.handle === picked) ?? regions[0]);
    const snapshots = $derived(selected ? timeline.snapshots.filter((snapshot) => snapshot.world === selected.world && inRange(range, snapshot.timeMicros)) : []);
    const metrics = $derived(timeline.metrics.names.map((name, index) => ({ name, index })).filter(({ index }) => regions.some((region) => region.peaks[index] > 0)));

    const tiles = $derived([
        { value: String(regions.length), label: "regions ticked" },
        { value: ms(selected ? regions[0].average : 0), label: "average tick in the slowest region" },
        { value: regions.reduce((total, region) => total + region.slow, 0).toLocaleString(), label: `ticks over ${tickMicros / 1000} ms` },
        { value: `${events("merge")} / ${events("split")}`, label: "merges / splits" },
    ]);

    function pick(handle: number) {
        picked = handle;
        at = undefined;
        document.getElementById("region-map")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function events(type: string) {
        return timeline.events.filter((event) => event.type === type && inRange(range, event.timeMicros)).length;
    }

    function ms(micros: number) {
        return `${(micros / 1000).toFixed(1)} ms`;
    }

    function tone(micros: number) {
        return micros > tickMicros ? "text-magenta" : "";
    }
</script>

<div class="flex flex-col gap-8">
    <h2 class="-mb-4 pl-1 text-2xl font-semibold tracking-tight">Regions</h2>

    <RangeNote bind:range text="Everything here only counts" />

    {#if stats.length}
        <dl class="flex flex-wrap gap-px overflow-hidden rounded-xl border border-line bg-line">
            {#each tiles as tile, i (i)}
                <div class="flex min-w-40 flex-1 flex-col-reverse justify-end gap-1 bg-panel px-4 py-3.5">
                    <dt class="text-muted">{tile.label}</dt>
                    <dd class="text-xl font-semibold tracking-tight text-violet-light">{tile.value}</dd>
                </div>
            {/each}
        </dl>

        {#if snapshots.length}
            <section aria-label="Map" class="scroll-mt-20 rounded-2xl border border-line bg-panel/70 p-6" id="region-map">
                <RegionMap bind:at onSelect={(handle) => (picked = handle)} selected={selected.handle} {snapshots} {stats} {tickMicros} {timeline} />
            </section>
        {/if}

        <section aria-label="Tick times" class="rounded-2xl border border-line bg-panel/70 p-6">
            <h3 class="mb-4 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                <span>Tick times of each region</span>
                <span class="text-faint">Click one to find it on the map</span>
            </h3>
            <div class="max-h-160 overflow-auto">
                <table class="w-full whitespace-nowrap">
                    <thead class="sticky top-0 z-10 bg-panel text-[0.8125rem] text-muted">
                        <tr>
                            <th class="pb-2 pl-2 text-left font-normal">Region</th>
                            <th class="pb-2 pl-4 text-right font-normal">TPS</th>
                            <th class="pb-2 pl-4 text-right font-normal">Average</th>
                            <th class="pb-2 pl-4 text-right font-normal">95th percentile</th>
                            <th class="pb-2 pl-4 text-right font-normal">Longest</th>
                            {#each metrics as metric (metric.name)}
                                <th class="pr-2 pb-2 pl-4 text-right font-normal">Peak {metric.name}</th>
                            {/each}
                        </tr>
                    </thead>
                    <tbody>
                        {#each stats as region (region.handle)}
                            <tr class="relative border-t border-line {region === selected ? 'bg-tint' : region.handle === GLOBAL_HANDLE ? '' : 'transition-colors hover:bg-card'}">
                                <td class="py-2 pl-2">
                                    {#if region.handle === GLOBAL_HANDLE}
                                        <RegionName handle={region.handle} />
                                    {:else}
                                        <button class="cursor-pointer after:absolute after:inset-0" onclick={() => pick(region.handle)} type="button"><RegionName handle={region.handle} {timeline} /></button>
                                    {/if}
                                </td>
                                <td class="py-2 pl-4 text-right">{region.tps.toFixed(1)}</td>
                                <td class="py-2 pl-4 text-right {tone(region.average)}">{ms(region.average)}</td>
                                <td class="py-2 pl-4 text-right {tone(region.p95)}">{ms(region.p95)}</td>
                                <td class="py-2 pl-4 text-right {tone(region.longest)}">{ms(region.longest)}</td>
                                {#each metrics as metric (metric.name)}
                                    <td class="py-2 pr-2 pl-4 text-right">{region.peaks[metric.index].toLocaleString()}</td>
                                {/each}
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </section>
    {:else}
        <p class="rounded-2xl border border-line bg-panel/70 p-6 text-muted">No region ticked in this time</p>
    {/if}
</div>
