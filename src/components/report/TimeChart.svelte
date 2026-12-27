<script lang="ts" module>
    export interface ChartSeries<Point> {
        value: (point: Point) => number;
        stroke: string;
        dot: string;
        fill?: string;
        right?: boolean;
    }
</script>

<script lang="ts" generics="Point extends { time: number }">
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { formatDuration } from "@/lib/format";
    import type { Snippet } from "svelte";

    interface Props {
        label: string;
        points: Point[];
        series: ChartSeries<Point>[];
        format: (value: number) => string;
        formatRight?: (value: number) => string;
        durationMicros: number;
        startMicros?: number;
        smallestStep?: number;
        line?: number;
        range?: TimeRange;
        onRange: (range: TimeRange) => void;
        tooltip: Snippet<[Point]>;
    }

    let { label, points, series, format, formatRight = String, durationMicros, startMicros, smallestStep = 1, line, range, onRange, tooltip }: Props = $props();

    const height = 220;
    const left = 76;
    const leftSeries = $derived(series.filter((item) => !item.right));
    const rightSeries = $derived(series.filter((item) => item.right));
    const right = $derived(rightSeries.length ? 56 : 14);

    let width = $state(0);
    let hover = $state.raw<Point>();
    let drag = $state<TimeRange>();

    const start = $derived(startMicros ?? Math.floor(points[0].time / 1_000_000) * 1_000_000);
    const end = $derived(Math.max(durationMicros, points[points.length - 1].time, start + 1));
    const dataHighest = $derived(peak(leftSeries));
    const shownLine = $derived(line !== undefined && line <= dataHighest * 1.5 ? line : undefined);
    const highest = $derived(Math.max(dataHighest, shownLine ?? 0));

    const yStep = $derived.by(() => {
        let step = smallestStep;
        while (step * 4 < highest) step *= 2;
        return step;
    });
    const yTop = $derived(leftSeries.length ? Math.max(yStep, Math.ceil(highest / yStep) * yStep) : 4 * yStep);
    const yTicks = $derived(Array.from({ length: yTop / yStep + 1 }, (_, i) => i * yStep));

    const rightHighest = $derived(peak(rightSeries));
    const rightStep = $derived.by(() => {
        const intervals = yTicks.length - 1;
        for (let scale = 1; ; scale *= 10) {
            const step = [1, 2, 5].map((n) => n * scale).find((n) => n * intervals >= rightHighest);
            if (step) return step;
        }
    });
    const rightTop = $derived(rightStep * (yTicks.length - 1));

    function peak(list: ChartSeries<Point>[]) {
        return points.reduce((highest, point) => Math.max(highest, ...list.map((item) => item.value(point))), 0);
    }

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
    const y = (value: number, item?: ChartSeries<Point>) => 8 + (1 - value / (item?.right ? rightTop : yTop)) * (height - 8);

    const trace = (item: ChartSeries<Point>) => points.map((point, i) => `${i ? "L" : "M"}${x(point.time)},${y(item.value(point), item)}`).join("");
    const paths = $derived(series.map((item) => ({ item, path: trace(item) })));
    const close = $derived(`L${x(points[points.length - 1].time)},${y(0)}L${x(points[0].time)},${y(0)}Z`);

    const dragged = $derived(drag && Math.abs(x(drag.to) - x(drag.from)) > 5 ? { from: Math.min(drag.from, drag.to), to: Math.max(drag.from, drag.to) } : undefined);
    const band = $derived(dragged ?? range);

    function timeAt(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
        return Math.min(end, Math.max(start, start + ((px - left) / (width - left - right)) * (end - start)));
    }

    function onPointerDown(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const time = timeAt(event);
        drag = { from: time, to: time };
        hover = undefined;
    }

    function onPointerMove(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        const time = timeAt(event);
        if (drag) drag.to = time;
        else hover = points.reduce((nearest, point) => (Math.abs(point.time - time) < Math.abs(nearest.time - time) ? point : nearest));
    }

    function onPointerUp() {
        if (dragged) onRange(dragged);
        drag = undefined;
    }

    function place(px: number) {
        return px < width / 2 ? `left: ${px + 12}px` : `right: ${width - px + 12}px`;
    }
</script>

<div bind:clientWidth={width} class="relative">
    {#if width > 0}
        <svg aria-label="{label} over time" class="block cursor-crosshair touch-none select-none" height={height + 32} onpointercancel={() => (drag = undefined)} onpointerdown={onPointerDown} onpointerleave={() => (hover = undefined)} onpointermove={onPointerMove} onpointerup={onPointerUp} role="img" {width}>
            {#each yTicks as tick (tick)}
                <line class="stroke-line" x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} />
                {#if leftSeries.length}
                    <text class="fill-faint text-[0.75rem]" dominant-baseline="middle" text-anchor="end" x={left - 10} y={y(tick)}>{tick ? format(tick) : "0"}</text>
                {/if}
            {/each}
            {#each yTicks as _, i (i)}
                {#if rightSeries.length}
                    <text class="fill-faint text-[0.75rem]" dominant-baseline="middle" text-anchor="start" x={width - right + 10} y={y(i * yStep)}>{i ? formatRight(i * rightStep) : "0"}</text>
                {/if}
            {/each}
            {#each xTicks as tick (tick)}
                <text class="fill-faint text-[0.75rem]" text-anchor="middle" x={x(tick * 1_000_000)} y={height + 28}>{formatDuration(tick * 1000)}</text>
            {/each}

            {#if band}
                <rect class="fill-mint/15" height={height - 8} width={Math.max(1, x(band.to) - x(band.from))} x={x(band.from)} y={8} />
                <line class="stroke-mint" x1={x(band.from)} x2={x(band.from)} y1={8} y2={height} />
                <line class="stroke-mint" x1={x(band.to)} x2={x(band.to)} y1={8} y2={height} />
            {/if}

            {#each paths as { item, path } (item)}
                {#if item.fill}
                    <path class={item.fill} d={path + close} />
                {/if}
            {/each}
            {#each paths as { item, path } (item)}
                <path class={item.stroke} d={path} fill="none" stroke-linejoin="round" stroke-width="2" />
            {/each}
            {#if shownLine !== undefined}
                <line class="stroke-magenta" stroke-dasharray="2 4" stroke-width="1.5" x1={left} x2={width - right} y1={y(shownLine)} y2={y(shownLine)} />
            {/if}

            {#if hover}
                <line class="stroke-muted" x1={x(hover.time)} x2={x(hover.time)} y1={8} y2={height} />
                {#each series as item (item)}
                    <circle class="{item.dot} stroke-panel" cx={x(hover.time)} cy={y(item.value(hover), item)} r="4" stroke-width="2" />
                {/each}
            {/if}
        </svg>
    {/if}

    {#if hover}
        <div class="pointer-events-none absolute top-0 rounded-md border border-line-strong bg-raised px-3 py-2 text-[0.8125rem] tabular-nums" style={place(x(hover.time))}>
            {@render tooltip(hover)}
            <p class="text-xs text-faint">at {(hover.time / 1_000_000).toFixed(1)}s</p>
        </div>
    {/if}
</div>
