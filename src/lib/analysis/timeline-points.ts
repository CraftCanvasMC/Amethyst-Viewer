import { GLOBAL_HANDLE, type RegionEventType, type Timeline } from "@/lib/report/sections/timeline";
import type { TimeRange } from "./time-range";

export const COUNTED_EVENTS = ["create", "merge", "split", "destroy"] as const satisfies readonly RegionEventType[];
export type CountedEvent = (typeof COUNTED_EVENTS)[number];

export const METRICS = ["players", "entities", "chunks", "regions"] as const;
export type Metric = (typeof METRICS)[number];

export interface TimelinePoint {
    time: number;
    ticks: number;
    average: number;
    longest: number;
    metrics: Record<Metric, number>;
    events: Record<CountedEvent, number>;
}

export function timelinePoints(timeline: Timeline, span: TimeRange, size: number, handle?: number): TimelinePoint[] {
    const count = Math.max(1, Math.ceil((span.to - span.from) / size));
    const points: TimelinePoint[] = Array.from({ length: count }, (_, i) => ({
        time: span.from + i * size,
        ticks: 0,
        average: NaN,
        longest: NaN,
        metrics: { players: NaN, entities: NaN, chunks: NaN, regions: NaN },
        events: { create: 0, merge: 0, split: 0, destroy: 0 },
    }));
    const inside = (micros: number) => micros >= span.from && micros <= span.to;
    const bucket = (micros: number) => Math.min(count - 1, Math.max(0, Math.floor((micros - span.from) / size)));

    const tickHandles = handle === undefined ? timeline.handles : timeline.handles.filter((other) => other.id === handle);
    const totals = new Float64Array(count);
    for (const { ticks } of tickHandles) {
        for (let i = 0; i < ticks.count; i++) {
            if (!inside(ticks.startMicros[i])) continue;
            const point = points[bucket(ticks.startMicros[i])];
            const duration = ticks.durationMicros[i];
            point.ticks++;
            totals[bucket(ticks.startMicros[i])] += duration;
            point.longest = Number.isNaN(point.longest) ? duration : Math.max(point.longest, duration);
        }
    }
    for (let i = 0; i < count; i++) if (points[i].ticks) points[i].average = totals[i] / points[i].ticks;

    const { metrics } = timeline;
    const column = (name: string) => metrics.names.indexOf(name);
    const columns = { players: column("players"), entities: column("entities"), chunks: column("chunks"), regions: column("regions") };
    const region = handle !== undefined && handle !== GLOBAL_HANDLE ? timeline.handlesById.get(handle) : undefined;
    const latest = new Map<number, number>();
    let row = 0;
    for (const point of points) {
        const end = point.time + size;
        for (; row < metrics.count && metrics.timeMicros[row] < end; row++) latest.set(metrics.handle[row], row);
        for (const metric of METRICS) {
            const index = columns[metric];
            if (index < 0) continue;
            const values = metrics.values[index];
            if (metric === "regions") {
                const global = latest.get(GLOBAL_HANDLE);
                if (!region && global !== undefined) point.metrics.regions = values[global];
                continue;
            }
            if (region) {
                const own = latest.get(region.id);
                if (own !== undefined && region.firstSeenMicros < end && region.lastSeenMicros >= point.time) point.metrics[metric] = values[own];
                continue;
            }
            let sum = 0;
            let seen = false;
            for (const [id, at] of latest) {
                if (id === GLOBAL_HANDLE) continue;
                const alive = timeline.handlesById.get(id);
                if (alive && (alive.firstSeenMicros >= end || alive.lastSeenMicros < point.time)) continue;
                sum += values[at];
                seen = true;
            }
            if (seen || latest.size) point.metrics[metric] = sum;
        }
    }

    for (const event of timeline.events) {
        if (!(COUNTED_EVENTS as readonly string[]).includes(event.type) || !inside(event.timeMicros)) continue;
        if (region && event.handle !== region.id && !event.related.includes(region.id)) continue;
        points[bucket(event.timeMicros)].events[event.type as CountedEvent]++;
    }

    return points;
}
