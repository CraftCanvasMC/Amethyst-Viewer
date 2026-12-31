<script lang="ts">
    import { inRange, type TimeRange } from "@/lib/analysis/time-range";
    import { formatBytes, formatClock, formatDuration } from "@/lib/format";
    import type { GcEvent } from "@/lib/report/sections/gc";
    import type { ServerSamples } from "@/lib/report/sections/server";

    interface Props {
        server: ServerSamples;
        events: GcEvent[];
        durationMicros: number;
        heapMax?: number;
        range?: TimeRange;
        selectedGc?: number;
        onRange: (range: TimeRange) => void;
        onSelectGc: (index: number) => void;
    }

    let { server, events, durationMicros, heapMax, range, selectedGc, onRange, onSelectGc }: Props = $props();

    const height = 220;
    const left = 68;
    const right = 8;

    let width = $state(0);
    let view = $state("Heap");
    let hover = $state<{ time: number; used: number }>();
    let drag = $state<{ from: number; to: number }>();
    let hoveredGc = $state.raw<number[]>();
    let pickedGc = $state.raw<number[]>();
    let picker = $state<HTMLDivElement>();

    const groups = $derived(
        [
            { label: "Old gen", match: /old|tenured/i },
            { label: "Young gen", match: /eden|survivor|young|nursery/i },
            { label: "Metaspace", match: /^metaspace$/i },
        ].filter((group) => server.memoryPools.some((pool) => group.match.test(pool.name)))
    );
    const group = $derived(groups.find((group) => group.label === view));
    const pools = $derived(group ? server.memoryPools.filter((pool) => group.match.test(pool.name)) : []);
    const used = $derived(group ? sum(pools.map((pool) => pool.used)) : server.heapUsed);
    const committed = $derived(group ? sum(pools.map((pool) => pool.committed)) : server.heapCommitted);
    const max = $derived(group ? undefined : heapMax);

    const points = $derived(
        [
            ...Array.from(server.timeMicros, (time, i) => ({ time, used: used[i] })),
            ...events.flatMap((event) => {
                const gc = aroundGc(event);
                return gc
                    ? [
                          { time: event.startMicros, used: gc.before },
                          { time: event.startMicros + event.durationMicros, used: gc.after },
                      ]
                    : [];
            }),
        ].sort((a, b) => a.time - b.time)
    );

    const start = $derived(Math.floor(points[0].time / 1_000_000) * 1_000_000);
    const end = $derived(Math.max(durationMicros, points[points.length - 1].time, start + 1));

    const dataHighest = $derived.by(() => {
        let highest = 0;
        for (const point of points) highest = Math.max(highest, point.used);
        for (const bytes of committed) highest = Math.max(highest, bytes);
        return highest;
    });
    const shownMax = $derived(max !== undefined && max <= dataHighest * 1.5 ? max : undefined);
    const highest = $derived(Math.max(dataHighest, shownMax ?? 0));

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
    const committedLine = $derived(Array.from(server.timeMicros, (time, i) => `${i ? "L" : "M"}${x(time)},${y(committed[i])}`).join(""));

    const clusters = $derived.by(() => {
        const clusters: number[][] = [];
        events.forEach((event, i) => {
            if (!inRange(range, event.startMicros)) return;
            const last = clusters.at(-1);
            if (last && x(event.startMicros) - x(events[last[0]].startMicros) < 8) last.push(i);
            else clusters.push([i]);
        });
        return clusters;
    });
    const listed = $derived(pickedGc ?? hoveredGc);

    const dragged = $derived(drag && Math.abs(x(drag.to) - x(drag.from)) > 5 ? { from: Math.min(drag.from, drag.to), to: Math.max(drag.from, drag.to) } : undefined);
    const band = $derived(dragged ?? range);

    function sum(columns: Float64Array[]) {
        return Float64Array.from(server.timeMicros, (_, i) => columns.reduce((total, column) => total + (column[i] || 0), 0));
    }

    function aroundGc(event: GcEvent) {
        if (!group) return { before: event.heapBefore, after: event.heapAfter };
        const matched = event.pools.filter((pool) => group.match.test(pool.name));
        if (!matched.length) return undefined;
        return { before: matched.reduce((total, pool) => total + pool.before, 0), after: matched.reduce((total, pool) => total + pool.after, 0) };
    }

    function usedAtGc(event: GcEvent) {
        const gc = aroundGc(event);
        if (gc) return gc.before;
        return points.reduce((nearest, point) => (Math.abs(point.time - event.startMicros) < Math.abs(nearest.time - event.startMicros) ? point : nearest)).used;
    }

    function middle(cluster: number[]) {
        return (x(events[cluster[0]].startMicros) + x(events[cluster[cluster.length - 1]].startMicros)) / 2;
    }

    function pickGc(cluster: number[]) {
        if (cluster.length === 1) onSelectGc(cluster[0]);
        else pickedGc = cluster;
    }

    function choose(index: number) {
        pickedGc = undefined;
        onSelectGc(index);
    }

    function pointerX(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        return event.clientX - event.currentTarget.getBoundingClientRect().left;
    }

    function timeAt(px: number) {
        return Math.min(end, Math.max(start, start + ((px - left) / (width - left - right)) * (end - start)));
    }

    function onPointerDown(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const time = timeAt(pointerX(event));
        drag = { from: time, to: time };
        hover = undefined;
    }

    function onPointerMove(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        const px = pointerX(event);
        if (drag) {
            drag.to = timeAt(px);
            if (dragged) hoveredGc = undefined;
            return;
        }
        hoveredGc = clusters.find((cluster) => px >= x(events[cluster[0]].startMicros) - 4 && px <= x(events[cluster[cluster.length - 1]].startMicros) + 4);
        const time = timeAt(px);
        hover = hoveredGc ? undefined : points.reduce((nearest, point) => (Math.abs(point.time - time) < Math.abs(nearest.time - time) ? point : nearest));
    }

    function onPointerUp() {
        if (dragged) onRange(dragged);
        else if (hoveredGc) pickGc(hoveredGc);
        drag = undefined;
    }

    function onPointerLeave() {
        hover = undefined;
        hoveredGc = undefined;
    }

    function place(px: number) {
        return px < width / 2 ? `left: ${px + 12}px` : `right: ${width - px + 12}px`;
    }
