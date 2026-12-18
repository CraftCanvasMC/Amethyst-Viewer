import type { TabId } from "@/components/report/tabs";
import { buildCallTree, frameLabel, ROOT, type SampleKind } from "@/lib/analysis/call-tree";
import type { ParsedReport } from "./report";
import type { SectionId } from "./sections";
import type { Samples } from "./sections/samples";

const LIMIT = 200;

const tabSections: Record<TabId, SectionId[]> = {
    info: ["metadata", "system", "server"],
    "call-tree": ["samples"],
    timeline: ["timeline"],
    regions: ["timeline"],
    memory: ["server", "gc"],
    network: ["network"],
    plugins: ["samples"],
    threads: ["samples"],
    configs: ["configs"],
};

export function debugDumps(report: ParsedReport, tab: TabId): { title: string; text: string }[] {
    const dumps: { title: string; text: string }[] = tabSections[tab].filter((id) => report.sections[id] !== undefined).map((id) => ({ title: id, text: dump(report.sections[id]) }));
    if (tab === "info" && report.warnings.length > 0) dumps.push({ title: "warnings", text: dump(report.warnings) });
    const samples = report.sections.samples;
    if (tab === "call-tree" && samples) {
        const trees = (["wall", "cpu", "allocation", "lock"] as SampleKind[]).map((kind) => ({ title: `${kind} call tree`, text: treeText(samples, kind) }));
        dumps.unshift(...trees);
    }
    return dumps;
}

function dump(value: unknown): string {
    return JSON.stringify(value, toPlain, 2);
}

function toPlain(_key: string, value: unknown): unknown {
    if (value instanceof Uint8Array) return `${value.length} bytes`;
    if (ArrayBuffer.isView(value)) return inline(Array.from((value as Float64Array).subarray(0, LIMIT)), (value as Float64Array).length);
    if (Array.isArray(value)) return value.every((item) => typeof item === "number") ? inline(value.slice(0, LIMIT) as number[], value.length) : cap(value);
    if (value instanceof Map) return Object.fromEntries(value);
    if (value instanceof Set) return cap([...value]);
    if (typeof value === "bigint") return value.toString();
    if (typeof value === "number" && !Number.isFinite(value)) return String(value);
    return value;
}

function inline(list: number[], length: number): string {
    return `[${list.join(", ")}${length > LIMIT ? `, … ${length - LIMIT} more` : ""}]`;
}

function cap(list: unknown[]): unknown[] {
    return list.length > LIMIT ? [...list.slice(0, LIMIT), `… ${list.length - LIMIT} more`] : list;
}

function treeText(samples: Samples, kind: SampleKind): string {
    const tree = buildCallTree(samples, { kind });
    if (tree.samples === 0) return "no samples";
    const lines = [`${tree.samples} samples, total ${tree.total}`];
    const walk = (node: number, depth: number) => {
        for (let j = tree.childStart[node]; j < tree.childStart[node + 1]; j++) {
            const child = tree.children[j];
            const share = tree.totals[child] / tree.total;
            if (share < 0.01 || lines.length > 500) return;
            const self = tree.selfs[child] / tree.total;
            lines.push(`${(share * 100).toFixed(1).padStart(5)}%  self ${(self * 100).toFixed(1).padStart(5)}%  ${String(tree.totals[child]).padStart(12)}  ${"  ".repeat(depth)}${frameLabel(samples, tree.frame[child])}`);
            walk(child, depth + 1);
        }
    };
    walk(ROOT, 0);
    return lines.join("\n");
}
