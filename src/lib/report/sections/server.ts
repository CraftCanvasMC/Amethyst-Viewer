import { fromBinary } from "@bufbuild/protobuf";

import { ServerSchema, type ServerSample } from "@/gen/server_pb";

import { defineSection } from "../section";

export interface NamedSeries {
    name: string;
    values: Float64Array;
}

export interface MemoryPoolSeries {
    name: string;
    used: Float64Array;
    committed: Float64Array;
}

export interface ServerSamples {
    count: number;
    timeMicros: Float64Array;
    processCpu: Float64Array;
    systemCpu: Float64Array;
    heapUsed: Float64Array;
    heapCommitted: Float64Array;
    heapMax: Float64Array;
    nonHeapUsed: Float64Array;
    allocated: Float64Array;
    threadCount: Float64Array;
    daemonThreadCount: Float64Array;
    physicalFree: Float64Array;
    loadAverage: Float64Array;
    gcCount: Float64Array;
    gcTimeMs: Float64Array;
    memoryPools: MemoryPoolSeries[];
    platformMetrics: NamedSeries[];
}

export const serverSection = defineSection("server", (data): ServerSamples => {
    const raw = fromBinary(ServerSchema, data);
    const rows = raw.samples.toSorted((a, b) => Number(a.timeMicros - b.timeMicros));
    const column = (read: (row: ServerSample) => bigint | number) => Float64Array.from(rows, (row) => Number(read(row)));
    const known = (read: (row: ServerSample) => bigint | number) =>
        Float64Array.from(rows, (row) => {
            const n = Number(read(row));
            return n < 0 ? NaN : n;
        });
    const aligned = (read: (row: ServerSample) => bigint[], index: number) => Float64Array.from(rows, (row) => (index < read(row).length ? Number(read(row)[index]) : NaN));

    return {
        count: rows.length,
        timeMicros: column((row) => row.timeMicros),
        processCpu: column((row) => row.processCpu),
        systemCpu: column((row) => row.systemCpu),
        heapUsed: column((row) => row.heapUsed),
        heapCommitted: column((row) => row.heapCommitted),
        heapMax: known((row) => row.heapMax),
        nonHeapUsed: column((row) => row.nonHeapUsed),
        allocated: column((row) => row.allocated),
        threadCount: column((row) => row.threadCount),
        daemonThreadCount: column((row) => row.daemonThreadCount),
        physicalFree: column((row) => row.physicalFree),
        loadAverage: known((row) => row.loadAverage),
        gcCount: column((row) => row.gcCount),
        gcTimeMs: column((row) => row.gcTimeMs),
        memoryPools: raw.memoryPoolNames.map((name, i) => ({
            name,
            used: aligned((row) => row.poolUsed, i),
            committed: aligned((row) => row.poolCommitted, i),
        })),
        platformMetrics: raw.platformMetricNames.map((name, i) => ({ name, values: aligned((row) => row.platformMetrics, i) })),
    };
});
