import { NO_INDEX, type Samples, type SampleSet } from "@/lib/report/sections/samples";
import { poolName } from "./threads";
import { inRange, type TimeRange } from "./time-range";

export interface SourceShares {
    total: number;
    spent: number;
    sources: Float64Array;
    frames: Float64Array;
}

export function isModded({ sources }: Samples): boolean {
    return sources.some(({ kind }) => kind === "mod");
}

export function sourceShares(samples: Samples, set: SampleSet, range?: TimeRange): SourceShares {
    const { nodes } = samples;
    const weight = new Float64Array(nodes.count);
    const sources = new Float64Array(samples.sources.length);
    const frames = new Float64Array(samples.frames.count);
    let total = 0;
    let spent = 0;
    for (let i = 0; i < set.count; i++) {
        if (!inRange(range, set.timeMicros[i])) continue;
        total += set.value[i];
        if (set.stack[i] !== NO_INDEX) weight[set.stack[i]] += set.value[i];
    }
    for (let leaf = 0; leaf < nodes.count; leaf++) {
        if (weight[leaf] === 0) continue;
        const owners = new Map<number, number>();
        for (let n = leaf; n !== NO_INDEX; n = nodes.parent[n]) {
            const source = samples.frames.source[nodes.frame[n]];
            const kind = samples.sources[source]?.kind;
            if (kind && kind !== "internals") owners.set(source, nodes.frame[n]);
        }
        if (owners.size) spent += weight[leaf];
        for (const [source, frame] of owners) {
            sources[source] += weight[leaf];
            frames[frame] += weight[leaf];
        }
    }
    return { total, spent, sources, frames };
}

export interface SourceThread {
    thread: number;
    value: number;
}

export function sourceThreads(samples: Samples, set: SampleSet, source: number, range?: TimeRange): SourceThread[] {
    const { nodes, frames } = samples;
    const through = new Uint8Array(nodes.count);
    for (let n = 0; n < nodes.count; n++) {
        const parent = nodes.parent[n];
        through[n] = (parent !== NO_INDEX && through[parent]) || frames.source[nodes.frame[n]] === source ? 1 : 0;
    }
    const byThread = new Map<number, number>();
    for (let i = 0; i < set.count; i++) {
        const leaf = set.stack[i];
        if (leaf === NO_INDEX || !through[leaf] || !inRange(range, set.timeMicros[i])) continue;
        byThread.set(set.thread[i], (byThread.get(set.thread[i]) ?? 0) + set.value[i]);
    }
    return [...byThread].map(([thread, value]) => ({ thread, value })).sort((a, b) => b.value - a.value);
}

export function threadTotals(samples: Samples, set: SampleSet, range?: TimeRange): Float64Array {
    const totals = new Float64Array(samples.threads.length);
    for (let i = 0; i < set.count; i++) {
        if (inRange(range, set.timeMicros[i])) totals[set.thread[i]] += set.value[i];
    }
    return totals;
}

export interface SourceThreadGroup {
    name: string;
    threads: SourceThread[];
    value: number;
    game: boolean;
}

export function threadGroups(samples: Samples, threads: SourceThread[]): SourceThreadGroup[] {
    const groups = new Map<string, SourceThreadGroup>();
    for (const entry of threads) {
        const thread = samples.threads[entry.thread];
        const name = poolName(thread?.name ?? `Thread ${entry.thread}`);
        const group = groups.get(name) ?? { name, threads: [], value: 0, game: false };
        group.threads.push(entry);
        group.value += entry.value;
        group.game ||= thread?.game ?? false;
        groups.set(name, group);
    }
    return [...groups.values()].sort((a, b) => b.value - a.value);
}
