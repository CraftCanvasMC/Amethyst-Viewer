import type { GcEvent } from "@/lib/report/sections/gc";
import type { Handle } from "@/lib/report/sections/timeline";

export interface TickBucket {
    time: number;
    ticks: number;
    average: number;
    longest: number;
}

export interface SlowTick {
    handle: number;
    start: number;
    duration: number;
    gc: number;
}

export function tickBuckets({ ticks }: Handle, size: number): TickBucket[] {
    const buckets: TickBucket[] = [];
    for (let i = 0; i < ticks.count; i++) {
        const time = Math.floor(ticks.startMicros[i] / size) * size;
        let bucket = buckets[buckets.length - 1];
        if (bucket?.time !== time) buckets.push((bucket = { time, ticks: 0, average: 0, longest: 0 }));
        bucket.ticks++;
        bucket.average += (ticks.durationMicros[i] - bucket.average) / bucket.ticks;
        bucket.longest = Math.max(bucket.longest, ticks.durationMicros[i]);
    }
    return buckets;
}

export function slowestTicks(handles: Handle[], events: GcEvent[], limit: number): SlowTick[] {
    return handles
        .flatMap(({ id, ticks }) => Array.from(ticks.durationMicros, (duration, i) => ({ handle: id, start: ticks.startMicros[i], duration })))
        .sort((a, b) => b.duration - a.duration)
        .slice(0, limit)
        .map((tick) => ({ ...tick, gc: events.reduce((total, event) => total + Math.max(0, Math.min(event.startMicros + event.durationMicros, tick.start + tick.duration) - Math.max(event.startMicros, tick.start)), 0) }));
}