</script>

<svelte:window
    onkeydown={(event) => {
        if (event.key === "Escape") pickedGc = undefined;
    }}
    onpointerdown={(event) => {
        if (!picker?.contains(event.target as Node)) pickedGc = undefined;
    }}
/>

<div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
    <div class="flex min-w-0 flex-1 flex-col gap-1 text-[0.8125rem] text-muted">
        <div class="flex flex-wrap gap-x-5 gap-y-1">
            <span class="flex items-center gap-2"><span class="size-2.5 rounded-xs bg-violet"></span>{view} used</span>
            <span class="flex items-center gap-2"><span class="w-4 border-t-2 border-dashed border-muted"></span>Committed</span>
            {#if max !== undefined}
                <span class="flex items-center gap-2"><span class="w-4 border-t-2 border-dotted border-magenta"></span>Max {formatBytes(max)}{shownMax === undefined ? ", way above the chart" : ""}</span>
            {/if}
            {#if events.length}
                <span class="flex items-center gap-2"><span class="h-3 w-0.5 rounded-full bg-sky"></span>GC run, click one to find it below</span>
            {/if}
        </div>
        <p class="text-xs text-faint">Drag across the chart to pick a time range</p>
    </div>
    {#if groups.length}
        <div aria-label="Memory to show" class="flex max-w-full flex-none flex-wrap self-start rounded-md border border-line bg-card p-0.5 text-[0.8125rem]" role="group">
            {#each ["Heap", ...groups.map((group) => group.label)] as label (label)}
                <button aria-pressed={label === view} class="cursor-pointer rounded-sm px-3 py-1 font-medium whitespace-nowrap transition-colors {label === view ? 'bg-violet text-ground' : 'text-muted hover:text-text'}" onclick={() => (view = label)} type="button">{label}</button>
            {/each}
        </div>
    {/if}
</div>

<div bind:clientWidth={width} class="relative">
    {#if width > 0}
        <svg aria-label="{view} used over time" class="block touch-none select-none {hoveredGc ? 'cursor-pointer' : 'cursor-crosshair'}" height={height + 32} onpointercancel={() => (drag = undefined)} onpointerdown={onPointerDown} onpointerleave={onPointerLeave} onpointermove={onPointerMove} onpointerup={onPointerUp} role="img" {width}>
            {#each yTicks as tick (tick)}
                <line class="stroke-line" x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} />
                <text class="fill-faint text-[0.75rem]" dominant-baseline="middle" text-anchor="end" x={left - 10} y={y(tick)}>{tick ? formatBytes(tick) : "0"}</text>
            {/each}
            {#each xTicks as tick (tick)}
                <text class="fill-faint text-[0.75rem]" text-anchor="middle" x={x(tick * 1_000_000)} y={height + 28}>{formatDuration(tick * 1000)}</text>
            {/each}

            {#if band}
                <rect class="fill-mint/15" height={height - 8} width={Math.max(1, x(band.to) - x(band.from))} x={x(band.from)} y={8} />
                <line class="stroke-mint" x1={x(band.from)} x2={x(band.from)} y1={8} y2={height} />
                <line class="stroke-mint" x1={x(band.to)} x2={x(band.to)} y1={8} y2={height} />
            {/if}

            {#each events as event, i (i)}
                {@const lit = hoveredGc?.includes(i) || i === selectedGc}
                <line class="stroke-sky" opacity={inRange(range, event.startMicros) ? (lit ? 1 : 0.6) : 0.15} stroke-width={lit ? 3 : 2} x1={x(event.startMicros)} x2={x(event.startMicros)} y1={y(usedAtGc(event))} y2={height} />
            {/each}

            <path class="fill-violet/10" d={usedArea} />
            <path class="stroke-violet" d={usedLine} fill="none" stroke-linejoin="round" stroke-width="2" />
            <path class="stroke-muted" d={committedLine} fill="none" stroke-dasharray="6 4" stroke-width="1.5" />
            {#if shownMax !== undefined}
                <line class="stroke-magenta" stroke-dasharray="2 4" stroke-width="1.5" x1={left} x2={width - right} y1={y(shownMax)} y2={y(shownMax)} />
            {/if}

            {#if hover}
                <line class="stroke-muted" x1={x(hover.time)} x2={x(hover.time)} y1={8} y2={height} />
                <circle class="fill-violet stroke-panel" cx={x(hover.time)} cy={y(hover.used)} r="4" stroke-width="2" />
            {/if}
        </svg>
    {/if}

    {#if listed}
        <div bind:this={picker} class="absolute top-2 z-20 flex max-h-72 min-w-64 flex-col gap-0.5 overflow-y-auto rounded-md border border-line-strong bg-raised p-1.5 {pickedGc ? '' : 'pointer-events-none'}" style={place(middle(listed))}>
            <p class="px-2 pt-1 pb-1.5 text-xs text-muted">{listed.length > 1 ? `${listed.length} GC runs this close, ${pickedGc ? "pick one" : "click to pick one"}` : "Click to find it below"}</p>
            {#each pickedGc ? listed : listed.slice(0, 6) as index (index)}
                {@const event = events[index]}
                <button class="flex cursor-pointer items-center justify-between gap-4 rounded-sm px-2 py-1.5 text-left text-[0.8125rem] transition-colors hover:bg-tint-strong {index === selectedGc ? 'bg-tint' : ''}" onclick={() => choose(index)} tabindex={pickedGc ? undefined : -1} type="button">
                    <span class="font-mono text-text tabular-nums">{formatClock(event.startMicros, true)}</span>
                    <span class="text-faint">{event.name}, {Math.round(event.durationMicros / 1000)} ms</span>
                    <span class="text-sky tabular-nums">{formatBytes(Math.max(0, event.freed))}</span>
                </button>
            {/each}
            {#if !pickedGc && listed.length > 6}
                <p class="px-2 text-xs text-faint">and {listed.length - 6} more</p>
            {/if}
        </div>
    {:else if hover}
        <div class="pointer-events-none absolute top-0 rounded-md border border-line-strong bg-raised px-3 py-2 text-[0.8125rem] tabular-nums" style={place(x(hover.time))}>
            <p class="font-semibold text-text">{formatBytes(hover.used)} used</p>
            <p class="text-xs text-faint">at {(hover.time / 1_000_000).toFixed(1)}s</p>
        </div>
    {/if}
</div>
