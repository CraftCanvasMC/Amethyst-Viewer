import { fromBinary } from "@bufbuild/protobuf";

import { GcSchema } from "@/gen/gc_pb";

import { defineSection } from "../section";

export interface GcPool {
    name: string;
    before: number;
    after: number;
}

export interface GcEvent {
    id: number;
    startMicros: number;
    durationMicros: number;
    name: string;
    action: string;
    cause: string;
    heapBefore: number;
    heapAfter: number;
    freed: number;
    pools: GcPool[];
}

export interface Gc {
    events: GcEvent[];
}

export const gcSection = defineSection("gc", (data): Gc => {
    const raw = fromBinary(GcSchema, data);
    const events = raw.events.map((event): GcEvent => ({
        id: Number(event.id),
        startMicros: Number(event.startMicros),
        durationMicros: Number(event.durationMicros),
        name: event.name,
        action: event.action,
        cause: event.cause,
        heapBefore: Number(event.heapBefore),
        heapAfter: Number(event.heapAfter),
        freed: Number(event.heapBefore - event.heapAfter),
        pools: event.pools.map((pool) => ({ name: pool.name, before: Number(pool.before), after: Number(pool.after) })),
    }));
    events.sort((a, b) => a.startMicros - b.startMicros);
    return { events };
});
