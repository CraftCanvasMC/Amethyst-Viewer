<script lang="ts">
    // import { buildCallTree, frameLabel, ROOT, type SampleKind } from "@/lib/analysis/call-tree";
    import type { ParsedReport } from "@/lib/report/report";
    import SiteHeader from "./layout/SiteHeader.svelte";
    import ReportHeader from "./report/ReportHeader.svelte";

    interface Props {
        name: string;
        report: ParsedReport;
    }

    let { name, report }: Props = $props();

    /*
    const dump = $derived(JSON.stringify(report, toPlain, 2).replace(/\[\s+(-?[\d.e+-]+(?:,\s+-?[\d.e+-]+)*)\s+\]/g, (_, list: string) => `[${list.replace(/,\s+/g, ", ")}]`));

    const trees = $derived(report.sections.samples ? (["wall", "cpu"] as SampleKind[]).map((kind) => treeText(kind)) : []);

    function treeText(kind: SampleKind): string {
        const samples = report.sections.samples!;
        const tree = buildCallTree(samples, { kind });
        const lines = [`${kind} call tree, every game thread: ${tree.samples} samples, ${(tree.total / 1e6).toFixed(0)} ms`];
        const walk = (node: number, depth: number) => {
            for (let j = tree.childStart[node]; j < tree.childStart[node + 1]; j++) {
                const child = tree.children[j];
                const share = tree.totals[child] / tree.total;
                if (share < 0.01 || lines.length > 500) return;
                const self = tree.selfs[child] / tree.total;
                lines.push(`${(share * 100).toFixed(1).padStart(5)}%  self ${(self * 100).toFixed(1).padStart(5)}%  ${(tree.totals[child] / 1e6).toFixed(0).padStart(7)} ms  ${"  ".repeat(depth)}${frameLabel(samples, tree.frame[child])}`);
                walk(child, depth + 1);
            }
        };
        walk(ROOT, 0);
        return lines.join("\n");
    }

    function toPlain(_key: string, value: unknown): unknown {
        if (value instanceof Uint8Array) return `${value.length} bytes`;
        if (ArrayBuffer.isView(value)) return Array.from(value as Float64Array);
        if (value instanceof Map) return Object.fromEntries(value);
        if (typeof value === "bigint") return value.toString();
        if (typeof value === "number" && !Number.isFinite(value)) return String(value);
        return value;
    }
    */
</script>

<svelte:head>
    <title>{name} · Amethyst Viewer</title>
</svelte:head>

<SiteHeader>
    <span class="min-w-0 truncate font-mono text-text underline decoration-[0.5px] underline-offset-4">{name}</span>
    {#snippet info()}
        <ReportHeader metadata={report.sections.metadata} />
    {/snippet}
</SiteHeader>

<main class="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
    <!--
    {#each trees as tree, i (i)}
        <pre class="mb-8 font-mono text-xs">{tree}</pre>
    {/each}
    <pre class="font-mono text-xs whitespace-pre-wrap">{dump}</pre>
    -->
</main>
