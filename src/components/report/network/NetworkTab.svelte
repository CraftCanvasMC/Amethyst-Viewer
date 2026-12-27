<script lang="ts">
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { packetShares, regionTraffic, trafficPoints } from "@/lib/analysis/traffic";
    import { formatBytes } from "@/lib/format";
    import type { ParsedReport } from "@/lib/report/report";
    import type { Network } from "@/lib/report/sections/network";
    import ClassShareList from "../memory/ClassShareList.svelte";
    import RangeNote from "../RangeNote.svelte";
    import RegionName from "../RegionName.svelte";
    import TrafficChart from "./TrafficChart.svelte";

    interface Props {
        report: ParsedReport;
        network: Network;
        range?: TimeRange;
    }

    let { report, network, range = $bindable() }: Props = $props();

    const metadata = $derived(report.sections.metadata);
    const durationMicros = $derived(metadata?.durationMicros ?? 0);
    const points = $derived(trafficPoints(network, (metadata?.settings.metricIntervalMs || 1000) * 1000, durationMicros));

    const stats = $derived([
        { value: formatBytes(sum(network.totals.bytesOut)), label: "sent" },
        { value: formatBytes(sum(network.totals.bytesIn)), label: "received" },
        { value: `${formatBytes(peak(points.map((point) => point.sent)))}/s`, label: "sent at the peak" },
        { value: String(peak(network.totals.connections)), label: "connections at the peak" },
    ]);

    const regions = $derived(regionTraffic(network, range));
    const sent = $derived(packetShares(network, "out", range));
    const received = $derived(packetShares(network, "in", range));

    function sum(values: Float64Array) {
        return values.reduce((total, value) => total + value, 0);
    }

    function peak(values: Iterable<number>) {
        let max = 0;
        for (const value of values) if (value > max) max = value;
        return max;
    }

    function count(value: number) {
        return value.toLocaleString(undefined, { notation: "compact" });
    }
</script>

<div class="flex flex-col gap-6">
    <h2 class="text-xl font-semibold tracking-tight text-text">Network</h2>

    {#if network.totals.count}
        <dl class="flex flex-wrap gap-2">
            {#each stats as stat (stat.label)}
                <div class="flex min-w-44 flex-1 flex-col-reverse gap-1 rounded-lg border border-line bg-panel px-4 py-3.5">
                    <dt class="text-xs text-muted">{stat.label}</dt>
                    <dd class="text-xl font-semibold tracking-tight text-violet-light tabular-nums">{stat.value}</dd>
                </div>
            {/each}
        </dl>

        <section aria-label="Traffic over time" class="rounded-lg border border-line bg-panel p-5">
            <TrafficChart {durationMicros} onRange={(picked) => (range = picked)} {points} {range} />
        </section>

        <RangeNote bind:range text="Regions and packets below only count" />

        <section aria-label="Regions" class="rounded-lg border border-line bg-panel p-5">
            {#if regions.length}
                <div class="max-h-80 overflow-auto">
                    <table class="w-full whitespace-nowrap">
                        <thead class="sticky top-0 bg-panel text-xs font-medium tracking-wider text-faint uppercase">
                            <tr>
                                <th class="pb-2.5 text-left font-medium">Region</th>
                                <th class="pb-2.5 pl-4 text-right font-medium">Peak connections</th>
                                <th class="pb-2.5 pl-4 text-right font-medium">Sent</th>
                                <th class="pb-2.5 pl-4 text-right font-medium">Received</th>
                            </tr>
                        </thead>
                        <tbody class="tabular-nums">
                            {#each regions as region (region.handle)}
                                <tr class="border-t border-line transition-colors hover:bg-card">
                                    <td class="py-2"><RegionName handle={region.handle} timeline={report.sections.timeline} /></td>
                                    <td class="py-2 pl-4 text-right text-muted">{region.connections}</td>
                                    <td class="py-2 pl-4 text-right">{formatBytes(region.sent)}</td>
                                    <td class="py-2 pl-4 text-right text-muted">{formatBytes(region.received)}</td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>
            {:else}
                <p class="text-muted">Nobody was connected in the picked range</p>
            {/if}
        </section>

        <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
            <ClassShareList bar="bg-violet" empty="No packets were sent" format={count} shares={sent} title="Packets sent, by count" />
            <ClassShareList bar="bg-sky" empty="No packets were received" format={count} shares={received} title="Packets received, by count" />
        </div>
    {:else}
        <p class="rounded-lg border border-line bg-panel p-5 text-muted">Nobody was connected while recording</p>
    {/if}
</div>
