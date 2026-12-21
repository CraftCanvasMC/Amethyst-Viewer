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

    const views = ["sent", "received", "connections"] as const;

    let view = $state<(typeof views)[number]>("sent");
</script>

<div class="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 text-[0.8125rem]">
    <span class="text-faint">Drag across the chart to pick a time range</span>
    <div aria-label="Traffic to show" class="flex rounded-lg border border-line bg-card p-0.5" role="group">
        {#each views as label (label)}
            <button aria-pressed={label === view} class="cursor-pointer rounded-md px-3 py-1 capitalize transition-colors {label === view ? 'bg-tint-strong text-text' : 'text-muted hover:text-text'}" onclick={() => (view = label)} type="button">{label}</button>
        {/each}
    </div>
</div>

<TimeChart {durationMicros} format={(value) => (view === "connections" ? String(value) : `${formatBytes(value)}/s`)} label={view} {onRange} {points} {range} value={(point) => point[view]}>
    {#snippet tooltip(point)}
        <p class="font-semibold text-text">{formatBytes(point.sent)}/s sent</p>
        <p class="text-muted">{formatBytes(point.received)}/s received</p>
        <p class="text-muted">{point.connections} connected</p>
    {/snippet}
</TimeChart>
