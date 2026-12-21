import { NO_INDEX, type Samples, type SampleSet } from "@/lib/report/sections/samples";
import { frameLabel } from "./call-tree";
import type { ClassShares } from "./class-shares";
import { inRange, type TimeRange } from "./time-range";

export interface SourceShares {
    total: number;
    sources: Float64Array;
    frames: Float64Array;
}

export function sourceShares(samples: Samples, set: SampleSet, range?: TimeRange): SourceShares {
    const owners = owningFrames(samples);
    const sources = new Float64Array(samples.sources.length);
    const frames = new Float64Array(samples.frames.count);
    let total = 0;
    for (let i = 0; i < set.count; i++) {
        if (!inRange(range, set.timeMicros[i])) continue;
        total += set.value[i];
        const frame = owners[set.stack[i]] ?? NO_INDEX;
        if (frame === NO_INDEX) continue;
        sources[samples.frames.source[frame]] += set.value[i];
        frames[frame] += set.value[i];
    }
    return { total, sources, frames };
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

function owningFrames({ nodes, frames, sources }: Samples): Int32Array {
    const owners = new Int32Array(nodes.count);
    for (let n = 0; n < nodes.count; n++) {
        const caller = nodes.parent[n] === NO_INDEX ? NO_INDEX : owners[nodes.parent[n]];
        const kind = sources[frames.source[nodes.frame[n]]]?.kind;
        owners[n] = kind === "plugin" || kind === "mod" || (kind === "library" && caller === NO_INDEX) ? nodes.frame[n] : caller;
    }
    return owners;
}
