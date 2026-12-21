import { NO_INDEX, type Samples } from "@/lib/report/sections/samples";
import { frameLabel, ROOT, type CallTree } from "./call-tree";

export const SMALLEST_SHARE = 0.001;

export interface TreeRow {
    node: number;
    depth: number;
    leaf: boolean;
}

export interface FoundCalls {
    matches: Set<number>;
    open: Set<number>;
    value: number;
}

export function treeRows(tree: CallTree, open: Set<number>): TreeRow[] {
    const rows: TreeRow[] = [];
    const walk = (node: number, depth: number) => {
        for (const child of callees(tree, node)) {
            const next = callees(tree, child);
            rows.push({ node: child, depth, leaf: !next.length });
            if (open.has(child)) walk(child, next.length > 1 ? depth + 1 : depth);
        }
    };
    walk(ROOT, 0);
    return rows;
}

export function hotPath(tree: CallTree, from: number): number[] {
    const path = [from];
    let [hottest] = callees(tree, from);
    while (hottest !== undefined && tree.totals[hottest] >= tree.totals[path[path.length - 1]] * 0.9) {
        path.push(hottest);
        [hottest] = callees(tree, hottest);
    }
    return path;
}

export function findCalls(samples: Samples, tree: CallTree, needle: string): FoundCalls {
    const matches = new Set<number>();
    const open = new Set<number>();
    const inside = new Uint8Array(tree.count);
    let value = 0;
    for (let n = ROOT + 1; n < tree.count; n++) {
        const parent = tree.parent[n];
        inside[n] = inside[parent];
        if (tree.totals[n] < tree.total * SMALLEST_SHARE || !frameLabel(samples, tree.frame[n]).toLowerCase().includes(needle)) continue;
        matches.add(n);
        if (!inside[n]) value += tree.totals[n];
        inside[n] = 1;
        for (let p = parent; p !== NO_INDEX && !open.has(p); p = tree.parent[p]) open.add(p);
    }
    return { matches, open, value };
}

function callees(tree: CallTree, node: number): number[] {
    return Array.from(tree.children.subarray(tree.childStart[node], tree.childStart[node + 1])).filter((child) => tree.totals[child] >= tree.total * SMALLEST_SHARE);
}
