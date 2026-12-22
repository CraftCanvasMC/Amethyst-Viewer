import { FrameType, NO_INDEX, type Samples, type SampleSet } from "@/lib/report/sections/samples";

export type SampleKind = "wall" | "cpu" | "allocation" | "lock";

export type MergeMode = "method" | "line";

export interface CallTreeQuery {
    kind: SampleKind;
    merge?: MergeMode;
    fromMicros?: number;
    toMicros?: number;
    handle?: number;
    handles?: number[];
    threads?: number[];
    phase?: number;
    gameThreadsOnly?: boolean;
    source?: number;
    hideNative?: boolean;
}

export interface CallTree {
    kind: SampleKind;
    total: number;
    samples: number;
    count: number;
    frame: Int32Array;
    parent: Int32Array;
    totals: Float64Array;
    selfs: Float64Array;
    childStart: Uint32Array;
    children: Int32Array;
}

export const ROOT = 0;

export function buildCallTree(samples: Samples, query: CallTreeQuery): CallTree {
    const set = samples[query.kind];
    const { nodes } = samples;
    const owners = query.source === undefined ? undefined : owningFrames(samples, query.source);
    const weight = new Float64Array(nodes.count);
    let total = 0;
    let count = 0;

    for (let i = 0; i < set.count; i++) {
        if (!selected(samples, set, query, i)) continue;
        const leaf = set.stack[i];
        if (leaf === NO_INDEX || (owners && samples.frames.source[owners[leaf]] !== query.source)) continue;
        weight[leaf] += set.value[i];
        total += set.value[i];
        count++;
    }

    const subtree = Float64Array.from(weight);
    for (let n = nodes.count - 1; n >= 0; n--) {
        const parent = nodes.parent[n];
        if (parent !== NO_INDEX) subtree[parent] += subtree[n];
    }

    const keys = frameKeys(samples, query.merge ?? "method");
    const builder = new TreeBuilder(total);
    const mapped = new Int32Array(nodes.count).fill(NO_INDEX);
    const native = query.hideNative ? nativeFrames(samples) : undefined;
    for (let n = 0; n < nodes.count; n++) {
        if (subtree[n] === 0) continue;
        const frame = nodes.frame[n];
        const parent = nodes.parent[n] === NO_INDEX ? ROOT : mapped[nodes.parent[n]];
        if (parent === NO_INDEX) continue;
        if (native && frame !== NO_INDEX && native[frame]) {
            mapped[n] = parent;
            if (parent !== ROOT) builder.selfs[parent] += weight[n];
            continue;
        }
        if (owners && parent === ROOT && samples.frames.source[frame] !== query.source) {
            mapped[n] = ROOT;
            continue;
        }
        const node = builder.child(parent, frame, frame === NO_INDEX ? -1 : keys[frame]);
        mapped[n] = node;
        builder.totals[node] += subtree[n];
        builder.selfs[node] += weight[n];
    }

    return builder.finish(query.kind, count);
}

const nativeCache = new WeakMap<Samples, Uint8Array>();

export function nativeFrames(samples: Samples): Uint8Array {
    let cached = nativeCache.get(samples);
    if (!cached) {
        const { frames, strings } = samples;
        cached = new Uint8Array(frames.count);
        for (let f = 0; f < frames.count; f++) {
            const type = frames.type[f];
            const className = strings[frames.className[f]] ?? "";
            cached[f] = type === FrameType.native || type === FrameType.cpp || type === FrameType.kernel || className === "" || /\.so(\.\d+)*$/.test(className) ? 1 : 0;
        }
        nativeCache.set(samples, cached);
    }
    return cached;
}

function owningFrames({ nodes, frames }: Samples, source: number): Int32Array {
    const owners = new Int32Array(nodes.count);
    for (let n = 0; n < nodes.count; n++) {
        const caller = nodes.parent[n] === NO_INDEX ? NO_INDEX : owners[nodes.parent[n]];
        owners[n] = caller === NO_INDEX && frames.source[nodes.frame[n]] === source ? nodes.frame[n] : caller;
    }
    return owners;
}

