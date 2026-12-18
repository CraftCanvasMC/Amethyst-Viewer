import { NO_INDEX, type SampleSet, type Samples } from "@/lib/report/sections/samples";
import { inRange, type TimeRange } from "./time-range";

export interface ClassShares {
    total: number;
    classes: { name: string; value: number }[];
}

const PRIMITIVES: Record<string, string> = { B: "byte", C: "char", D: "double", F: "float", I: "int", J: "long", S: "short", Z: "boolean" };

export function classShares(samples: Samples, set: SampleSet, range?: TimeRange): ClassShares {
    const byIndex = new Map<number, number>();
    let total = 0;
    for (let i = 0; i < set.count; i++) {
        const value = set.value[i];
        if (value <= 0 || !inRange(range, set.timeMicros[i])) continue;
        byIndex.set(set.className[i], (byIndex.get(set.className[i]) ?? 0) + value);
        total += value;
    }

    const byName = new Map<string, number>();
    for (const [index, value] of byIndex) {
        const name = (index !== NO_INDEX && javaClassName(samples.strings[index])) || "unknown class";
        byName.set(name, (byName.get(name) ?? 0) + value);
    }
    return { total, classes: [...byName].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value) };
}

function javaClassName(name: string): string {
    let dims = 0;
    while (name[dims] === "[") dims++;
    if (dims === 0) return name;
    const element = name.slice(dims);
    const base = element.startsWith("L") && element.endsWith(";") ? element.slice(1, -1) : (PRIMITIVES[element] ?? element);
    return base + "[]".repeat(dims);
}
