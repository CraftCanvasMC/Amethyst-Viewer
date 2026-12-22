<script lang="ts">
    import { COUNTED_EVENTS, type CountedEvent, type Metric, type TimelinePoint } from "@/lib/analysis/timeline-points";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { formatDuration } from "@/lib/format";

    interface Props {
        points: TimelinePoint[];
        durationMicros: number;
        tickMicros: number;
        range?: TimeRange;
        onRange: (range: TimeRange) => void;
        segments?: { handle: number; from: number; to: number }[];
        focused?: number;
        onFocus?: (handle: number | undefined) => void;
        segmentLabel?: (handle: number) => string;
    }

    let { points, durationMicros, tickMicros, range, onRange, segments = [], focused, onFocus, segmentLabel }: Props = $props();

    interface Line {
        id: string;
        label: string;
        text: string;
        value: (point: TimelinePoint) => number;
        format: (value: number) => string;
        stroke: string;
        fill: string;
        dot: string;
        budget?: number;
    }

    const metricLines: { id: Metric; label: string; text: string; stroke: string; fill: string; dot: string }[] = [
        { id: "players", label: "Players", text: "text-mint border-mint", stroke: "stroke-mint", fill: "fill-mint/10", dot: "bg-mint" },
        { id: "entities", label: "Entities", text: "text-amber border-amber", stroke: "stroke-amber", fill: "fill-amber/10", dot: "bg-amber" },
        { id: "chunks", label: "Chunks", text: "text-sky border-sky", stroke: "stroke-sky", fill: "fill-sky/10", dot: "bg-sky" },
        { id: "regions", label: "Regions", text: "text-orange border-orange", stroke: "stroke-orange", fill: "fill-orange/10", dot: "bg-orange" },
    ];
    const eventStyles: Record<CountedEvent, { label: string; fill: string; dot: string }> = {
        create: { label: "Created", fill: "fill-mint", dot: "bg-mint" },
        merge: { label: "Merged", fill: "fill-violet-light", dot: "bg-violet-light" },
        split: { label: "Split", fill: "fill-magenta", dot: "bg-magenta" },
        destroy: { label: "Removed", fill: "fill-faint", dot: "bg-faint" },
    };

    const lineHeight = 84;
    const eventHeight = 64;
    const gap = 22;
    const left = 100;
    const right = 14;
    const top = $derived(segments.length ? 40 : 10);

    let width = $state(0);
    let hover = $state.raw<TimelinePoint>();
    let drag = $state<TimeRange>();

    const ms = (micros: number) => `${+(micros / 1000).toFixed(1)} ms`;
    const whole = (value: number) => Math.round(value).toLocaleString();

    const lines = $derived<Line[]>([{ id: "tick", label: "Tick time", text: "text-violet-light border-violet", value: (point) => point.average, format: ms, stroke: "stroke-violet", fill: "fill-violet/10", dot: "bg-violet", budget: tickMicros }, ...metricLines.filter(({ id }) => points.some((point) => !Number.isNaN(point.metrics[id]))).map((line) => ({ ...line, value: (point: TimelinePoint) => point.metrics[line.id], format: whole }))]);
    const hasEvents = $derived(points.some((point) => COUNTED_EVENTS.some((type) => point.events[type] > 0)));
    const rows = $derived([...lines.map((line, i) => ({ line, y: top + i * (lineHeight + gap), height: lineHeight })), ...(hasEvents ? [{ line: undefined, y: top + lines.length * (lineHeight + gap), height: eventHeight }] : [])]);
    const height = $derived((rows.at(-1)?.y ?? 0) + (rows.at(-1)?.height ?? 0) + 30);

    const step = $derived(points.length > 1 ? points[1].time - points[0].time : Math.max(1, durationMicros));
    const start = $derived(points[0]?.time ?? 0);
    const end = $derived((points.at(-1)?.time ?? 0) + step);
    const x = (micros: number) => left + ((micros - start) / (end - start)) * (width - left - right);

    function highest(line: Line) {
        let top = 0;
        for (const point of points) {
            const value = line.value(point);
            if (!Number.isNaN(value)) top = Math.max(top, value);
        }
        if (line.budget !== undefined && line.budget <= top * 1.5) top = Math.max(top, line.budget);
        return niceTop(top);
    }

    function niceTop(value: number) {
        if (value <= 0) return 1;
        const power = 10 ** Math.floor(Math.log10(value));
        return ([1, 2, 2.5, 5, 10].find((nice) => nice * power >= value) ?? 10) * power;
    }

    function path(line: Line, y: number, h: number, top: number) {
        let d = "";
        let open = false;
        for (const point of points) {
            const value = line.value(point);
            if (Number.isNaN(value)) {
                open = false;
                continue;
            }
            d += `${open ? "L" : "M"}${x(point.time + step / 2)},${y + (1 - value / top) * h}`;
            open = true;
        }
        return d;
    }

    function area(line: Line, y: number, h: number, top: number) {
        const segments: string[] = [];
        let run: string[] = [];
        let first = 0;
        let last = 0;
        const close = () => {
            if (run.length) segments.push(`M${first},${y + h}${run.join("")}L${last},${y + h}Z`);
            run = [];
        };
        for (const point of points) {
            const value = line.value(point);
            if (Number.isNaN(value)) {
                close();
                continue;
            }
            const px = x(point.time + step / 2);
            if (!run.length) first = px;
            last = px;
            run.push(`L${px},${y + (1 - value / top) * h}`);
        }
        close();
        return segments.join("");
    }

    const eventTop = $derived(niceTop(Math.max(1, ...points.map((point) => COUNTED_EVENTS.reduce((total, type) => total + point.events[type], 0)))));

    const xTicks = $derived.by(() => {
        const from = start / 1_000_000;
        const to = end / 1_000_000;
        const size = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600].find((s) => (to - from) / s <= (width - left) / 100) ?? 3600;
        const ticks: number[] = [];
        for (let second = Math.ceil(from / size) * size; second <= to; second += size) ticks.push(second);
        return ticks;
    });

    const dragged = $derived(drag && Math.abs(x(drag.to) - x(drag.from)) > 5 ? { from: Math.min(drag.from, drag.to), to: Math.max(drag.from, drag.to) } : undefined);
    const band = $derived.by(() => {
        const picked = dragged ?? range;
        if (!picked || picked.to < start || picked.from > end) return undefined;
        return { from: Math.max(start, picked.from), to: Math.min(end, picked.to) };
    });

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
        else hover = points[Math.min(points.length - 1, Math.max(0, Math.floor((time - start) / step)))];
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
    {#if width > 0 && points.length}
        {#each rows as { line, y, height: h } (line?.id ?? "events")}
            <span class="pointer-events-none absolute left-0 -translate-y-1/2 border-b-2 pb-0.5 text-[0.8125rem] font-medium {line?.text ?? 'border-violet-light text-violet-light'}" style:top="{y + h / 2}px">{line?.label ?? "Changes"}</span>
        {/each}
    {/if}
    {#if width > 0 && points.length}
        <svg aria-label="Timeline" class="block cursor-crosshair touch-none select-none" {height} onpointercancel={() => (drag = undefined)} onpointerdown={onPointerDown} onpointerleave={() => (hover = undefined)} onpointermove={onPointerMove} onpointerup={onPointerUp} role="img" {width}>
            {#each rows as { line, y, height: h } (line?.id ?? "events")}
                {@const top = line ? highest(line) : eventTop}
                <line class="stroke-line" x1={left} x2={width - right} y1={y + h} y2={y + h} />
                {#if line?.id === "tick"}
                    <line class="stroke-line-strong" stroke-dasharray="4 4" x1={left} x2={width - right} y1={y} y2={y} />
                {/if}
                <text class="fill-faint text-[0.6875rem]" dominant-baseline="middle" text-anchor="end" x={left - 10} {y}>{line ? line.format(top) : top}</text>
                <text class="fill-faint text-[0.6875rem]" dominant-baseline="middle" text-anchor="end" x={left - 10} y={y + h}>0</text>
                {#if line}
                    <path class={line.fill} d={area(line, y, h, top)} />
                    <path class={line.stroke} d={path(line, y, h, top)} fill="none" stroke-linejoin="round" stroke-width="1.75" />
                    {#if line.budget !== undefined && line.budget <= top}
                        <line class="stroke-magenta" stroke-dasharray="6 4" stroke-width="2" x1={left} x2={width - right} y1={y + (1 - line.budget / top) * h} y2={y + (1 - line.budget / top) * h} />
                    {/if}
                {:else}
                    {@const barWidth = Math.max(1, x(step) - x(0) - 1)}
                    {#each points as point (point.time)}
                        {@const stack = COUNTED_EVENTS.reduce<{ type: CountedEvent; from: number; to: number }[]>((list, type) => [...list, { type, from: list.at(-1)?.to ?? 0, to: (list.at(-1)?.to ?? 0) + point.events[type] }], [])}
                        {#each stack.filter(({ from, to }) => to > from) as part (part.type)}
                            <rect class={eventStyles[part.type].fill} height={((part.to - part.from) / top) * h} width={barWidth} x={x(point.time)} y={y + h - (part.to / top) * h} />
                        {/each}
                    {/each}
                {/if}
            {/each}

            {#each xTicks as tick (tick)}
                <text class="fill-faint text-[0.75rem]" text-anchor="middle" x={x(tick * 1_000_000)} y={height - 8}>{formatDuration(tick * 1000)}</text>
            {/each}

            {#if focused !== undefined}
                {#each segments.filter((segment) => segment.handle !== focused).map((segment) => ({ from: Math.max(start, segment.from), to: Math.min(end, segment.to) })) as dim, i (i)}
                    <rect class="fill-panel" height={height - top - 30} opacity="0.8" width={Math.max(0, x(dim.to) - x(dim.from))} x={x(dim.from)} y={top} />
                {/each}
            {/if}

            {#if band}
                <rect class="fill-mint/10" height={height - top - 30} width={Math.max(1, x(band.to) - x(band.from))} x={x(band.from)} y={top} />
                <line class="stroke-mint" x1={x(band.from)} x2={x(band.from)} y1={top} y2={height - 30} />
                <line class="stroke-mint" x1={x(band.to)} x2={x(band.to)} y1={top} y2={height - 30} />
            {/if}

            {#if hover}
                <line class="stroke-muted" x1={x(hover.time + step / 2)} x2={x(hover.time + step / 2)} y1={top} y2={height - 30} />
            {/if}
        </svg>
    {/if}

    {#if width > 0 && points.length}
        {#each segments as segment, i (i)}
            {@const active = segment.handle === focused}
            <button aria-label="{active ? 'Show every region here' : 'Only show this region'}{segmentLabel ? `, ${segmentLabel(segment.handle)}` : ''}" aria-pressed={active} class="absolute top-2 size-4 -translate-x-1/2 cursor-pointer rounded-full border-2 transition-all hover:scale-125 {active ? 'border-text bg-sky shadow-[0_0_0_4px] shadow-sky/30' : focused === undefined ? 'border-sky bg-sky/70' : 'border-sky/50 bg-sky/20'}" onclick={() => onFocus?.(active ? undefined : segment.handle)} style:left="{x((segment.from + segment.to) / 2)}px" title={segmentLabel?.(segment.handle)} type="button"></button>
        {/each}
    {/if}

    {#if hover}
        <div class="pointer-events-none absolute top-0 z-20 min-w-44 rounded-lg border border-line-strong bg-card px-3 py-2 text-[0.8125rem] shadow-lg shadow-black/40" style={place(x(hover.time + step / 2))}>
            <p class="mb-1 text-faint">{formatDuration(hover.time / 1000)} - {formatDuration((hover.time + step) / 1000)}</p>
            {#each lines as line (line.id)}
                {@const value = line.value(hover)}
                <p class="flex items-center gap-2"><span class="size-2 rounded-full {line.dot}"></span><span class="text-muted">{line.label}</span><span class="ml-auto pl-4 text-text tabular-nums">{Number.isNaN(value) ? "–" : line.format(value)}</span></p>
                {#if line.id === "tick" && !Number.isNaN(hover.longest)}
                    <p class="flex items-center gap-2 pl-4"><span class="text-faint">Longest</span><span class="ml-auto pl-4 text-muted tabular-nums">{ms(hover.longest)}</span></p>
                {/if}
            {/each}
            {#each COUNTED_EVENTS.filter((type) => hover!.events[type] > 0) as type (type)}
                <p class="flex items-center gap-2"><span class="size-2 rounded-xs {eventStyles[type].dot}"></span><span class="text-muted">{eventStyles[type].label}</span><span class="ml-auto pl-4 text-text tabular-nums">{hover.events[type]}</span></p>
            {/each}
        </div>
    {/if}

    {#if hasEvents}
        <p class="mt-1 flex flex-wrap gap-x-4 gap-y-1 pl-25 text-xs text-faint">
            {#each COUNTED_EVENTS as type (type)}
                <span class="flex items-center gap-1.5"><span class="size-2 rounded-xs {eventStyles[type].dot}"></span>{eventStyles[type].label}</span>
            {/each}
        </p>
    {/if}
</div>
