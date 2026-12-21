import { GLOBAL_HANDLE, type Timeline } from "@/lib/report/sections/timeline";
import { inRange, type TimeRange } from "./time-range";

export interface RegionStats {
    handle: number;
    world?: number;
    tps: number;
    average: number;
    p95: number;
    longest: number;
    slow: number;
    peaks: number[];
}

export function regionLabel(timeline: Timeline | undefined, handle: number): string {
    if (handle === GLOBAL_HANDLE) return "Global";
    return `${timeline?.worlds[timeline.handlesById.get(handle)?.world ?? -1]?.key ?? "Region"} #${handle}`;
}

export function regionStats({ handles, metrics }: Timeline, tickMicros: number, range?: TimeRange): RegionStats[] {
    const peaks = new Map<number, number[]>();
    for (let i = 0; i < metrics.count; i++) {
        if (!inRange(range, metrics.timeMicros[i])) continue;
        const peak = peaks.get(metrics.handle[i]);
        peaks.set(
            metrics.handle[i],
            metrics.values.map((values, m) => Math.max(values[i], peak?.[m] ?? 0))
        );
    }

    return handles
        .flatMap((handle) => {
            const times = handle.ticks.durationMicros.filter((_, i) => inRange(range, handle.ticks.startMicros[i])).sort();
            if (!times.length) return [];
            const alive = Math.min(handle.lastSeenMicros, range?.to ?? Infinity) - Math.max(handle.firstSeenMicros, range?.from ?? 0);
            return {
                handle: handle.id,
                world: handle.world,
                tps: Math.min(1_000_000 / tickMicros, times.length / (alive / 1_000_000)),
                average: times.reduce((total, micros) => total + micros, 0) / times.length,
                p95: times[Math.floor(times.length * 0.95)],
                longest: times[times.length - 1],
                slow: times.filter((micros) => micros > tickMicros).length,
                peaks: peaks.get(handle.id) ?? metrics.names.map(() => 0),
            };
        })
        .sort((a, b) => b.average - a.average);
}