function selected(samples: Samples, set: SampleSet, query: CallTreeQuery, i: number): boolean {
    if (query.fromMicros !== undefined && set.timeMicros[i] < query.fromMicros) return false;
    if (query.toMicros !== undefined && set.timeMicros[i] >= query.toMicros) return false;
    if (query.handle !== undefined && set.handle[i] !== query.handle) return false;
    if (query.handles && !query.handles.includes(set.handle[i])) return false;
    if (query.threads && !query.threads.includes(set.thread[i])) return false;
    if (query.phase !== undefined && set.phase[i] !== query.phase) return false;
    if (query.gameThreadsOnly ?? true) {
        const thread = samples.threads[set.thread[i]];
        if (!thread?.game) return false;
    }
    return true;
}

const keyCache = new WeakMap<Samples, Record<MergeMode, Int32Array>>();

function frameKeys(samples: Samples, merge: MergeMode): Int32Array {
    let cached = keyCache.get(samples);
    if (!cached) {
        const { frames } = samples;
        const method = new Int32Array(frames.count);
        const ids = new Map<string, number>();
        for (let f = 0; f < frames.count; f++) {
            const key = `${frames.className[f]}:${frames.methodName[f]}:${frames.signature[f]}:${frames.source[f]}`;
            let id = ids.get(key);
            if (id === undefined) {
                id = ids.size;
                ids.set(key, id);
            }
            method[f] = id;
        }
        cached = { method, line: Int32Array.from({ length: frames.count }, (_, f) => f) };
        keyCache.set(samples, cached);
    }
    return cached[merge];
}

class TreeBuilder {
    frame = new Int32Array(1024);
    parent = new Int32Array(1024);
    totals = new Float64Array(1024);
    selfs = new Float64Array(1024);
    length = 0;
    private readonly lookup = new Map<string, number>();

    constructor(total: number) {
        this.add(NO_INDEX, NO_INDEX);
        this.totals[ROOT] = total;
    }

    child(parent: number, frame: number, key: number): number {
        const lookupKey = `${parent}:${key}`;
        const known = this.lookup.get(lookupKey);
        if (known !== undefined) return known;
        const node = this.add(frame, parent);
        this.lookup.set(lookupKey, node);
        return node;
    }

    finish(kind: SampleKind, samples: number): CallTree {
        const count = this.length;
        const frame = this.frame.slice(0, count);
        const parent = this.parent.slice(0, count);
        const totals = this.totals.slice(0, count);
        const selfs = this.selfs.slice(0, count);

        const childStart = new Uint32Array(count + 1);
        for (let n = 1; n < count; n++) childStart[parent[n] + 1]++;
        for (let n = 0; n < count; n++) childStart[n + 1] += childStart[n];
        const children = new Int32Array(Math.max(0, count - 1));
        const fill = childStart.slice(0, count);
        for (let n = 1; n < count; n++) children[fill[parent[n]]++] = n;
        for (let n = 0; n < count; n++) {
            const list = children.subarray(childStart[n], childStart[n + 1]);
            list.sort((a, b) => totals[b] - totals[a]);
        }

        return { kind, total: totals[ROOT], samples, count, frame, parent, totals, selfs, childStart, children };
    }

    private add(frame: number, parent: number): number {
        if (this.length === this.frame.length) {
            const size = this.length * 2;
            this.frame = grow(this.frame, new Int32Array(size));
            this.parent = grow(this.parent, new Int32Array(size));
            this.totals = grow(this.totals, new Float64Array(size));
            this.selfs = grow(this.selfs, new Float64Array(size));
        }
        const node = this.length++;
        this.frame[node] = frame;
        this.parent[node] = parent;
        return node;
    }
}

function grow<T extends Int32Array | Float64Array>(from: T, to: T): T {
    to.set(from);
    return to;
}

export function frameLabel(samples: Samples, frame: number, merge: MergeMode = "method"): string {
    if (frame === NO_INDEX) return "(unknown)";
    const { frames, strings } = samples;
    const className = strings[frames.className[frame]] ?? "";
    const method = strings[frames.methodName[frame]] ?? "?";
    const name = className === "" ? method : `${className}.${method}`;
    return merge === "line" && frames.line[frame] > 0 ? `${name}:${frames.line[frame]}` : name;
}
