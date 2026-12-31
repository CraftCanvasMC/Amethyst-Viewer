<script lang="ts">
    import type { TimeRange } from "@/lib/analysis/time-range";
    import type { TrafficPoint } from "@/lib/analysis/traffic";
    import { formatBytes } from "@/lib/format";
    import TimeChart from "../TimeChart.svelte";

    interface Props {
        points: TrafficPoint[];
        durationMicros: number;
        range?: TimeRange;
        onRange: (range: TimeRange) => void;
    }

    let { points, durationMicros, range, onRange }: Props = $props();

    const lines = [
        { key: "sent", label: "Sent", swatch: "bg-violet", series: { value: (point: TrafficPoint) => point.sent, stroke: "stroke-violet", dot: "fill-violet", fill: "fill-violet/10" } },
        { key: "received", label: "Received", swatch: "bg-sky", series: { value: (point: TrafficPoint) => point.received, stroke: "stroke-sky", dot: "fill-sky" } },
        { key: "connections", label: "Connections", swatch: "bg-amber", series: { value: (point: TrafficPoint) => point.connections, stroke: "stroke-amber", dot: "fill-amber", right: true } },
    ];

    let hidden = $state<string[]>([]);

    const shown = $derived(lines.filter((line) => !hidden.includes(line.key)));

    function toggle(key: string) {
        if (hidden.includes(key)) hidden = hidden.filter((other) => other !== key);
        else if (shown.length > 1) hidden = [...hidden, key];
    }
</script>

<div class="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 text-[0.8125rem]">
    <span class="text-xs text-faint">Drag across the chart to pick a time range</span>
    <div aria-label="Lines to show" class="flex flex-wrap items-center gap-1.5" role="group">
        {#each lines as line (line.key)}
            {@const on = !hidden.includes(line.key)}
            <button aria-pressed={on} class="flex cursor-pointer items-center gap-2 rounded-md px-3 py-1.5 font-medium transition-colors {on ? 'bg-raised text-text' : 'bg-card text-faint hover:text-muted'}" onclick={() => toggle(line.key)} type="button"><span class="size-2.5 rounded-xs {line.swatch} {on ? '' : 'opacity-30'}"></span>{line.label}</button>
        {/each}
    </div>
</div>

<TimeChart {durationMicros} format={(value) => `${formatBytes(value)}/s`} label="Network traffic" {onRange} {points} {range} series={shown.map((line) => line.series)}>
    {#snippet tooltip(point)}
        <p class="text-text"><span class="text-violet-light">{formatBytes(point.sent)}/s</span> sent</p>
        <p class="text-text"><span class="text-sky">{formatBytes(point.received)}/s</span> received</p>
        <p class="text-text"><span class="text-amber">{point.connections}</span> connected</p>
    {/snippet}
</TimeChart>
