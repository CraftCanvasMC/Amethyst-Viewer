import { fromBinary } from "@bufbuild/protobuf";

import { NetworkSchema, PacketType_Direction } from "@/gen/network_pb";

import { defineSection } from "../section";

export const NO_HANDLE = -1;

export type PacketDirection = "in" | "out" | "unknown";

export interface PacketType {
    name: string;
    direction: PacketDirection;
}

export interface NetworkRows {
    count: number;
    timeMicros: Float64Array;
    handle: Float64Array;
    bytesIn: Float64Array;
    bytesOut: Float64Array;
    packetsIn: Float64Array;
    packetsOut: Float64Array;
    connections: Float64Array;
    typeStart: Uint32Array;
    typeId: Int32Array;
    typeCount: Float64Array;
}

export interface NetworkTotals {
    count: number;
    timeMicros: Float64Array;
    bytesIn: Float64Array;
    bytesOut: Float64Array;
    packetsIn: Float64Array;
    packetsOut: Float64Array;
    connections: Float64Array;
}

export interface Network {
    packetTypes: PacketType[];
    rows: NetworkRows;
    totals: NetworkTotals;
    typeTotals: Float64Array;
}

export const networkSection = defineSection("network", (data): Network => {
    const raw = fromBinary(NetworkSchema, data);
    const packetTypes = raw.packetTypes.map((type): PacketType => ({ name: type.name, direction: direction(type.direction) }));
    const samples = raw.samples.toSorted((a, b) => Number(a.timeMicros - b.timeMicros));
    const n = samples.length;

    const typeStart = new Uint32Array(n + 1);
    for (let i = 0; i < n; i++) typeStart[i + 1] = typeStart[i] + Math.min(samples[i].type.length, samples[i].typeCount.length);
    const typeId = new Int32Array(typeStart[n]);
    const typeCount = new Float64Array(typeStart[n]);
    const typeTotals = new Float64Array(packetTypes.length);

    const rows: NetworkRows = {
        count: n,
        timeMicros: new Float64Array(n),
        handle: new Float64Array(n),
        bytesIn: new Float64Array(n),
        bytesOut: new Float64Array(n),
        packetsIn: new Float64Array(n),
        packetsOut: new Float64Array(n),
        connections: new Float64Array(n),
        typeStart,
        typeId,
        typeCount,
    };

    for (let i = 0; i < n; i++) {
        const sample = samples[i];
        rows.timeMicros[i] = Number(sample.timeMicros);
        rows.handle[i] = Number(sample.handle);
        rows.bytesIn[i] = Number(sample.bytesIn);
        rows.bytesOut[i] = Number(sample.bytesOut);
        rows.packetsIn[i] = Number(sample.packetsIn);
        rows.packetsOut[i] = Number(sample.packetsOut);
        rows.connections[i] = sample.connections;
        for (let j = typeStart[i], k = 0; j < typeStart[i + 1]; j++, k++) {
            const id = sample.type[k];
            const count = Number(sample.typeCount[k]);
            typeId[j] = id;
            typeCount[j] = count;
            if (id >= 0 && id < typeTotals.length) typeTotals[id] += count;
        }
    }

    return { packetTypes, rows, totals: totals(rows), typeTotals };
});

function direction(value: PacketType_Direction): PacketDirection {
    switch (value) {
        case PacketType_Direction.INBOUND:
            return "in";
        case PacketType_Direction.OUTBOUND:
            return "out";
        default:
            return "unknown";
    }
}

function totals(rows: NetworkRows): NetworkTotals {
    let intervals = 0;
    for (let i = 0; i < rows.count; i++) if (i === 0 || rows.timeMicros[i] !== rows.timeMicros[i - 1]) intervals++;

    const out: NetworkTotals = {
        count: intervals,
        timeMicros: new Float64Array(intervals),
        bytesIn: new Float64Array(intervals),
        bytesOut: new Float64Array(intervals),
        packetsIn: new Float64Array(intervals),
        packetsOut: new Float64Array(intervals),
        connections: new Float64Array(intervals),
    };
    let t = -1;
    for (let i = 0; i < rows.count; i++) {
        if (i === 0 || rows.timeMicros[i] !== rows.timeMicros[i - 1]) {
            t++;
            out.timeMicros[t] = rows.timeMicros[i];
        }
        out.bytesIn[t] += rows.bytesIn[i];
        out.bytesOut[t] += rows.bytesOut[i];
        out.packetsIn[t] += rows.packetsIn[i];
        out.packetsOut[t] += rows.packetsOut[i];
        out.connections[t] += rows.connections[i];
    }
    return out;
}
