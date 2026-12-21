import { fromBinary } from "@bufbuild/protobuf";

import { SampleSet_Phase, SamplesSchema, Source_Kind, type IdleRuns as RawIdleRuns, type SampleSet as RawSampleSet } from "@/gen/samples_pb";

import { defineSection } from "../section";
import { text } from "./values";

export const NO_INDEX = -1;

export const FrameType = {
    unknown: 0,
    interpreted: 1,
    jit: 2,
    inlined: 3,
    native: 4,
    cpp: 5,
    kernel: 6,
    c1: 7,
} as const;

export const Phase = {
    none: SampleSet_Phase.NONE,
    tick: SampleSet_Phase.TICK,
    tasks: SampleSet_Phase.TASKS,
} as const;

export type SourceKind = "internals" | "plugin" | "library" | "mod" | "unknown";

export interface Frames {
    count: number;
    className: Int32Array;
    methodName: Int32Array;
    signature: Int32Array;
    line: Int32Array;
    type: Uint8Array;
    source: Int32Array;
}

export interface Nodes {
    count: number;
    parent: Int32Array;
    frame: Int32Array;
}

export interface Thread {
    javaId?: number;
    nativeId: number;
    name: string;
    game: boolean;
}

export interface Source {
    name: string;
    version?: string;
    description?: string;
    authors: string[];
    kind: SourceKind;
}

export interface SampleSet {
    enabled: boolean;
    count: number;
    timeMicros: Float64Array;
    stack: Int32Array;
    thread: Int32Array;
    handle: Float64Array;
    phase: Uint8Array;
    value: Float64Array;
    className: Int32Array;
}

export interface IdleRuns {
    count: number;
    startMicros: Float64Array;
    lengthMicros: Float64Array;
    stack: Int32Array;
    thread: Int32Array;
    samples: Float64Array;
}

export interface Samples {
    strings: string[];
    frames: Frames;
    nodes: Nodes;
    threads: Thread[];
    sources: Source[];
    cpu: SampleSet;
    wall: SampleSet;
    allocation: SampleSet;
    lock: SampleSet;
    idle: IdleRuns;
}

export const samplesSection = defineSection("samples", (data): Samples => {
    const raw = fromBinary(SamplesSchema, data);
    const strings = raw.strings;
    const frameCount = raw.frameClassName.length;
    const nodeCount = raw.nodeFrame.length;
    const threads = raw.threads.map((thread): Thread => {
        const javaId = Number(thread.javaId);
        return { javaId: javaId >= 0 ? javaId : undefined, nativeId: thread.nativeId, name: thread.name, game: thread.game };
    });

    const string = index(strings.length);
    const frames: Frames = {
        count: frameCount,
        className: Int32Array.from(raw.frameClassName, string),
        methodName: Int32Array.from(raw.frameMethodName, string),
        signature: Int32Array.from(raw.frameSignature, string),
        line: Int32Array.from({ length: frameCount }, (_, i) => raw.frameLine[i] ?? 0),
        type: Uint8Array.from({ length: frameCount }, (_, i) => raw.frameType[i] ?? 0),
        source: Int32Array.from({ length: frameCount }, (_, i) => index(raw.sources.length)(raw.frameSource[i] ?? 0)),
    };

    const parent = new Int32Array(nodeCount);
    for (let n = 0; n < nodeCount; n++) {
        const p = n - (raw.nodeParentDistance[n] ?? n + 1);
        parent[n] = p >= 0 && p < n ? p : NO_INDEX;
    }
    const nodes: Nodes = { count: nodeCount, parent, frame: Int32Array.from(raw.nodeFrame, index(frameCount)) };

    const refs = { stack: index(nodeCount), thread: index(threads.length), string };
    return {
        strings,
        frames,
        nodes,
        threads,
        sources: raw.sources.map((source): Source => ({
            name: source.name,
            version: text(source.version),
            description: text(source.description),
            authors: source.authors,
            kind: sourceKind(source.kind),
        })),
        cpu: sampleSet(raw.cpu, refs),
        wall: sampleSet(raw.wall, refs),
        allocation: sampleSet(raw.allocation, refs),
        lock: sampleSet(raw.lock, refs),
        idle: idleRuns(raw.idle, refs),
    };
});

type Refs = Record<"stack" | "thread" | "string", (value: number) => number>;

function index(length: number): (value: number) => number {
    return (value) => (value >= 0 && value < length ? value : NO_INDEX);
}

function sampleSet(raw: RawSampleSet | undefined, refs: Refs): SampleSet {
    const n = raw?.timeMicrosDelta.length ?? 0;
    const set: SampleSet = {
        enabled: raw?.enabled ?? false,
        count: n,
        timeMicros: new Float64Array(n),
        stack: new Int32Array(n),
        thread: new Int32Array(n),
        handle: new Float64Array(n),
        phase: new Uint8Array(n),
        value: new Float64Array(n),
        className: new Int32Array(n),
    };
    if (!raw) return set;

    let time = 0;
    for (let i = 0; i < n; i++) {
        time += Number(raw.timeMicrosDelta[i]);
        set.timeMicros[i] = time;
        set.stack[i] = refs.stack(raw.stack[i] ?? NO_INDEX);
        set.thread[i] = refs.thread(raw.thread[i] ?? NO_INDEX);
        set.handle[i] = Number(raw.handle[i] ?? -1);
        set.phase[i] = raw.phase[i] ?? SampleSet_Phase.NONE;
        set.value[i] = Number(raw.value[i] ?? 0);
        set.className[i] = refs.string(raw.className[i] ?? NO_INDEX);
    }
    return set;
}

function idleRuns(raw: RawIdleRuns | undefined, refs: Refs): IdleRuns {
    const n = raw?.startMicrosDelta.length ?? 0;
    const runs: IdleRuns = {
        count: n,
        startMicros: new Float64Array(n),
        lengthMicros: new Float64Array(n),
        stack: new Int32Array(n),
        thread: new Int32Array(n),
        samples: new Float64Array(n),
    };
    if (!raw) return runs;

    let start = 0;
    for (let i = 0; i < n; i++) {
        start += Number(raw.startMicrosDelta[i]);
        runs.startMicros[i] = start;
        runs.lengthMicros[i] = Number(raw.lengthMicros[i] ?? 0);
        runs.stack[i] = refs.stack(raw.stack[i] ?? NO_INDEX);
        runs.thread[i] = refs.thread(raw.thread[i] ?? NO_INDEX);
        runs.samples[i] = Number(raw.samples[i] ?? 0);
    }
    return runs;
}

function sourceKind(value: Source_Kind): SourceKind {
    switch (value) {
        case Source_Kind.INTERNALS:
            return "internals";
        case Source_Kind.PLUGIN:
            return "plugin";
        case Source_Kind.LIBRARY:
            return "library";
        case Source_Kind.MOD:
            return "mod";
        default:
            return "unknown";
    }
}
