import type { Network, PacketDirection } from "@/lib/report/sections/network";
import type { ClassShares } from "./class-shares";
import { inRange, type TimeRange } from "./time-range";

export interface TrafficPoint {
    time: number;
    sent: number;
    received: number;
    connections: number;
}

export interface RegionTraffic {
    handle: number;
    sent: number;
    received: number;
    connections: number;
}

export function trafficPoints({ totals }: Network, intervalMicros: number, durationMicros: number): TrafficPoint[] {
    const quiet = { sent: 0, received: 0, connections: 0 };
    const points: TrafficPoint[] = [];
    let last = 0;
    for (let i = 0; i < totals.count; i++) {
        const time = totals.timeMicros[i];
        const gap = time - last > intervalMicros * 2;
        if (gap) points.push({ time: last + intervalMicros, ...quiet }, { time: time - intervalMicros, ...quiet });
        const seconds = (gap ? intervalMicros : time - last) / 1_000_000;
        points.push({ time, sent: Math.round(totals.bytesOut[i] / seconds), received: Math.round(totals.bytesIn[i] / seconds), connections: totals.connections[i] });
        last = time;
    }
    if (durationMicros - last > intervalMicros * 2) points.push({ time: last + intervalMicros, ...quiet }, { time: durationMicros, ...quiet });
    return points;
}

export function packetShares({ packetTypes, rows }: Network, direction: PacketDirection, range?: TimeRange): ClassShares {
    const byName = new Map<string, number>();
    let total = 0;
    for (let i = 0; i < rows.count; i++) {
        if (!inRange(range, rows.timeMicros[i])) continue;
        for (let j = rows.typeStart[i]; j < rows.typeStart[i + 1]; j++) {
            const type = packetTypes[rows.typeId[j]];
            if (type?.direction !== direction) continue;
            byName.set(type.name, (byName.get(type.name) ?? 0) + rows.typeCount[j]);
            total += rows.typeCount[j];
        }
    }
    return { total, classes: [...byName].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value) };
}

export function regionTraffic({ rows }: Network, range?: TimeRange): RegionTraffic[] {
    const regions = new Map<number, RegionTraffic>();
    for (let i = 0; i < rows.count; i++) {
        if (!inRange(range, rows.timeMicros[i])) continue;
        const handle = rows.handle[i];
        const region = regions.get(handle) ?? { handle, sent: 0, received: 0, connections: 0 };
        region.sent += rows.bytesOut[i];
        region.received += rows.bytesIn[i];
        region.connections = Math.max(region.connections, rows.connections[i]);
        regions.set(handle, region);
    }
    return [...regions.values()].sort((a, b) => b.sent - a.sent);
}
