<script lang="ts">
    import { formatBytes, formatDuration } from "@/lib/format";
    import type { GcEvent } from "@/lib/report/sections/gc";
    import type { ServerSamples } from "@/lib/report/sections/server";

    interface Props {
        server: ServerSamples;
        events: GcEvent[];
        durationMicros: number;
    }

    let { server, events, durationMicros }: Props = $props();

    const height = 220;
    const left = 68;
    const right = 8;

    let width = $state(0);
    let hover = $state<{ time: number; used: number }>();

    const points = $derived(
        [
            ...Array.from(server.timeMicros, (time, i) => ({ time, used: server.heapUsed[i] })),
            ...events.flatMap((event) => [
                { time: event.startMicros, used: event.heapBefore },
                { time: event.startMicros + event.durationMicros, used: event.heapAfter },
            ]),
        ].sort((a, b) => a.time - b.time)
    );

    const start = $derived(Math.floor(points[0].time / 1_000_000) * 1_000_000);
    const end = $derived(Math.max(durationMicros, points[points.length - 1].time, start + 1));

    const highest = $derived.by(() => {
        let highest = 0;
        for (const point of points) highest = Math.max(highest, point.used);
        for (const committed of server.heapCommitted) highest = Math.max(highest, committed);
        return highest;
    });

    const yStep = $derived.by(() => {
        let step = 1024 * 1024;
        while (step * 4 < highest) step *= 2;
        return step;
    });
    const yTop = $derived(Math.max(yStep, Math.ceil(highest / yStep) * yStep));
    const yTicks = $derived(Array.from({ length: yTop / yStep + 1 }, (_, i) => i * yStep));

    const xTicks = $derived.by(() => {
        const from = start / 1_000_000;
        const to = end / 1_000_000;
        const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600].find((s) => (to - from) / s <= width / 100) ?? 3600;
        const ticks: number[] = [];
        for (let second = Math.ceil(from / step) * step; second <= to; second += step) ticks.push(second);
        if (ticks[0] - from >= step / 2) ticks.unshift(from);
        return ticks;
    });

    const x = (micros: number) => left + ((micros - start) / (end - start)) * (width - left - right);
    const y = (bytes: number) => 8 + (1 - bytes / yTop) * (height - 8);

    const usedLine = $derived(points.map((point, i) => `${i ? "L" : "M"}${x(point.time)},${y(point.used)}`).join(""));
    const usedArea = $derived(`${usedLine}L${x(points[points.length - 1].time)},${y(0)}L${x(points[0].time)},${y(0)}Z`);
    const committedLine = $derived(Array.from(server.timeMicros, (time, i) => `${i ? "L" : "M"}${x(time)},${y(server.heapCommitted[i])}`).join(""));

    function onPointerMove(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        const time = start + ((event.clientX - event.currentTarget.getBoundingClientRect().left - left) / (width - left - right)) * (end - start);
        hover = points.reduce((nearest, point) => (Math.abs(point.time - time) < Math.abs(nearest.time - time) ? point : nearest));
    }
</script>

<div class="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-muted">
    <span class="flex items-center gap-2"><span class="size-2.5 rounded-[3px] bg-violet"></span>Heap used</span>
    <span class="flex items-center gap-2"><span class="w-4 border-t-2 border-dashed border-muted"></span>Committed</span>
    {#if events.length}
        <span class="flex items-center gap-2"><span class="h-3 w-0.5 rounded-full bg-muted"></span>GC run</span>
    {/if}
</div>

<div bind:clientWidth={width} class="relative">
    {#if width > 0}
        <svg aria-label="Heap used over time" class="block" height={height + 32} onpointerleave={() => (hover = undefined)} onpointermove={onPointerMove} role="img" {width}>
            {#each yTicks as tick (tick)}
                <line class="stroke-line" x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} />
                <text class="fill-faint text-[0.75rem]" dominant-baseline="middle" text-anchor="end" x={left - 10} y={y(tick)}>{tick ? formatBytes(tick) : "0"}</text>
            {/each}
            {#each xTicks as tick (tick)}
                <text class="fill-faint text-[0.75rem]" text-anchor="middle" x={x(tick * 1_000_000)} y={height + 28}>{formatDuration(tick * 1000)}</text>
            {/each}
            {#each events as event, i (i)}
                <rect class="fill-muted" height="8" rx="1" width="2" x={x(event.startMicros) - 1} y={height + 4} />
            {/each}

            <path class="fill-violet/10" d={usedArea} />
            <path class="stroke-violet" d={usedLine} fill="none" stroke-linejoin="round" stroke-width="2" />
            <path class="stroke-muted" d={committedLine} fill="none" stroke-dasharray="6 4" stroke-width="1.5" />

            {#if hover}
                <line class="stroke-muted" x1={x(hover.time)} x2={x(hover.time)} y1={8} y2={height} />
                <circle class="fill-violet stroke-panel" cx={x(hover.time)} cy={y(hover.used)} r="4" stroke-width="2" />
            {/if}
        </svg>
    {/if}

    {#if hover}
        {@const hx = x(hover.time)}
        <div class="pointer-events-none absolute top-0 rounded-lg border border-line-strong bg-card px-3 py-2" style:left={hx < width / 2 ? `${hx + 12}px` : undefined} style:right={hx < width / 2 ? undefined : `${width - hx + 12}px`}>
            <p class="font-semibold text-text">{formatBytes(hover.used)} used</p>
            <p class="text-faint">at {(hover.time / 1_000_000).toFixed(1)}s</p>
        </div>
    {/if}
</div>
