import { NO_INDEX, type Samples, type SampleSet } from "@/lib/report/sections/samples";
import { frameLabel } from "./call-tree";
import type { ClassShares } from "./class-shares";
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

export function sourceMethods(samples: Samples, shares: SourceShares, source: number): ClassShares {
    const byName = new Map<string, number>();
    shares.frames.forEach((value, frame) => {
        if (value <= 0 || samples.frames.source[frame] !== source) return;
        const name = frameLabel(samples, frame);
        byName.set(name, (byName.get(name) ?? 0) + value);
    });
    return { total: shares.sources[source], classes: [...byName].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value) };
}
